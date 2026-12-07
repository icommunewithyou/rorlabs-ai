'use strict';
/* Family groups (2026-12-08): a family of up to 6 accounts, joined with a single-use invite code. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FAMILY = require('../../api/family.js');

const HOUR = 3600000;
const person = (n) => ({ key: 'key-' + n, name: n + '이름' });
const [A, B, C, D] = ['A', 'B', 'C', 'D'].map(person);
function fresh(dir) {
  const clock = { t: Date.parse('2026-12-08T03:00:00Z') };
  dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'family-'));
  return { dir, clock, f: FAMILY.init(dir, { now: () => clock.t }) };
}
const saved = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'family.json'), 'utf8'));
const sizeOf = (dir, who) => { const fam = Object.values(saved(dir).families).find(x => x.members.some(m => m.key === who.key)); return fam ? fam.members.length : 0; };

test('a family is made, joined with a code, and left', () => {
  const { f } = fresh();
  assert.deepStrictEqual(f.create(A), { ok: true });
  const inv = f.invite(A);
  assert.match(inv.code, /^[23456789A-HJ-NP-Z]{8}$/);
  assert.deepStrictEqual(f.peek(B, inv.code, '1.1.1.1'), { ok: true, by: 'A이름', size: 1 });
  assert.deepStrictEqual(f.join(B, inv.code, '1.1.1.1'), { ok: true, size: 2 });
  assert.deepStrictEqual(f.leave(B), { ok: true });
  assert.deepStrictEqual(f.leave(B), { error: 'none' });
});

test('code is typed loosely: lower case, spaces and hyphens', () => {
  const { f } = fresh();
  f.create(A);
  const code = f.invite(A).code;
  const loose = (code.slice(0, 4) + '-' + code.slice(4) + ' ').toLowerCase();
  assert.strictEqual(f.join(B, loose, 'ip').ok, true);
});

test('only the hash of a code is kept', () => {
  const { f, dir } = fresh();
  f.create(A);
  const code = f.invite(A).code;
  f.flush();
  assert.ok(!fs.readFileSync(path.join(dir, 'family.json'), 'utf8').includes(code));
});

test('code works once and expires', () => {
  const { f, clock } = fresh();
  f.create(A);
  const code = f.invite(A).code;
  assert.strictEqual(f.join(B, code, 'ip').ok, true);
  assert.deepStrictEqual(f.join(C, code, 'ip'), { error: 'code' });
  const code2 = f.invite(A).code;
  clock.t += FAMILY.INVITE_MS + 1;
  assert.deepStrictEqual(f.join(C, code2, 'ip'), { error: 'code' });
});

test('cannot join twice or a full family', () => {
  const { f, dir } = fresh();
  f.create(A); f.create(D);
  const code = f.invite(A).code;
  assert.deepStrictEqual(f.join(D, code, 'ip'), { error: 'already' });
  f.flush();
  assert.strictEqual(sizeOf(dir, A), 1); assert.strictEqual(sizeOf(dir, D), 1);
  const pending = f.invite(A).code;
  for (let i = 0; i < FAMILY.MAX_MEMBERS - 1; i++) assert.strictEqual(f.join(person('m' + i), f.invite(A).code, 'ip').ok, true);
  assert.deepStrictEqual(f.invite(A), { error: 'full' });
  assert.deepStrictEqual(f.join(person('late'), pending, 'ip'), { error: 'full' });
});

test('at most 3 open invites', () => {
  const { f } = fresh();
  f.create(A);
  const codes = [f.invite(A).code, f.invite(A).code, f.invite(A).code];
  assert.deepStrictEqual(f.invite(A), { error: 'invites' });
  assert.strictEqual(f.join(B, codes[0], 'ip').ok, true);
  assert.strictEqual(f.invite(A).ok, true);
});

test('invite without a family is refused', () => {
  const { f } = fresh();
  assert.deepStrictEqual(f.invite(A), { error: 'none' });
  f.create(A);
  assert.deepStrictEqual(f.create(A), { error: 'already' });
});

test('wrong codes are limited', () => {
  const { f, clock } = fresh();
  f.create(A);
  const code = f.invite(A).code;
  for (let i = 0; i < 10; i++) assert.deepStrictEqual(f.join(B, 'AAAAAAAA', 'ip1'), { error: 'code' });
  assert.deepStrictEqual(f.join(B, code, 'ip1'), { error: 'rate' });
  assert.deepStrictEqual(f.peek(B, code, 'ip1'), { error: 'rate' });
  assert.strictEqual(f.join(C, code, 'ip2').ok, true);
  clock.t += HOUR + 1;
  assert.deepStrictEqual(f.join(B, code, 'ip1'), { error: 'code' });   /* the hour passed, but C used the code */
  const g = fresh().f;
  g.create(A);
  const code2 = g.invite(A).code;
  for (let i = 0; i < 20; i++) assert.deepStrictEqual(g.peek(B, 'BBBBBBBB', 'ip' + i), { error: 'code' });
  assert.deepStrictEqual(g.peek(B, 'BBBBBBBB', 'ip-new'), { error: 'rate' });
  assert.deepStrictEqual(g.join(B, code2, 'ip-other'), { error: 'rate' });
});

test('only the creator removes; the first to join takes over; the last one out ends the family', () => {
  const { f, dir, clock } = fresh();
  f.create(A);
  f.join(B, f.invite(A).code, 'ip'); clock.t += 1000;
  f.join(C, f.invite(A).code, 'ip');
  assert.deepStrictEqual(f.remove(B, C.name), { error: 'creator' });
  assert.deepStrictEqual(f.remove(A, 'nobody'), { error: 'member' });
  assert.deepStrictEqual(f.remove(A, A.name), { error: 'member' });
  assert.deepStrictEqual(f.remove(A, C.name), { ok: true });
  assert.deepStrictEqual(f.remove(D, B.name), { error: 'none' });
  f.leave(A);
  f.flush();
  const fam = Object.values(saved(dir).families)[0];
  assert.strictEqual(fam.by, B.key);
  assert.strictEqual(fam.members.length, 1);
  f.leave(B);
  f.flush();
  assert.deepStrictEqual(saved(dir).families, {});
});

test('forgetting an account leaves its family', () => {
  const { f, dir } = fresh();
  f.create(A);
  f.join(B, f.invite(A).code, 'ip');
  f.forget(B.key);
  f.forget('never-seen');
  f.flush();
  assert.strictEqual(sizeOf(dir, A), 1);
  assert.strictEqual(sizeOf(dir, B), 0);
});

test('kept across a restart', () => {
  const { f, dir } = fresh();
  f.create(A);
  f.join(B, f.invite(A).code, 'ip');
  f.flush();
  const g = fresh(dir).f;
  assert.deepStrictEqual(g.create(B), { error: 'already' });
  assert.deepStrictEqual(g.leave(A), { ok: true });
  g.flush();
  assert.strictEqual(Object.values(saved(dir).families)[0].by, B.key);
});
