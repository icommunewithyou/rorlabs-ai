/* Run: node --test tools/test — push subscriptions only take the browsers' own push services as endpoints,
   and the number of stored subscriptions has a ceiling (api/push.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function keys() { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { p256dh: b64u(e.getPublicKey()), auth: b64u(crypto.randomBytes(16)) }; }
function withPush(opts, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'push-ep-'));
  const push = require('../../api/push.js').init(dir, opts);
  try { return fn(push); } finally { push.flush && push.flush(); fs.rmSync(dir, { recursive: true, force: true }); }
}

test('the push services of Chrome, Firefox, Safari and Edge are taken', () => withPush({}, (push) => {
  ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QAbc', 'https://wns2-par02p.notify.windows.com/w/?token=abc'].forEach((endpoint) => {
    const r = push.subscribe({ sub: { endpoint, keys: keys() } });
    assert.equal(r.ok, true, endpoint);
  });
}));

test('any other address is refused: inside addresses, other hosts, plain http, odd ports, look-alike names', () => withPush({}, (push) => {
  ['http://127.0.0.1:8080/p', 'https://127.0.0.1/p', 'https://169.254.169.254/latest', 'https://example.com/push',
    'http://fcm.googleapis.com/fcm/send/abc', 'https://fcm.googleapis.com:8443/fcm/send/abc', 'https://fcm.googleapis.com.evil.example/x',
    'https://user:pw@fcm.googleapis.com/x', 'not a url', 'https://fcm.googleapis.com/' + 'a'.repeat(1100)].forEach((endpoint) => {
    assert.deepEqual(push.subscribe({ sub: { endpoint, keys: keys() } }), { error: 'sub' }, endpoint);
  });
  assert.equal(push.stats().subscriptions, 0);
}));

test('isNew tells a new subscription from one already stored, and a bad one is never new', () => withPush({}, (push) => {
  const b = { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/one', keys: keys() } };
  assert.equal(push.isNew(b), true);
  push.subscribe(b);
  assert.equal(push.isNew(b), false);
  assert.equal(push.isNew({ sub: { endpoint: 'https://example.com/x', keys: keys() } }), false);
}));

test('past the ceiling a new subscription is refused, but a stored one can still be refreshed', () => withPush({ maxSubs: 2 }, (push) => {
  const sub = (n) => ({ sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: keys() } });
  const first = sub(1);
  assert.equal(push.subscribe(first).ok, true);
  assert.equal(push.subscribe(sub(2)).ok, true);
  assert.deepEqual(push.subscribe(sub(3)), { error: 'full' });
  assert.equal(push.subscribe(Object.assign({}, first, { topics: { risk: true, week: true } })).ok, true);
  assert.equal(push.stats().subscriptions, 2);
}));
