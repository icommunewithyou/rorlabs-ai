/* ops/watch-rorlabs.sh (2026-12-20): every 5 minutes on the server, checks the site, the API, the containers, the
   daily backup, the disk and the HTTPS certificate, and mails the operator when something breaks (two checks in a row)
   and when it is fixed. Here curl, docker, df and openssl are fakes, so nothing is sent anywhere. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', '..', 'ops', 'watch-rorlabs.sh');
const hasSh = spawnSync('sh', ['-c', 'date -u -d @0 +%s'], { encoding: 'utf8' }).stdout.trim() === '0';
const KEY = 're_test_' + 'k'.repeat(24);
const NOW = 1797770000;   /* 2026-12-20, about 09:53 UTC */

const FAKES = {
  curl: `#!/bin/sh
echo "$*" >> "$FAKE_DIR/argv.log"
case "$*" in
  *api.resend.com*|*mail.test*) cat >> "$FAKE_DIR/mail.cfg"; for a in "$@"; do case "$a" in @*) cat "\${a#@}" >> "$FAKE_DIR/mail.json"; echo >> "$FAKE_DIR/mail.json";; esac; done; printf '%s' "\${FAKE_MAIL_CODE:-200}";;
  */api/health*) [ "\${FAKE_API:-up}" = up ] && printf '{"ok":true}' || exit 7;;
  *) printf '%s' "\${FAKE_SITE_CODE:-200}";;
esac
`,
  docker: `#!/bin/sh
echo "\${FAKE_HEALTH:-healthy}"
`,
  df: `#!/bin/sh
echo "Filesystem 1024-blocks Used Available Capacity Mounted on"
echo "/dev/sda1 100 50 50 \${FAKE_DISK:-36}% /"
`,
  openssl: `#!/bin/sh
case "$*" in
  *x509*) [ -n "\${FAKE_CERT_HANG:-}" ] && { cat > /dev/null; exit 1; }; echo "notAfter=\${FAKE_CERT_END-Feb  7 12:45:35 2027 GMT}";;
  *) cat > /dev/null; [ -n "\${FAKE_CERT_HANG:-}" ] && exec sleep 30;;
esac
`
};

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  for (const [name, body] of Object.entries(FAKES)) fs.writeFileSync(path.join(bin, name), body, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, '.env'), `PUSH_ADMIN_KEY=x\nRESEND_API_KEY=${KEY}\nMAIL_FROM=ROR Labs <noreply@rorlabs.ai>\nOPERATOR_EMAIL=op@example.com\n`);
  fs.writeFileSync(path.join(dir, 'backup.log'), [
    '2026-12-19T08:27:01Z ok data-daily-20261219-0827.tgz 5500 bytes, kept 16',
    '2026-12-19T08:27:06Z off-server ok data-20261219-082705.tgz 5500',
    '2026-12-19T18:11:39Z wordpress ok data-daily-20261219-1810.tgz 963547776 bytes, kept 9',
    '2026-12-19T18:13:52Z n8n FAILED: off-server copy not sent (x)',
    '2026-12-20T08:27:06Z off-server ok data-20261220-082705.tgz 5549'
  ].join('\n') + '\n');
  const run = (env = {}) => {
    const r = spawnSync('sh', [SCRIPT], {
      encoding: 'utf8',
      env: Object.assign({}, process.env, {
        PATH: bin + path.delimiter + process.env.PATH,
        FAKE_DIR: dir, WATCH_STATE: path.join(dir, 'state'), WATCH_ENV: path.join(dir, '.env'),
        WATCH_BACKUP_LOG: path.join(dir, 'backup.log'), WATCH_NOW: String(NOW), WATCH_MAIL_URL: 'https://mail.test/emails'
      }, env)
    });
    if (!env.ALLOW_FAIL) assert.strictEqual(r.status, 0, r.stderr);
    return r;
  };
  const runArgs = (args, env = {}) => spawnSync('sh', [SCRIPT, ...args], {
    encoding: 'utf8',
    env: Object.assign({}, process.env, {
      PATH: bin + path.delimiter + process.env.PATH,
      FAKE_DIR: dir, WATCH_STATE: path.join(dir, 'state'), WATCH_ENV: path.join(dir, '.env'),
      WATCH_BACKUP_LOG: path.join(dir, 'backup.log'), WATCH_NOW: String(NOW), WATCH_MAIL_URL: 'https://mail.test/emails'
    }, env)
  });
  const mails = () => fs.existsSync(path.join(dir, 'mail.json')) ? fs.readFileSync(path.join(dir, 'mail.json'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  const read = (f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch (e) { return ''; } };
  return { dir, run, runArgs, mails, read };
}

const opts = { skip: !hasSh && 'needs a POSIX sh with GNU date' };

test('all fine: no mail', opts, (t) => {
  const w = setup(t);
  w.run(); w.run();
  assert.deepStrictEqual(w.mails(), []);
});

test('the site down once is not enough; twice in a row sends one mail; it is not repeated; then it says fixed', opts, (t) => {
  const w = setup(t);
  w.run({ FAKE_SITE_CODE: '502' });
  assert.strictEqual(w.mails().length, 0, 'one bad check can be a blip');
  w.run({ FAKE_SITE_CODE: '502' });
  let m = w.mails();
  assert.strictEqual(m.length, 1);
  assert.match(m[0].subject, /rorlabs\.ai.*문제/);
  assert.match(m[0].text, /첫 화면.*502/);
  assert.deepStrictEqual(m[0].to, ['op@example.com']);
  assert.strictEqual(m[0].from, 'ROR Labs <noreply@rorlabs.ai>');
  w.run({ FAKE_SITE_CODE: '502' });
  assert.strictEqual(w.mails().length, 1, 'no second mail while it stays broken');
  w.run();
  m = w.mails();
  assert.strictEqual(m.length, 2);
  assert.match(m[1].subject, /다시 정상/);
  assert.match(m[1].text, /첫 화면/);
  w.run();
  assert.strictEqual(w.mails().length, 2);
});

test('API down and an unhealthy container are reported', opts, (t) => {
  const w = setup(t);
  w.run({ FAKE_API: 'down', FAKE_HEALTH: 'unhealthy' });
  w.run({ FAKE_API: 'down', FAKE_HEALTH: 'unhealthy' });
  const text = w.mails()[0].text;
  assert.match(text, /API/);
  assert.match(text, /rorlabs_ai_web.*unhealthy/);
  assert.match(text, /rorlabs_ai_api.*unhealthy/);
});

test('a failed backup of this site is reported; other services in the same log are not', opts, (t) => {
  const w = setup(t);
  w.run(); w.run();
  assert.strictEqual(w.mails().length, 0, 'the n8n failure is not ours');
  fs.appendFileSync(path.join(w.dir, 'backup.log'), '2026-12-20T09:00:00Z FAILED: off-server copy not sent (timeout)\n');
  w.run(); w.run();
  assert.match(w.mails()[0].text, /백업.*실패.*off-server copy not sent/);
});

test('a backup older than 26 hours is reported', opts, (t) => {
  const w = setup(t);
  const later = String(NOW + 27 * 3600);
  w.run({ WATCH_NOW: later }); w.run({ WATCH_NOW: later });
  assert.match(w.mails()[0].text, /백업.*26시간/);
});

test('a nearly full disk and a certificate about to end are reported', opts, (t) => {
  const w = setup(t);
  const env = { FAKE_DISK: '95', FAKE_CERT_END: 'Dec 25 00:00:00 2026 GMT' };
  w.run(env); w.run(env);
  const text = w.mails()[0].text;
  assert.match(text, /디스크.*95%/);
  assert.match(text, /인증서.*[0-9]+일/);
});

test('mails a day are capped, and a mail that was not sent is tried again', opts, (t) => {
  const w = setup(t);
  w.run({ FAKE_SITE_CODE: '502', FAKE_MAIL_CODE: '500' });
  w.run({ FAKE_SITE_CODE: '502', FAKE_MAIL_CODE: '500' });
  assert.match(w.read('state/watch.log'), /메일을 보내지 못했어요/);
  w.run({ FAKE_SITE_CODE: '502' });
  assert.strictEqual(w.mails().filter((m) => /문제/.test(m.subject)).length, 2, 'tried again after the failed send');
  const capped = setup(t);
  capped.run({ FAKE_SITE_CODE: '502', WATCH_MAX_MAILS: '0' });
  capped.run({ FAKE_SITE_CODE: '502', WATCH_MAX_MAILS: '0' });
  assert.strictEqual(capped.mails().length, 0);
  assert.match(capped.read('state/watch.log'), /상한/);
});

test('the mail key is passed on stdin, never on the command line, and nothing is kept', opts, (t) => {
  const w = setup(t);
  w.run({ FAKE_SITE_CODE: '502' }); w.run({ FAKE_SITE_CODE: '502' });
  assert.ok(!w.read('argv.log').includes(KEY), 'not in any curl argument');
  assert.ok(w.read('mail.cfg').includes('Bearer ' + KEY), 'given to curl as config on stdin');
  const kept = fs.readdirSync(path.join(w.dir, 'state')).map((f) => w.read(path.join('state', f))).join('\n');
  assert.ok(!kept.includes(KEY), 'not in the state folder');
});

test('without the mail settings it says so and does not fail', opts, (t) => {
  const w = setup(t);
  fs.writeFileSync(path.join(w.dir, '.env'), 'PUSH_ADMIN_KEY=x\n');
  w.run({ FAKE_SITE_CODE: '502' }); w.run({ FAKE_SITE_CODE: '502' });
  assert.match(w.read('state/watch.log'), /메일 설정/);
});

test('an unreadable certificate is reported as unreadable, not as ending today', opts, (t) => {
  const w = setup(t);
  w.run({ FAKE_CERT_END: '' }); w.run({ FAKE_CERT_END: '' });
  const text = w.mails()[0].text;
  assert.match(text, /인증서를 읽지 못했어요/);
  assert.doesNotMatch(text, /0일 뒤/);
});

test('--test sends one test mail and checks nothing; a failed send exits non-zero', opts, (t) => {
  const w = setup(t);
  const ok = w.runArgs(['--test'], { FAKE_SITE_CODE: '502' });
  assert.strictEqual(ok.status, 0, ok.stderr);
  const m = w.mails();
  assert.strictEqual(m.length, 1);
  assert.match(m[0].subject, /알림 시험/);
  assert.ok(!fs.existsSync(path.join(w.dir, 'state', 'site')), 'no check ran');
  const bad = w.runArgs(['--test'], { FAKE_MAIL_CODE: '401' });
  assert.notStrictEqual(bad.status, 0);
});

/* 2026-12-26: the whole server stopped answering and this script, running on it, could not say so. The same script
   now also runs on the other server (WATCH_VIEW=outside) and checks only what can be seen from outside. */
test('from another server only the site, the API and the certificate are checked', opts, (t) => {
  const w = setup(t);
  fs.rmSync(path.join(w.dir, 'backup.log'));
  const env = { WATCH_VIEW: 'outside', FAKE_HEALTH: 'unhealthy', FAKE_DISK: '95' };
  w.run(env); w.run(env);
  assert.deepStrictEqual(w.mails(), [], 'containers, backup and disk belong to the other machine');
  assert.deepStrictEqual(fs.readdirSync(path.join(w.dir, 'state')).filter((f) => /^(site|api|cert|containers|backup|disk)$/.test(f)).sort(), ['api', 'cert', 'site']);
});

test('from another server a site that does not answer is mailed as seen from outside, with what to do', opts, (t) => {
  const w = setup(t);
  const down = { WATCH_VIEW: 'outside', FAKE_SITE_CODE: '000', FAKE_API: 'down' };
  w.run(down); w.run(down);
  let m = w.mails();
  assert.strictEqual(m.length, 1);
  assert.match(m[0].subject, /rorlabs\.ai.*바깥.*문제/);
  assert.match(m[0].text, /다른 서버/);
  assert.match(m[0].text, /첫 화면.*응답 없음/);
  assert.match(m[0].text, /API/);
  assert.match(m[0].text, /Hostinger/, 'says where to look when the whole server is down');
  assert.doesNotMatch(m[0].text, /docker ps/, 'the hint of the inside view is not used');
  w.run({ WATCH_VIEW: 'outside' });
  m = w.mails();
  assert.strictEqual(m.length, 2);
  assert.match(m[1].subject, /바깥.*다시 정상/);
});

test('no answer at all reads as 응답 없음, not as HTTP 000', opts, (t) => {
  const w = setup(t);
  w.run({ FAKE_SITE_CODE: '000' }); w.run({ FAKE_SITE_CODE: '000' });
  const text = w.mails()[0].text;
  assert.match(text, /첫 화면.*응답 없음/);
  assert.doesNotMatch(text, /000/);
  assert.match(text, /docker ps/, 'the inside view keeps its own hint');
  assert.doesNotMatch(w.mails()[0].subject, /바깥/);
});

test('--test from another server says where it was sent from', opts, (t) => {
  const w = setup(t);
  const ok = w.runArgs(['--test'], { WATCH_VIEW: 'outside' });
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.match(w.mails()[0].subject, /알림 시험/);
  assert.match(w.mails()[0].text, /다른 서버/);
});

test('an unknown WATCH_VIEW stops with a message instead of checking the wrong things', opts, (t) => {
  const w = setup(t);
  const r = w.runArgs([], { WATCH_VIEW: 'outsid' });
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /WATCH_VIEW/);
  assert.deepStrictEqual(w.mails(), []);
});

