/* Run: node --test tools/test — a new device token must look random (api/account.js).
   The browser makes 32 random letters and digits (about 190 bits). The server refuses a new token that is shorter or
   made of few different characters, so a hand-made client cannot sign up with a token anyone could guess.
   Tokens already in use are not checked again: only sign-up, joining with a code and joining from the locked copy are. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const MAIL = { configured: false, send: async () => ({ sent: false, configured: false }) };
const fresh = () => require('../../api/account.js').init(fs.mkdtempSync(path.join(os.tmpdir(), 'account-token-')), MAIL);
const random = () => crypto.randomBytes(30).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 32);

test('a token the browser makes is accepted at sign-up', () => {
  for (let i = 0; i < 200; i++) assert.deepEqual(fresh().register({ id: 'rand_' + i, token: random(), terms: true }), { ok: true });
});

test('a short or repetitive token is refused at sign-up', () => {
  const account = fresh();
  for (const weak of ['a'.repeat(32), 'tok_' + 'a'.repeat(28), 'abababababababababababababababab', '0123456789012345678901234567890', 'Ab3dEf6hIj9kLm2nOp5qRs8t']) {
    assert.deepEqual(account.register({ id: 'weak_one', token: weak, terms: true }), { error: 'token' }, weak);
  }
  assert.deepEqual(account.check('weak_one'), { ok: true, available: true }, 'nothing was registered');
});

test('a new device joining with a code must bring a random token too', () => {
  const account = fresh();
  const PC = random(), KEY = 'a2V5LWZvci10aGUtdGVzdC0wMDAx', LOCK = crypto.createHash('sha256').update(KEY).digest('hex');
  const CHECK = { salt: 'c2FsdHNhbHRzYWx0c2FsdA==', iv: 'aXZpdml2aXZpdml2', ct: 'Y2hlY2stYm94' };
  account.register({ id: 'two_devices', token: PC, terms: true });
  const code = account.linkStart({ id: 'two_devices', token: PC, check: CHECK, lock: LOCK, kind: 'computer' }).code;
  assert.deepEqual(account.linkClaim({ key: KEY, id: 'two_devices', code, token: 'z'.repeat(32), kind: 'phone' }, '1.1.1.1'), { error: 'token' });
  assert.equal(account.linkClaim({ key: KEY, id: 'two_devices', code, token: random(), kind: 'phone' }, '1.1.1.1').ok, true);
});
