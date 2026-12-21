/* 보험금 점검 (insurance.html): the pure calculations shared by tools/build-insurers.js and the page. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const FILE = require.resolve('../../site/assets/ror-insurers.js');
const C = require(FILE);
const Z = { unpaid: 0, cancelAfter: 0, fastRate: 0, fastDays: 0, lateRate: 0, lateDays: 0 };

test('isNoClaims only when all six claim numbers are zero', () => {
  assert.equal(C.isNoClaims(Z), true);
  assert.equal(C.isNoClaims({ ...Z, unpaid: 1.2 }), false);
  assert.equal(C.isNoClaims(null), false);
});

test('avgComplaints averages the quarters present and counts them', () => {
  assert.deepEqual(C.avgComplaints({ '2025Q4': { per100k: 4 }, '2026Q1': null, '2026Q2': { per100k: 5 }, '2026Q3': { per100k: 6.333 } }), { value: 5.11, n: 3 });
  assert.deepEqual(C.avgComplaints({ '2026Q1': null, '2026Q2': null }), { value: null, n: 0 });
  assert.deepEqual(C.avgComplaints(null), { value: null, n: 0 });
});

test('staleByCycle: half after 270 days, quarter after 150', () => {
  const s = { a: { asOf: '2026-06-30', cycle: 'half' }, b: { asOf: '2026-09-30', cycle: 'quarter' } };
  assert.deepEqual(C.staleByCycle(s, '2027-03-27').map((x) => x.key), ['b']);   // a: day 270, not yet
  assert.deepEqual(C.staleByCycle(s, '2027-03-28').map((x) => x.key), ['a', 'b']);
  assert.deepEqual(C.staleByCycle(s, '2027-02-27'), []);                       // b: day 150
  assert.deepEqual(C.staleByCycle(s, '2027-02-28').map((x) => x.key), ['b']);
});

test('auto view has no mis-selling column; situations name existing columns', () => {
  assert.ok(!C.VIEWS.auto.includes('missale'));
  assert.deepEqual(C.MAX_DAYS, { half: 270, quarter: 150 });
  Object.values(C.SITUATIONS).flat().forEach((k) => assert.ok(C.VIEWS.life.includes(k), k));
});

test('the module touches no page, storage or network', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  assert.ok(!/document\.|localStorage|fetch\(|XMLHttpRequest/.test(src));
});
