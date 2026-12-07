'use strict';
/* the family routes: who may ask, what two accounts see of each other, and what a deleted account leaves behind */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const PORT = 39000 + Math.floor(Math.random() * 900);
const SITE = 'https://rorlabs.ai';
const KEY = 'operator-key-for-tests';
const TOK_A = 'tok_' + 'a'.repeat(28);
const TOK_B = 'tok_' + 'b'.repeat(28);
const TOK_C = 'tok_' + 'c'.repeat(28);
let child;

function call(method, pathname, body, opts) {
  const data = body === undefined ? null : JSON.stringify(body);
  const headers = Object.assign({ 'X-Forwarded-For': (opts && opts.ip) || '198.51.100.31', Origin: SITE }, (opts && opts.headers) || {});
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

test.before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-routes-'));
  child = spawn(process.execPath, [path.join(__dirname, '..', '..', 'api', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: dir, PUSH_ADMIN_KEY: KEY }), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { const r = await call('GET', '/api/health'); if (r.status === 200) return; } catch (e) { /* not listening yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});
test.after(() => { if (child) child.kill(); });

const as = (id, token) => (path, extra) => call('POST', '/api/family/' + path, Object.assign({ id, token }, extra || {}));

test('family routes need an account', async () => {
  const r = await call('POST', '/api/family/view', { id: 'nobody_here', token: TOK_A });
  assert.strictEqual(r.status, 403);
  assert.deepStrictEqual(r.data, { error: 'auth' });
  assert.strictEqual((await call('POST', '/api/family/view', {})).status, 403);
});

test('two accounts make a family and see what both turned on', async () => {
  for (const [id, token] of [['fam_alpha', TOK_A], ['fam_beta', TOK_B]]) assert.strictEqual((await call('POST', '/api/account/register', { id, token, terms: true })).status, 200);
  const A = as('fam_alpha', TOK_A), B = as('fam_beta', TOK_B);
  assert.strictEqual((await A('create')).status, 200);
  const made = await A('invite');
  assert.strictEqual(made.status, 200);
  const peeked = await B('peek', { code: made.data.code });
  assert.strictEqual(peeked.status, 200);
  assert.strictEqual(peeked.data.by, 'fam_alpha');
  assert.strictEqual((await B('join', { code: made.data.code })).status, 200);

  for (const P of [A, B]) {
    assert.strictEqual((await P('items', { items: { top: true } })).status, 200);
    assert.strictEqual((await P('snap', { snap: { top: ['M1', 'M2', 'M3'] } })).status, 200);
  }
  const seen = (await A('view')).data.family;
  assert.strictEqual(seen.members.length, 2);
  assert.strictEqual(seen.members.find(m => m.id === 'fam_beta').top.mods.length, 3);

  assert.strictEqual((await A('items', { items: { score: true } })).status, 200);
  assert.strictEqual((await A('snap', { snap: { score: 120 } })).status, 200);
  const other = (await B('view', { endpoint: 'https://push.example/x' })).data.family;
  assert.strictEqual(other.members.find(m => m.id === 'fam_alpha').score, undefined);
  assert.strictEqual(other.device.on, false);
});

test('a bad body is 400, a wrong code 403, too many 429', async () => {
  const A = as('fam_alpha', TOK_A);
  assert.strictEqual((await A('snap', { snap: { score: 'x' } })).status, 400);
  assert.strictEqual((await A('items', { items: { nope: true } })).status, 400);
  assert.strictEqual((await A('device', { endpoint: 'x'.repeat(2000), on: true })).status, 400);
  assert.strictEqual((await as('fam_beta', TOK_B)('remove', { member: 'fam_alpha' })).status, 403);

  assert.strictEqual((await call('POST', '/api/account/register', { id: 'fam_gamma', token: TOK_C, terms: true })).status, 200);
  const C = as('fam_gamma', TOK_C), ip = '198.51.100.88';
  const wrong = await call('POST', '/api/family/peek', { id: 'fam_gamma', token: TOK_C, code: 'ABCDEFGH' }, { ip });
  assert.strictEqual(wrong.status, 403);
  assert.deepStrictEqual(wrong.data, { error: 'code' });
  let last = null;
  for (let i = 0; i < 10; i++) last = await call('POST', '/api/family/peek', { id: 'fam_gamma', token: TOK_C, code: 'ABCDEFGH' }, { ip });
  assert.strictEqual(last.status, 429);
  assert.deepStrictEqual(last.data, { error: 'rate' });
  assert.strictEqual((await C('view')).status, 200);
});

test('deleting the account leaves the family', async () => {
  const gone = await call('POST', '/api/account/delete', { id: 'fam_beta', token: TOK_B });
  assert.strictEqual(gone.status, 200);
  const seen = (await as('fam_alpha', TOK_A)('view')).data.family;
  assert.strictEqual(seen.members.length, 1);
});
