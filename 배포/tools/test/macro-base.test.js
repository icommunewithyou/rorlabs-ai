'use strict';
/* a weaker won and dearer loans: what they cost over the next year (tools/macro-base.js → api/calib-data.js macro → M4) */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const B = require('../macro-base.js');
const CAL = require('../../api/calib-data.js');
const E = require('../../api/engine.js');

const ME = { country: 'KR', age: 40, sex: 'm', occ: 0, income: 363, sido: '서울특별시', sgg: '서초구', house: 1, health: 1, housing: 0 };
const months = v => v.map((x, i) => [String(200001 + i), x]);
const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, a + ' is not within ' + d + ' of ' + b);
const m4 = r => r.mi.M4 / 100 * r.T * r.A;

test('the price effect of the won follows the Bank of Korea: 0.28 by month 3 and 0.47 by month 12, 0.31 and 1.61 in a surge', () => {
  near(B.passed('usual', 3) * 10, 0.28, 1e-9); near(B.passed('usual', 12) * 10, 0.47, 1e-9);
  near(B.passed('surge', 3) * 10, 0.31, 1e-9); near(B.passed('surge', 12) * 10, 1.61, 1e-9);
  assert.equal(B.passed('usual', 0), 0); assert.equal(B.passed('usual', 30), B.passed('usual', 12));
});
test('a surge is three rises in a row that add up to 10%', () => {
  assert.deepEqual(B.surges([100, 104, 108, 112, 110]), [false, true, true, true, false]);
  assert.deepEqual(B.surges([100, 106, 112, 111]), [false, false, false, false]);
  assert.deepEqual(B.surges([100, 101, 102, 103, 104]), [false, false, false, false, false]);
});
test('the surges found are the ones the Bank of Korea names', () => {
  const won = JSON.parse(fs.readFileSync(B.RAW, 'utf8')).won.filter(x => x[0] >= '200001'), hot = B.surges(won.map(x => x[1]));
  assert.deepEqual([...new Set(won.filter((x, i) => hot[i]).map(x => x[0].slice(0, 4)))], ['2000', '2001', '2007', '2008', '2021', '2022']);
});
test('a steady won and a steady loan rate cost nothing, a fall is no gain', () => {
  assert.equal(B.expected(B.priceLosses(months(Array(14).fill(1000)))).rate, 0);
  assert.equal(B.expected(B.rateLosses(months([5, ...Array(13).fill(4)]))).rate, 0);
});
test('a loan rate one point up for the year costs one percent of the debt', () => {
  near(B.rateLosses(months([4, ...Array(12).fill(5)]))[0][1], 0.01, 1e-12);
});
test('the engine file holds what the statistics give', () => {
  assert.deepEqual(CAL.macro, B.macro(JSON.parse(fs.readFileSync(B.RAW, 'utf8'))));
});
test('the usual person: one step in the money area, in won, and no other area moves', () => {
  const r = E.stage1(ME), x = r.macro, step = r.trace.M4.filter(s => s.f === 'macro');
  assert.equal(step.length, 1); assert.ok(step[0].v < 0);
  assert.equal(x.loss, x.won.loss + x.loan.loss); assert.equal(x.loan.own, false);
  near(x.won.loss, x.won.spend * CAL.macro.won.rate, 1); near(x.loan.loss, x.loan.debt * CAL.macro.loan.rate, 1);
  for (const k in r.trace) if (k !== 'M4') assert.ok(!r.trace[k].some(s => s.f === 'macro'), k);
});
test('the floating debt given in the second stage takes the place of the guess, won for won', () => {
  const a = E.stage2(ME, { floatLoan: 0 }), b = E.stage2(ME, { floatLoan: 30000 });
  assert.equal(a.macro.loan.loss, 0); assert.equal(b.macro.loan.own, true); assert.equal(b.macro.loan.debt, 3e8);
  near(m4(b) - m4(a), 3e8 * CAL.macro.loan.rate, 0.002 * b.T * b.A);
  assert.equal(b.macro.loan.worst, Math.round(3e8 * CAL.macro.loan.worst));
});
test('an answer equal to the guess, or none, changes nothing', () => {
  const one = E.stage1(ME), two = E.stage2(ME, {});
  assert.equal(two.idx, one.idx); assert.deepEqual(two.macro, one.macro); assert.ok(!two.trace2.M4);
});
test('a guess given back as an answer gives the same result', () => {
  const one = E.stage1(ME); near(E.stage2(ME, { floatLoan: one.macro.loan.debt / 1e4 }).idx, one.idx, 0.05);
});
test('with linked investments the loan still counts in full, won for won', () => {
  const who = { ...ME, assets: { dep: 1000, coin: 5000 } };
  for (const more of [{ derivCoin: 5000 }, { derivCoin: 0 }, { invest: 3000 }, { derivCoin: 5000, annualIncome: 8000 }]) {
    const a = E.stage2(who, { deposits: 1000, ...more, floatLoan: 0 }), b = E.stage2(who, { deposits: 1000, ...more, floatLoan: 100000 });
    near((m4(b) - m4(a)) / (b.macro.loss - a.macro.loss), 1, 0.03);
  }
});
test('another income in the second stage: the new share of both parts, nothing of the old', () => {
  const a = E.stage2(ME, { annualIncome: 9000, floatLoan: 0 }), b = E.stage2(ME, { annualIncome: 9000, floatLoan: 100000 });
  assert.equal(b.A, 9e7); near((m4(b) - m4(a)) / (b.macro.loss - a.macro.loss), 1, 0.03);
  assert.equal(a.macro.won.loss, E.stage1({ ...ME, income: 750 }).macro.won.loss);
});
test('nonsense is not an amount', () => {
  for (const v of ['', null, -5, 'abc', NaN, Infinity]) assert.equal(E.stage2(ME, { floatLoan: v }).idx, E.stage1(ME).idx, String(v));
});
test('the loan answer never leaves the device: what is sent is as if it had not been given', () => {
  const s2 = { credit: 700 }, with_ = E.stage2(ME, { ...s2, floatLoan: 50000 }), without = E.stage2(ME, s2);
  const a = E.serverPayload('t', ME, with_), b = E.serverPayload('t', ME, without);
  assert.deepEqual(a, b); assert.ok(with_.idx > without.idx);
});
test('people with less income spend more of it, so the won weighs more on them', () => {
  const share = income => { const r = E.stage1({ ...ME, income }); return r.macro.won.loss / r.A; };
  assert.ok(share(200) > share(363)); assert.ok(share(363) > share(900));
});
test('the U.S. calculation knows nothing of it', () => {
  const r = E.stage1({ ...ME, country: 'US', income: 5000, fx: 1 });
  assert.equal(r.macro, undefined); assert.ok(!r.trace.M4.some(s => s.f === 'macro'));
});
