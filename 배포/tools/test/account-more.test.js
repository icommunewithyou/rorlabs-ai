'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAIL = { configured: false, send: async () => ({ sent: false, configured: false }) };
const tmpDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const fresh = () => require('../../api/account.js').init(tmpDir('account-more-'), MAIL);
const TOKEN = 'tok_dQ7xK2mP9vR4sT8wY3zN6bH1jL5c';
/* shaped like the recovery seal a browser makes; its contents are never opened in these tests */
const REC = { salt: 'c2FsdA==', seals: [0, 1, 2, 3, 4].map(() => ({ iv: 'aXY=', ct: 'Y3Q=' })) };

test('recovery tries are limited per address as well as per ID', async () => {
  const account = fresh();
  const answers = ['a', 'b', 'c', 'd', 'e'];
  let last = null;
  for (let i = 0; i < 25; i++) last = await account.recoverPass('nobody_' + i, answers, 'someone@example.com', 'ko', '203.0.113.5');
  assert.deepStrictEqual(last, { error: 'rate' });
  assert.deepStrictEqual(await account.recoverPass('nobody_x', answers, 'someone@example.com', 'ko', '203.0.113.6'), { error: 'answers' }, 'another address is not held back');
});

test('a sign-up is on disk as soon as it is accepted', () => {
  const dir = tmpDir('account-more-');
  assert.deepStrictEqual(require('../../api/account.js').init(dir, MAIL).register({ id: '가입_확인', token: TOKEN, rec: REC, terms: true }), { ok: true });
  const again = require('../../api/account.js').init(dir, MAIL);
  assert.deepStrictEqual(again.check('가입_확인'), { ok: true, available: false });
});

test('a removed account is gone from disk as soon as the removal is accepted', () => {
  const dir = tmpDir('account-more-');
  const account = require('../../api/account.js').init(dir, MAIL);
  account.register({ id: 'leaving', token: TOKEN, rec: REC, terms: true });
  assert.deepStrictEqual(account.remove({ id: 'leaving', token: TOKEN }), { ok: true });
  assert.deepStrictEqual(require('../../api/account.js').init(dir, MAIL).check('leaving'), { ok: true, available: true });
});

test('a pairing code works once, whether it arrives as text or as a number', () => {
  const places = require('../../api/places.js').init(tmpDir('places-'), (p) => (Array.isArray(p) ? p : []));
  const made = places.pair({ places: [] });
  /* a code that starts with 0 cannot arrive as a number, so that case is tried as text */
  const typed = /^0/.test(made.code) ? made.code : Number(made.code);
  assert.ok(places.claim(typed), 'accepted the first time');
  assert.strictEqual(places.claim(typed), null, 'the second try is refused');
  assert.strictEqual(places.claim(made.code), null);
});

test('a flood of tries on other IDs does not hand back tries on the first one', async () => {
  const account = fresh();
  const answers = ['a', 'b', 'c', 'd', 'e'];
  for (let i = 0; i < 6; i++) await account.recoverPass('victim_id', answers, 'someone@example.com', 'ko');
  assert.deepStrictEqual(await account.recoverPass('victim_id', answers, 'someone@example.com', 'ko'), { error: 'rate' });
  for (let i = 0; i < 20050; i++) await account.recoverPass('junk_' + i, answers, 'someone@example.com', 'ko');
  assert.deepStrictEqual(await account.recoverPass('victim_id', answers, 'someone@example.com', 'ko'), { error: 'rate' });
});

test('guessing pairing codes from one address is cut off', () => {
  const places = require('../../api/places.js').init(tmpDir('places-'), (p) => (Array.isArray(p) ? p : []));
  const made = places.pair({ places: [] });
  for (let i = 0; i < 20; i++) places.claim('x' + i, '203.0.113.9');
  assert.strictEqual(places.claim(made.code, '203.0.113.9'), null, 'the guesser is held back even with the right code');
  assert.ok(places.claim(made.code, '203.0.113.10'), 'someone else can still use it');
});

test('asking for recovery of an account that has no seal is refused, not an error', async () => {
  const dir = tmpDir('account-more-');
  fs.writeFileSync(path.join(dir, 'server-key.json'), JSON.stringify({ enc: 'a'.repeat(64), pepper: 'b'.repeat(64) }));
  const crypto = require('crypto');
  const key = crypto.createHmac('sha256', 'b'.repeat(64)).update('old_one').digest('hex');
  fs.writeFileSync(path.join(dir, 'accounts.json'), JSON.stringify({ [key]: { id_enc: 'x.y', rec: null, token_hash: 'z', at: 1 } }));
  const account = require('../../api/account.js').init(dir, MAIL);
  assert.deepStrictEqual(await account.recoverPass('old_one', ['a', 'b', 'c', 'd', 'e'], 'someone@example.com', 'ko'), { error: 'answers' });
});
