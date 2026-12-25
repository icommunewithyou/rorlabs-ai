/* Run: node --test tools/test — Korean second stage: every step comes from a recorded public statistic */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../api/engine.js');
const CAL = require('../../api/calib-data.js');

const pts = (f) => -100 * Math.log(f) / Math.LN2;
const r1 = (v) => Math.round(v * 10) / 10;
const near = (a, b) => assert.ok(Math.abs(a - b) <= 0.11, a + ' vs ' + b);
const KR = { age: 40, sex: 'm', occ: 0, house: 1, income: 400, health: 1, housing: 1, deposit: 2, hours: 3, country: 'KR',
  assets: { dep: 1000, stock: 2000, deriv: 300, coin: 300 } };
const US = { age: 40, sex: 'm', occ: 0, house: 1, income: 5000, health: 1, housing: 0, country: 'US', fx: 1, regionCat: 2,
  assets: { dep: 3000, stock: 4000, deriv: 500, coin: 500 } };
const who = (o) => Object.assign({}, KR, o);
const step = (r, mod, f) => ((r.trace2 && r.trace2[mod]) || []).find(s => s.f === f);
const HEALTH_1 = E.TABLES.HEALTH[1];

test('engine version is 3.4.0', () => { assert.equal(E.VERSION, '3.4.0'); });

test('nothing entered: the second stage equals the first', () => {
  const a = E.stage1(KR), b = E.stage2(KR, {});
  assert.equal(b.idx, a.idx); assert.deepEqual(b.trace2, {}); assert.deepEqual([b.s2Filled, b.s2Fields], [0, 8]);
});

test('chronic conditions: spending ratio of the same age band, replacing the self-rated health step', () => {
  const r = E.stage2(KR, { chronicN: 0 }), s = step(r, 'M1', 'krChronic');
  near(s.v, r1(pts(0.698)) - HEALTH_1); near(s.x.raw, pts(0.698));
  assert.deepEqual([s.x.n, s.x.band, s.x.rr, s.x.replaced, s.x.year], [0, 'young', 0.698, HEALTH_1, 2023]);
  const old = step(E.stage2(who({ age: 70 }), { chronicN: 3 }), 'M1', 'krChronic');
  near(old.x.raw, pts(1.252)); assert.equal(old.x.band, 'old');
});
test('chronic conditions under 19: no step, and the reason is recorded', () => {
  const r = E.stage2(who({ age: 18 }), { chronicN: 2 });
  assert.equal(step(r, 'M1', 'krChronic'), undefined); assert.deepEqual(r.skipped2, [{ f: 'krChronic', why: 'under19' }]);
  assert.equal(r.s2Filled, 1);
});

test('credit score: default-rate ratio of the band with a quarter share, capped at 200 points', () => {
  near(step(E.stage2(KR, { credit: 960 }), 'M4', 'krCredit').v, pts(0.75 + 0.25 * 0.047));
  const mid = step(E.stage2(KR, { credit: 650 }), 'M4', 'krCredit');
  near(mid.v, pts(0.75 + 0.25 * 4.409)); assert.deepEqual([mid.x.score, mid.x.from, mid.x.s, mid.x.assumed], [650, 600, 0.25, true]);
  assert.equal(step(E.stage2(KR, { credit: 100 }), 'M4', 'krCredit').v, -200);
  for (const bad of [1200, -5, 'abc']) assert.equal(step(E.stage2(KR, { credit: bad }), 'M4', 'krCredit'), undefined, String(bad));
});

test('years in the job: ratio of leaving the register by tenure band, with a quarter share because leaving is not only job loss', () => {
  near(step(E.stage2(KR, { tenure: 0.5 }), 'M4', 'krJobYears').v, pts(0.75 + 0.25 * 1.921));
  const long = step(E.stage2(KR, { tenure: 12 }), 'M4', 'krJobYears');
  near(long.v, pts(0.75 + 0.25 * 0.313)); assert.deepEqual([long.x.years, long.x.from, long.x.approx, long.x.s, long.x.assumed], [12, 10, true, 0.25, true]);
});
test('years in the job are skipped for people who are not working', () => {
  for (const occ of [11, 12, 13, 14]) {
    const r = E.stage2(who({ occ }), { tenure: 5 });
    assert.equal(step(r, 'M4', 'krJobYears'), undefined, 'occ ' + occ); assert.deepEqual(r.skipped2, [{ f: 'krJobYears', why: 'notWorking' }]);
  }
});

test('years insured as a driver: accident-rate ratio; "I do not drive" gives no step but counts as answered', () => {
  const fresh = step(E.stage2(KR, { carYears: 0 }), 'M3', 'krCarYears');
  near(fresh.v, pts(0.75 + 0.25 * 1.86)); assert.deepEqual([fresh.x.s, fresh.x.assumed, fresh.x.approx], [0.25, true, true]);
  near(step(E.stage2(KR, { carYears: 3 }), 'M3', 'krCarYears').v, pts(0.75 + 0.25 * 0.96));
  const none = E.stage2(KR, { carYears: 4 });
  assert.equal(step(none, 'M3', 'krCarYears'), undefined); assert.deepEqual(none.skipped2, [{ f: 'krCarYears', why: 'noDrive' }]); assert.equal(none.s2Filled, 1);
});

