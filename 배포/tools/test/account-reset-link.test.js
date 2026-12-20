/* Run: node --test tools/test — e-mail recovery sends a one-time link, never the passphrase (api/account.js).
   The answers are checked on the server as before; the passphrase then waits in memory, locked with a key made from the
   link's secret, until the first open of the link or 30 minutes. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const TOKEN = 'tok_aQ7xK2mP9vR4sT8wY3zN6bH1jL5c';
const PASS = '내비밀구절abc';
const ANSWERS = ['서울', '토성', '바둑이', '김치', '한빛초'];
const norm = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, '');

/* the seal as the browser makes it (ror-account.js sealPass): one AES-GCM box of the passphrase per answer */
function sealOf(pass, answers) {
  const salt = crypto.randomBytes(16);
  const seals = answers.map((a, i) => {
    const key = crypto.pbkdf2Sync(Buffer.from(norm(a) + '\n' + i, 'utf8'), salt, 250000, 32, 'sha256');
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ct = Buffer.concat([c.update(pass, 'utf8'), c.final(), c.getAuthTag()]);
    return { iv: iv.toString('base64'), ct: ct.toString('base64') };
  });
  return { salt: salt.toString('base64'), seals };
}
const REC = sealOf(PASS, ANSWERS);

function setup(opts) {
  opts = opts || {};
  const sent = [];
  const mail = { configured: opts.configured !== false, send: async (to, subject, text) => { sent.push({ to, subject, text }); return opts.configured === false ? { sent: false, configured: false } : { sent: opts.fail !== true, configured: true }; } };
  let now = 1_800_000_000_000;
  const account = require('../../api/account.js').init(fs.mkdtempSync(path.join(os.tmpdir(), 'account-reset-')), mail, { now: () => now });
  account.register({ id: 'reset_me', token: TOKEN, terms: true, rec: REC });
  return { account, sent, later: (ms) => { now += ms; } };
}
const secretOf = (text) => { const m = /#reset=([A-Za-z0-9_-]+)/.exec(text); return m ? m[1] : null; };

test('the mail holds a one-time link to the site and never the passphrase', async () => {
  const { account, sent } = setup();
  const r = await account.recoverPass('reset_me', ['', '토 성', '', '', ''], 'me@example.com', 'ko', '203.0.113.9');
  assert.deepEqual(r, { ok: true, sent: true, configured: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'me@example.com');
  assert.ok(!sent[0].text.includes(PASS) && !sent[0].subject.includes(PASS), 'the passphrase is not in the mail');
  assert.match(sent[0].text, /https:\/\/rorlabs\.ai\/#reset=[A-Za-z0-9_-]{43}/);
  assert.match(sent[0].text, /30분/);
});

test('the link opens once: it gives this browser the ID and the passphrase, then it is gone', async () => {
  const { account, sent } = setup();
  await account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'ko');
  const secret = secretOf(sent[0].text);
  assert.deepEqual(account.resetOpen(secret, '203.0.113.9'), { ok: true, id: 'reset_me', pass: PASS });
  assert.deepEqual(account.resetOpen(secret, '203.0.113.9'), { error: 'gone' });
});

test('a link older than 30 minutes is gone', async () => {
  const { account, sent, later } = setup();
  await account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'ko');
  later(30 * 60000 + 1);
  assert.deepEqual(account.resetOpen(secretOf(sent[0].text)), { error: 'gone' });
});

test('a newer link ends the older one for the same account', async () => {
  const { account, sent } = setup();
  await account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'ko');
  await account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'ko');
  assert.deepEqual(account.resetOpen(secretOf(sent[0].text)), { error: 'gone' });
  assert.equal(account.resetOpen(secretOf(sent[1].text)).ok, true);
});

test('wrong answers send nothing, and a mail that did not go leaves no link waiting', async () => {
  const s1 = setup();
  assert.deepEqual(await s1.account.recoverPass('reset_me', ['x', 'y', 'z', 'w', 'v'], 'me@example.com', 'ko'), { error: 'answers' });
  assert.equal(s1.sent.length, 0);
  const s2 = setup({ fail: true });
  assert.deepEqual(await s2.account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'ko'), { ok: true, sent: false, configured: true });
  assert.deepEqual(s2.account.resetOpen(secretOf(s2.sent[0].text)), { error: 'gone' });
  assert.equal(s2.account.stats().resets, 0);
});

test('mail that is not set up sends nothing and keeps nothing', async () => {
  const { account, sent } = setup({ configured: false });
  assert.deepEqual(await account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'ko'), { ok: true, sent: false, configured: false });
  assert.equal(sent.length, 0);
  assert.equal(account.stats().resets, 0);
});

test('a made-up or malformed link is gone, and an address that keeps trying is held back', async () => {
  const { account } = setup();
  assert.deepEqual(account.resetOpen('nope'), { error: 'gone' });
  assert.deepEqual(account.resetOpen(null), { error: 'gone' });
  let last;
  for (let i = 0; i < 25; i++) last = account.resetOpen(crypto.randomBytes(32).toString('base64url'), '198.51.100.7');
  assert.deepEqual(last, { error: 'rate' });
});

test('a link for an account deleted in the meantime is gone', async () => {
  const { account, sent } = setup();
  await account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'ko');
  account.remove({ id: 'reset_me', token: TOKEN });
  assert.deepEqual(account.resetOpen(secretOf(sent[0].text)), { error: 'gone' });
});

test('the English mail says the same in English', async () => {
  const { account, sent } = setup();
  await account.recoverPass('reset_me', ANSWERS, 'me@example.com', 'en');
  assert.match(sent[0].text, /30 minutes/);
  assert.ok(!sent[0].text.includes(PASS));
});
