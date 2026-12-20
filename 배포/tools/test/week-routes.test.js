'use strict';
/* the weekly summary's server side: the route the summary reads, the topic default, and what unsubscribing leaves behind */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const idOf = (endpoint) => require('crypto').createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 32);

const PORT = 39000 + Math.floor(Math.random() * 900);
const SITE = 'https://rorlabs.ai';
let child, dir;

function call(method, pathname, body) {
  const data = body === undefined ? null : JSON.stringify(body);
  const headers = { 'X-Forwarded-For': '198.51.100.47', Origin: SITE };
  if (data) headers['Content-Type'] = 'application/json';
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: pathname, method, headers }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => { let parsed = null; try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { parsed = null; } resolve({ status: res.statusCode, data: parsed }); });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const subscribe = (endpoint, topics) => call('POST', '/api/push/subscribe', { sub: { endpoint, keys: { p256dh: 'p', auth: 'a' } }, topics });

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'week-routes-'));
  child = spawn(process.execPath, [path.join(__dirname, '..', '..', 'api', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: dir }), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { const r = await call('GET', '/api/health'); if (r.status === 200) return; } catch (e) { /* not listening yet */ }
    await sleep(100);
  }
  throw new Error('server did not start');
});
test.after(() => { if (child) child.kill(); });

test('an unknown endpoint has no items', async () => {
  const r = await call('POST', '/api/push/week', { endpoint: 'https://fcm.googleapis.com/fcm/send/unknown' });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.data, { items: [] });
});

test('a missing or oversized endpoint is refused', async () => {
  assert.strictEqual((await call('POST', '/api/push/week', {})).status, 400);
  assert.strictEqual((await call('POST', '/api/push/week', { endpoint: '' })).status, 400);
  assert.strictEqual((await call('POST', '/api/push/week', { endpoint: 'x'.repeat(1025) })).status, 400);
  assert.strictEqual((await call('POST', '/api/push/week', { endpoint: 5 })).status, 400);
});

test('the week topic is off unless asked for', async () => {
  const off = 'https://fcm.googleapis.com/fcm/send/week-off', on = 'https://fcm.googleapis.com/fcm/send/week-on';
  assert.strictEqual((await subscribe(off)).status, 200);
  assert.strictEqual((await subscribe(on, { risk: true, week: true })).status, 200);
  let saved;
  for (let i = 0; i < 30; i++) { await sleep(200); try { saved = readJson('push.json'); if (JSON.stringify(saved).includes(idOf(on))) break; } catch (e) { /* not written yet */ } }
  const find = (ep) => { const subs = saved.subs || saved; return subs[idOf(ep)]; };
  assert.strictEqual(find(off).topics.week, false);
  assert.strictEqual(find(on).topics.week, true);
});

test('unsubscribing removes that id from week.json', async () => {
  const ep = 'https://fcm.googleapis.com/fcm/send/week-gone', id = idOf(ep);
  await subscribe(ep, { week: true });
  /* seed a record the way the server would have written it, while the server is stopped from overwriting it */
  child.kill();
  await sleep(500);
  const file = path.join(dir, 'week.json');
  let w = {}; try { w = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { w = {}; }
  const root = w.subs ? w : (w.data && w.data.subs ? w.data : w);
  root.subs = root.subs || {};
  root.subs[id] = { list: [{ at: Date.now(), k: '호우경보', a: '서울 강남구', fam: false, t: 't' }], sentWk: null };
  fs.writeFileSync(file, JSON.stringify(w));
  child = spawn(process.execPath, [path.join(__dirname, '..', '..', 'api', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: dir }), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await call('GET', '/api/health')).status === 200) break; } catch (e) { /* wait */ } await sleep(100); }
  assert.strictEqual((await call('POST', '/api/push/week', { endpoint: ep })).data.items.length, 1);
  assert.strictEqual((await call('POST', '/api/push/unsubscribe', { endpoint: ep })).status, 200);
  assert.deepStrictEqual((await call('POST', '/api/push/week', { endpoint: ep })).data, { items: [] });
  for (let i = 0; i < 30; i++) { await sleep(200); try { if (!JSON.stringify(readJson('week.json')).includes(id)) return; } catch (e) { /* retry */ } }
  assert.ok(!JSON.stringify(readJson('week.json')).includes(id));
});

test('server.js passes the engine version only and runs the weekly push through week.run', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'api', 'server.js'), 'utf8');
  assert.match(src, /require\('\.\/week\.js'\)\.init\(DATA_DIR, \{ tz: process\.env\.VISITS_TZ \|\| 'Asia\/Seoul', versions: \{ engine: E\.VERSION \} \}\)/);
  assert.match(src, /week\.run\(push\.list\(\)/);
});