test('inputs without a public statistic no longer move the Korean index', () => {
  const old = { healthIns: true, carIns: true, employmentInsured: true, monthlyRepay: 200, loanBalance: 30000, visits: 20, pensionMonthly: 90,
    drivingScore: 95, accidents: 2, steps: 12000, screenHours: 9, propertyOwned: true, jobType: 4, chronic: 2 };
  const a = E.stage2(KR, {}), b = E.stage2(KR, old);
  assert.equal(b.idx, a.idx); assert.deepEqual(b.m, a.m); assert.deepEqual(b.trace2, {}); assert.equal(b.s2Filled, 0);
});
test('income and linked balances still work as before', () => {
  const r = E.stage2(KR, { annualIncome: 6000, deposits: 5000, invest: 1000, derivCoin: 0 });
  assert.ok(step(r, 'M4', 'assets2')); assert.equal(r.A, 6000 * 10000); assert.equal(r.s2Filled, 4);
});

/* the money score stops at 0, but the investment step is recorded in full: the second stage has to take out both or neither */
const RICH = (coin, dep = 0) => ({ country: 'KR', age: 40, sex: 'm', occ: 0, income: 200, sido: '서울특별시', sgg: '서초구', house: 1, health: 1, housing: 0,
  assets: { dep, coin } });
test('investments past the limit of the money score, then linked balances of zero: as if there had been none', () => {
  const none = E.stage1(RICH(0));
  for (const coin of [1000, 10000, 50000, 500000]) {
    const r = E.stage2(RICH(coin), { deposits: 0, derivCoin: 0 });
    assert.ok(Math.abs(r.m.M4 - none.m.M4) <= 1, coin + ': ' + r.m.M4 + ' vs ' + none.m.M4);
  }
});
test('with linked balances the first answer about savings and investments no longer matters', () => {
  const linked = { deposits: 2000, invest: 3000, derivCoin: 1000 }, want = E.stage2(RICH(0), linked).m.M4;
  assert.ok(want > 0 && want < 1000);
  for (const [coin, dep] of [[5000, 0], [50000, 0], [500000, 100000]]) {
    const got = E.stage2(RICH(coin, dep), linked).m.M4;
    assert.ok(Math.abs(got - want) <= 1, coin + ': ' + got + ' vs ' + want);
  }
});
test('past the limit the recorded steps of both stages still add up to the money score', () => {
  const r = E.stage2(RICH(50000), { deposits: 0, derivCoin: 0 });
  const sum = r.trace.M4.concat(r.trace2.M4).reduce((a, s) => a + s.v, 0);
  assert.ok(Math.abs(sum - r.m.M4) <= 1, sum + ' vs ' + r.m.M4);
});
test('past the limit and linked balances as large: the score stays at the limit', () => {
  assert.equal(E.stage2(RICH(50000), { deposits: 0, derivCoin: 100000 }).m.M4, 0);
});

test('the U.S. branch keeps its old rules', () => {
  const a = E.stage1(US), b = E.stage2(US, { healthIns: true, carIns: true, employmentInsured: true });
  assert.deepEqual([b.m.M1 - a.m.M1, b.m.M3 - a.m.M3, b.m.M4 - a.m.M4], [15, 12, 8]);
  assert.equal(E.serverPayload('t', US, b).data_completeness, 0.85);
});

test('without the second-stage statistics nothing is adjusted and nothing breaks', () => {
  const keep = CAL.stage2; delete CAL.stage2;
  try { const r = E.stage2(KR, { credit: 650, chronicN: 2, tenure: 3, carYears: 0 }); assert.deepEqual(r.trace2, {}); assert.equal(r.idx, E.stage1(KR).idx); }
  finally { CAL.stage2 = keep; }
});

test('range: new steps use their own reliability, and a replaced first-stage step leaves the range', () => {
  const r = E.stage2(KR, { chronicN: 2 }), s1 = E.stage1(KR);
  const withoutHealth = { M1: s1.trace.M1.filter(s => s.f !== 'health') };
  const chronicOnly = { M1: [{ f: 'krChronic', v: 0, x: { raw: step(r, 'M1', 'krChronic').x.raw } }] };
  const one = { M1: 1 };
  assert.equal(E.bandOf(s1.trace, one, r.trace2, { M1: { health: 1 } }), E.bandOf(withoutHealth, one, chronicOnly));
  const raw = Math.abs(step(r, 'M1', 'krChronic').x.raw), base = E.bandOf(withoutHealth, one, null);
  const expect = Math.max(10, Math.round(1.96 * Math.sqrt(Math.pow(base / 1.96, 2) + Math.pow(0.3 * raw, 2))));
  assert.ok(Math.abs(E.bandOf(withoutHealth, one, chronicOnly) - expect) <= 1);
});

test('data completeness sent to the server follows how many of the eight fields are filled', () => {
  const pay = (s2) => E.serverPayload('t', KR, E.stage2(KR, s2)).data_completeness;
  assert.equal(E.serverPayload('t', KR, E.stage1(KR)).data_completeness, 0.45);
  assert.equal(pay({}), 0.45); assert.equal(pay({ credit: 800, chronicN: 0, tenure: 3, carYears: 4 }), 0.65);
  assert.equal(pay({ credit: 800, annualIncome: 5000, tenure: 3, deposits: 1, invest: 1, derivCoin: 0, chronicN: 1, carYears: 2 }), 0.85);
});

test('a value the engine cannot use does not count as a filled field', () => {
  const r = E.stage2(KR, { credit: 1500, tenure: -1, chronicN: 5, carYears: true, annualIncome: 'abc', deposits: -3 });
  assert.equal(r.s2Filled, 0);
  assert.equal(E.stage2(KR, { credit: '820', chronicN: '0', carYears: 4, tenure: 0 }).s2Filled, 4);
});
test('a calibration missing one age band of the chronic table skips the step instead of failing', () => {
  const keep = CAL.stage2.chronic.old; delete CAL.stage2.chronic.old;
  try { assert.equal(step(E.stage2(who({ age: 70 }), { chronicN: 2 }), 'M1', 'krChronic'), undefined); }
  finally { CAL.stage2.chronic.old = keep; }
});
