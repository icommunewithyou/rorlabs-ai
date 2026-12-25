/* Run: node --test tools/test/ — rorlabs.ai keeps Korean places only (2026-12-08).
   The U.S. site (staywith.tech) has its states and counties; this site neither stores one sent to it nor sends the list. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
/* the U.S. state list as the English site writes it, and county / ZIP words */
const US_STATES = /\bAL AK AZ\b|\bWY'\b|\bDC\b.*\bFL\b/;

/* ---- the server ---- */
const PORT = 42000 + Math.floor(Math.random() * 900);
let child, dir;
function call(method, pathname, body) {
  const data = body === undefined ? null : JSON.stringify(body);
  const headers = { 'X-Forwarded-For': '198.51.100.78', Origin: 'https://rorlabs.ai' };
  if (data) headers['Content-Type'] = 'application/json';
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: pathname, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { j = null; } resolve({ status: res.statusCode, data: j }); });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
const score = (token, region) => ({ token, stage: 1, index_total: 90, index_modules: { M1: 10 }, index_band_95: [80, 100], factors: [], cohort_key: { country: 'KR', age_band: '40s', region, occ: 'office' } });

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-only-'));
  /* a score saved before this change with a U.S. state in its group */
  fs.writeFileSync(path.join(dir, 'scores.json'), JSON.stringify(Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['11111111-1111-4111-8111-1111111111' + String(i).padStart(2, '0'), { stage: 1, index_total: 90, ck: 'US|40s|NY|office' }]))));
  child = spawn(process.execPath, [path.join(ROOT, 'api', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: dir, PUSH_ADMIN_KEY: 'test-only-key' }), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await call('GET', '/api/health')).status === 200) return; } catch (e) { /* not listening yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});
test.after(() => { if (child) child.kill(); });

test('a score is kept with a 시·도 (new or former name) or no region, never a U.S. state', async () => {
  for (const [t, r] of [['22222222-2222-4222-8222-222222222222', '서울특별시'], ['33333333-3333-4333-8333-333333333333', ''],
    ['44444444-4444-4444-8444-444444444444', '전남광주통합특별시'], ['55555555-5555-4555-8555-555555555555', '광주광역시']]) {
    assert.equal((await call('POST', '/api/scores', score(t, r))).status, 200, r);
  }
  for (const [t, r] of [['66666666-6666-4666-8666-666666666666', 'NY'], ['77777777-7777-4777-8777-777777777777', 'California'], ['88888888-8888-4888-8888-888888888888', '서울']]) {
    const res = await call('POST', '/api/scores', score(t, r));
    assert.deepEqual([res.status, res.data], [400, { error: 'rejected', field: 'cohort:region' }], r);
  }
});

test('a score saved before with a U.S. state keeps its group without the state', async () => {
  assert.equal((await call('GET', '/api/cohort?country=US&age_band=40s&region=NY&occ=office')).data.k_anonymous, false);
  assert.equal((await call('GET', '/api/cohort?country=US&age_band=40s&region=&occ=office')).data.n, 50);
  await new Promise((r) => setTimeout(r, 1500));
  assert.ok(!/\|NY\|/.test(fs.readFileSync(path.join(dir, 'scores.json'), 'utf8')));
});

/* ---- what the site sends to browsers ---- */
test('the feed lists the 시·도 on every page, never the U.S. states', () => {
  const src = read('site/assets/ror-feed.js');
  assert.ok(!US_STATES.test(src) && !/US_REGIONS/.test(src));
});

test('a browser sends its groups with a 시·도 and 시·군·구 only, never a U.S. state or county', () => {
  const src = read('site/assets/ror-visits.js');
  assert.ok(!/\.fips|us\.st\b|s1\.us\b/.test(src));
});

test('no script names a U.S. county, state or ZIP-code place', () => {
  const hits = fs.readdirSync(path.join(ROOT, 'site/assets')).filter((f) => /^(ror-|visits-admin).*\.js$/.test(f) && f !== 'ror-core.js')
    .filter((f) => /Sample County|d: 'County'|r: 'State'|holds no county|In a county/.test(read('site/assets/' + f)));
  assert.deepEqual(hits, []);
});