/* 2026-12-26, the stall this view is for: the server took connections on 443 and never answered. A certificate check
   with no time limit would wait there, hold the lock, and no mail would ever go. */
test('a certificate check that never answers is cut off, and the mail about the site still goes', opts, (t) => {
  const w = setup(t);
  const env = { WATCH_VIEW: 'outside', FAKE_SITE_CODE: '000', FAKE_API: 'down', FAKE_CERT_HANG: '1', WATCH_CERT_WAIT: '1' };
  const started = Date.now();
  w.run(env); w.run(env);
  assert.ok(Date.now() - started < 25000, 'two runs did not wait for the handshake');
  const m = w.mails();
  assert.strictEqual(m.length, 1);
  assert.match(m[0].text, /첫 화면.*응답 없음/);
  assert.match(m[0].text, /인증서를 읽지 못했어요/);
  assert.match(m[0].text, /브라우저/, 'asks to look from your own browser first');
});

/* 2026-12-26: the other server's .env still had an older operator address (its own site uses it), and the test mail
   went there. The watch can be told where to write, without touching that file. */
test('WATCH_TO sends the mails to that address instead of the one in the env file', opts, (t) => {
  const w = setup(t);
  const env = { WATCH_VIEW: 'outside', WATCH_TO: 'watch@example.com', FAKE_SITE_CODE: '502' };
  w.run(env); w.run(env);
  assert.deepStrictEqual(w.mails()[0].to, ['watch@example.com']);
  const ok = w.runArgs(['--test'], { WATCH_TO: 'watch@example.com' });
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.deepStrictEqual(w.mails()[1].to, ['watch@example.com']);
  fs.writeFileSync(path.join(w.dir, '.env'), `RESEND_API_KEY=${KEY}\nMAIL_FROM=ROR Labs <noreply@rorlabs.ai>\n`);
  w.run(Object.assign({}, env, { FAKE_SITE_CODE: '200' }));
  assert.match(w.mails()[2].subject, /다시 정상/, 'works with no operator address in the env file at all');
});
