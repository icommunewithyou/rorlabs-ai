'use strict';
/* engine 3.4.0: the won amount of coming rule changes (api/law-calc.js) goes into the legal area (M9) */
require('./law-pin.js').install();   /* the table the expected numbers were written for */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../../api/engine.js');
const CAL = require('../../api/calib-data.js');
const CALC = require('../../api/law-calc.js');

const P = { age: 58, sex: 'm', occ: 0, house: 1, income: 363, health: 1, housing: 0, sido: '부산광역시', sgg: '해운대구', country: 'KR', asOf: '2027-01', assets: { dep: 1000 } };
const US = { age: 40, sex: 'm', occ: 0, house: 1, income: 5000, health: 1, housing: 0, country: 'US', fx: 1, regionCat: 2,
  assets: { dep: 3000, stock: 4000, deriv: 500, coin: 500 } };
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 0, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };
const OTHERS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8'];
const item = (r, id) => r.law.items.find((i) => i.id === id);
const step = (tr, f) => (tr.M9 || []).find((s) => s.f === f);
const pts = (f) => -100 * Math.log(f) / Math.LN2;
const deepFreeze = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(deepFreeze); Object.freeze(x); } return x; };
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, a + ' vs ' + b);
/* won a year in the legal area; the index is kept to 0.1, the points to whole ones (0.35%) */
const m9Won = (r) => r.mi.M9 / 100 * r.T * r.A;
const slack = (r) => 0.0036 * m9Won(r) + 0.001 * r.T * r.A;

/* the engine as the browser core builds it: the factory called with a get of our own. A name in `parts` answers that
   value (null = the model on the device has no such table), any other name its file in api/ */
const SRC = fs.readFileSync(path.join(__dirname, '../../api/engine.js'), 'utf8');
function engineWith(parts) {
  const box = { __rorCore: 1 };
  new Function('module', 'self', SRC)(undefined, box);
  return box.__rorFactory((g, file) => (g in parts ? parts[g] : require('../../api/' + file)));
}
/* an engine whose rule changes add up to exactly `sum` won */
const withSum = (sum) => engineWith({ RORLawCalc: { FIELDS: CALC.FIELDS, compute: (T, who, asOf) => ({ asOf, sum, items: [], missing: [], past: [] }) } });

test('engine 3.4.0', () => assert.equal(E.VERSION, '3.4.0'));

/* ---- first stage ---- */
test('the pension change adds its won amount to the area', () => {
  const a = E.stage1({ ...P, asOf: undefined }), b = E.stage1(P);
  assert.equal(b.law.sum, 108900); assert.equal(a.law, undefined);
  assert.ok(Math.abs((b.mi.M9 - a.mi.M9) / 100 * b.T * b.A - 108900) < 3700);      /* 영역 지수를 0.1로 끊는 오차 */
  for (const k of OTHERS) assert.equal(a.mi[k], b.mi[k]);
});
test('the first stage says what it counted, and what it could not', () => {
  const r = E.stage1(P);
  assert.deepEqual(Object.keys(r.law).sort(), ['asOf', 'items', 'missing', 'over', 'past', 'sum', 'used']);
  assert.deepEqual([r.law.asOf, r.law.used, r.law.over, r.law.past], ['2027-01', 108900, false, []]);
  assert.deepEqual(r.law.items.map((i) => [i.id, i.won]), [['nps', 108900]]);
  assert.ok(r.law.missing.includes('jbt'));
  const s = step(r.trace, 'law'), before = 500 + step(r.trace, 'court').v;
  near(s.v, pts(1 + 108900 / (CAL.meta.F * CAL.W.M9 * r.A * Math.pow(2, (500 - before) / 100))), 0.06);
});
test('no month, no change: every number is the one without the law table', () => {
  const none = engineWith({ RORLaw: null });
  for (const asOf of [undefined, null, '']) {
    assert.deepEqual(E.stage1({ ...P, asOf }), none.stage1({ ...P, asOf }));
    assert.equal(E.stage2({ ...P, asOf }, SALE).law, undefined);
  }
});
test('a broken month never breaks the index: the comparison falls back to its own month and says so', () => {
  const good = E.stage1(P);
  for (const asOf of ['2027-13', 'soon', '2025-05', 202701, {}, true]) {
    const r = E.stage1({ ...P, asOf });
    assert.equal(r.law.asOf, '2027-01', String(asOf)); assert.equal(r.idx, good.idx);
    assert.equal(E.stage2({ ...P, asOf }, SALE).idx, E.stage2(P, SALE).idx);
  }
});
test('an age, occupation or income not given is missing, not guessed', () => {
  for (const k of ['age', 'occ', 'income']) for (const v of [undefined, null, '']) {
    const r = E.stage1({ ...P, [k]: v }); assert.ok(r.law.missing.includes('nps'), k); assert.equal(r.law.sum, 0); assert.ok(isFinite(r.idx));
  }
  assert.equal(E.stage1({ ...P, age: '58', occ: '0', income: '363' }).law.sum, 108900);      /* the engine reads its own answers as numbers too */
});
test('the U.S. result is the same with and without a month', () => {
  const U = { ...US, asOf: '2027-01' };
  assert.deepEqual(E.stage1(U), E.stage1(US));
  assert.deepEqual(E.stage2(U, { credit: 700, ...SALE }), E.stage2(US, { credit: 700, ...SALE }));
});

/* ---- second stage ---- */
test('nothing answered: the second stage is the first, with no step of its own', () => {
  const a = E.stage1(P), b = E.stage2(P, {});
  assert.deepEqual([b.idx, b.idxLo, b.idxHi, b.mi, b.law], [a.idx, a.idxLo, a.idxHi, a.mi, a.law]);
  assert.deepEqual(b.trace2, {}); assert.equal(b.shared, undefined);
});
test('a large sale stops at the area limit and keeps the real amount', () => {
  const r = E.stage2(P, SALE);
  assert.ok(r.law.over); assert.equal(r.law.items.find(i => i.id === 'cgt').won, 45905000); assert.ok(r.mi.M9 > 64 && r.mi.M9 < 64.6);
  assert.equal(r.m.M9, 0); assert.equal(r.law.used, r.law.sum); assert.ok(r.law.sum >= 45905000);
  const plain = E.stage2(P, {}); for (const k of OTHERS) assert.equal(r.mi[k], plain.mi[k]);
});
test('a total below zero counts as zero', () => {
  const who = { ...P, age: 62, income: 500 }, r = E.stage2(who, { rentMonth: 150 });
  assert.equal(r.law.sum, -660000); assert.equal(r.law.used, 0); assert.equal(r.law.over, false);
  assert.equal(r.mi.M9, E.stage2(who, {}).mi.M9);
});
test('new answers that bring the total below zero take the first stage amount out again', () => {
  const who = { ...P, income: 500 }, r = E.stage2(who, { rentMonth: 150 }), off = E.stage1({ ...who, asOf: undefined });
  assert.ok(r.law.sum < 0 && E.stage1(who).law.sum > 0); assert.equal(r.law.used, 0); assert.equal(r.mi.M9, off.mi.M9);
  const s = step(r.trace2, 'law2'); assert.equal(s.v, -step(r.trace, 'law').v); assert.equal(s.x.raw, 0);
});
test('the second stage puts its own amount in place of the first, not on top of it', () => {
  const car = { carKind: 1, carYm: 202704, carPrice: 3000 }, r = E.stage2(P, car), off = E.stage2({ ...P, asOf: undefined }, car);
  assert.ok(r.law.sum > 108900 + 100000 && !r.law.over);
  near(m9Won(r) - m9Won(off), r.law.sum, slack(r) + slack(off));
  const s = step(r.trace2, 'law2'); near(s.x.raw, s.v + step(r.trace, 'law').v, 0.11);
});
test('the yearly income of the second stage is the one the pension change uses', () => {
  const r = E.stage2(P, { annualIncome: 7644 });                                              /* 637만 원 a month */
  assert.equal(item(r, 'nps').won, 191100); assert.equal(E.stage2(P, { annualIncome: 0 }).law.sum, 108900);
  const off = E.stage2({ ...P, asOf: undefined }, { annualIncome: 7644 });
  near(m9Won(r) - m9Won(off), 191100, slack(r) + slack(off));
  assert.equal(r.shared, undefined, 'yearly income is not one of the new answers');
});
test('the same income in both stages changes nothing', () => {
  const r = E.stage2(P, { annualIncome: 363 * 12 }); assert.equal(r.idx, E.stage1(P).idx); assert.equal(step(r.trace2, 'law2'), undefined);
});
test('completeness still counts the same eight answers', () => { const r = E.stage2(P, SALE); assert.equal(r.s2Fields, 8); assert.equal(r.s2Filled, 0); });
test('a plan whose month has passed is told, not counted', () => {
  const r = E.stage2({ ...P, asOf: '2027-06' }, SALE); assert.deepEqual(r.law.past, ['sell']); assert.equal(item(r, 'cgt'), undefined);
});
test('nothing passed in is changed', () => {
  const a = deepFreeze(JSON.parse(JSON.stringify(P))), b = deepFreeze({ ...SALE, credit: 700, carYears: 4 });
  assert.ok(isFinite(E.stage2(a, b).idx)); assert.ok(isFinite(E.stage1(a).idx));
});

/* ---- the limit ---- */
test('exactly at the limit is not over it; one won more is', () => {
  const before = 500 + E.courtEffect(P.sido, P.sgg).v, area = CAL.meta.F * CAL.W.M9 * 363 * 12 * 10000 * Math.pow(2, (500 - before) / 100);
  const limit = area * (Math.pow(2, before / 100) - 1);                                        /* the won that bring the score to 0 */
  const at = withSum(Math.floor(limit)).stage1(P), past = withSum(Math.ceil(limit)).stage1(P);
  assert.deepEqual([at.m.M9, at.law.over], [0, false]); assert.deepEqual([past.m.M9, past.law.over], [0, true]);
  assert.equal(at.mi.M9, past.mi.M9); assert.equal(past.law.used, Math.ceil(limit));
});
test('the step is not held back at the size one statistic may have', () => {
  const s = step(E.stage2(P, SALE).trace2, 'law2'); assert.ok(s.v < -200 && s.x.raw < s.v);
});

/* ---- not driving ---- */
test('not driving removes the fines', () => assert.ok(E.stage2(P, { carYears: 4 }).mi.M9 < E.stage2(P, { carYears: 3 }).mi.M9));
test('the district step and the no-fines step add up to the civil part alone', () => {
  for (const [sido, sgg] of [['서울특별시', '중구'], ['부산광역시', '해운대구'], ['경기도', '고양시'], ['전남광주통합특별시', '목포시'], ['울산광역시', '중구']]) {
    const r = E.stage2({ ...P, sido, sgg, asOf: undefined }, { carYears: 4 }), K = CAL.court, court = step(r.trace, 'court');
    near((court ? court.v : 0) + step(r.trace2, 'noFines').v, pts(K.c * (1 - K.s + K.s * court.x.rr)), 0.11);
    near(r.m.M9, 500 + pts(K.c * (1 - K.s + K.s * court.x.rr)), 1.1);
  }
});
test('with no place given the fines still go', () => {
  const r = E.stage2({ ...P, sido: undefined, sgg: undefined }, { carYears: 4 }); near(step(r.trace2, 'noFines').v, pts(CAL.court.c), 0.06);
});
test('the rule changes keep their won amount for someone who does not drive', () => {
  const on = E.stage2(P, { carYears: 4 }), off = E.stage2({ ...P, asOf: undefined }, { carYears: 4 });
  assert.equal(on.law.sum, 108900); near(m9Won(on) - m9Won(off), 108900, slack(on) + slack(off));
});
test('no-fines works without a month and is not one of the new answers', () => {
  const r = E.stage2({ ...P, asOf: undefined }, { carYears: 4 }); assert.ok(step(r.trace2, 'noFines').v > 0); assert.equal(r.law, undefined); assert.equal(r.shared, undefined);
});

/* ---- the error band: 20% of the won of the rule changes, 40% of the won of the fines, as the points they move, up or down, whichever is
   more: points are a logarithm, so less won moves further than more won ---- */
const lossOf = (points) => CAL.meta.F * CAL.W.M9 * Math.pow(2, (500 - points) / 100);         /* a share of income */
const without = (tr, f) => ({ ...tr, M9: (tr.M9 || []).filter((s) => !f.includes(s.f)) });
test('a step that brings its own error is counted with it, and in place of the first stage one', () => {
  const sh = { M9: 1 }, of = (tr, tr2, gone) => E.bandOf({ M9: tr }, sh, tr2 && { M9: tr2 }, gone);
  const want = (e) => Math.round(1.96 * Math.sqrt(Math.pow(pts(1 / (1 + CAL.L.M9.rel)), 2) + e * e));
  assert.equal(of([]), want(0));
  assert.equal(of([{ f: 'law', v: -300, x: { err: 25 } }]), want(25)); assert.equal(of([{ f: 'law', v: -300, x: { err: 0 } }]), want(0));
  assert.equal(of([{ f: 'law', v: -300, x: { err: 25 } }], [{ f: 'law2', v: -200, x: { raw: -500, err: 28 } }], { M9: { law: 1 } }), want(28));
  assert.equal(of([], [{ f: 'noFines', v: 100, x: { err: 50 } }]), want(50));
});
test('the employee: the error is what 20% less won would move, more than 20% more would', () => {
  const r = E.stage1(P), s = step(r.trace, 'law'), before = lossOf(500 + step(r.trace, 'court').v), x = 108900 / r.A;
  near(s.x.err, 100 * Math.log2((before + x) / (before + 0.8 * x)), 0.01); assert.ok(s.x.err > 100 * Math.log2((before + 1.2 * x) / (before + x)) && s.x.err < 100 * Math.log2(1 / 0.8));
  assert.deepEqual([r.band, r.idxLo, r.idxHi], [28, 79.9, 117.8]);
});
test('SALE: far over the limit, 20% more or less would show nothing, so the step adds no width', () => {
  const r = E.stage2(P, SALE);
  assert.equal(step(r.trace2, 'law2').x.err, 0);
  assert.equal(r.band, E.bandOf(without(r.trace, ['law']), r.shares, without(r.trace2, ['law2'])));
  assert.deepEqual([r.band, r.idxLo, r.idxHi], [51, 109.8, 222.7]);                          /* 158, 52.6 ~ 470.5 when it was 20% of the points */
});
test('near the limit the side that shows more counts, and only what shows of it', () => {
  const before = 500 + E.courtEffect(P.sido, P.sgg).v, A = 363 * 12 * 10000, wonAt = (score) => Math.round(A * (lossOf(score) - lossOf(before)));
  const less = (score) => -100 * Math.log2(1 - 0.2 * (1 - lossOf(before) / lossOf(score))), err = (score) => step(withSum(wonAt(score)).stage1(P).trace, 'law').x.err;
  near(err(5), less(5), 0.01); near(err(100), less(100), 0.01); assert.ok(less(5) > 30);     /* 20% more would show 5 points and no more */
  near(err(0), less(0), 0.01); near(err(-10), less(-10) - 10, 0.01);                         /* over it: 20% more shows nothing, 20% less does */
  assert.equal(err(-40), 0);
  const at = withSum(wonAt(-10)).stage1(P); assert.deepEqual([at.m.M9, at.law.over], [0, true]); assert.ok(at.band > E.bandOf(without(at.trace, ['law']), at.shares));
});
test('the second stage hands over the error of its own amount', () => {
  const car = { carKind: 1, carYm: 202704, carPrice: 3000 }, r = E.stage2(P, car), s = step(r.trace2, 'law2');
  const before = lossOf(500 + step(r.trace, 'court').v), x = r.law.sum / r.A;
  near(s.x.err, 100 * Math.log2((before + x) / (before + 0.8 * x)), 0.01);
  assert.equal(r.band, E.bandOf(r.trace, r.shares, r.trace2, { M9: { law: 1 } }));
});
test('no fines: the error is what 40% more fines taken out would move', () => {
  const r = E.stage2({ ...P, asOf: undefined }, { carYears: 4 }), s = step(r.trace2, 'noFines');
  const q = Math.pow(2, -s.v / 100);                                                            /* what is left of the loss */
  near(s.x.err, -100 * Math.log2((q - 0.4 * (1 - q)) / q), 0.01);
  const on = E.stage2(P, { carYears: 4 }), over = E.stage2(P, { ...SALE, carYears: 4 });
  assert.ok(step(on.trace2, 'noFines').x.err < s.x.err, 'the fines are a smaller part of a loss with rule changes in it');
  assert.equal(step(over.trace2, 'noFines').x.err, 0);
});
test('a fines share too big to take 40% more of stops at the top score', () => {
  const cal = JSON.parse(JSON.stringify(CAL)); cal.court.c = 0.1;
  const r = engineWith({ RORCalib: cal }).stage2({ ...P, asOf: undefined }, { carYears: 4 }); assert.ok(isFinite(r.band) && isFinite(r.idxHi)); assert.ok(step(r.trace2, 'noFines').x.err <= 1000);
});

/* ---- a first stage over the limit (no real person gets there: a made-up amount) ---- */
test('the second stage starts from the score before the first stage amount, not from the clipped one', () => {
  const FAR = 100000000, SMALL = 500000;
  const made = engineWith({ RORLawCalc: { FIELDS: CALC.FIELDS, compute: (T, who, asOf) => ({ asOf, sum: who.a.rentMonth ? SMALL : FAR, items: [], missing: [], past: [] }) } });
  const one = made.stage1(P), same = made.stage2(P, {}), small = made.stage2(P, { rentMonth: 1 }), right = withSum(SMALL).stage1(P);
  assert.deepEqual([one.m.M9, one.law.over], [0, true]);
  assert.deepEqual([same.m, same.law, same.trace2, same.idx, same.band], [one.m, one.law, {}, one.idx, one.band]);
  assert.equal(small.m.M9, right.m.M9); assert.equal(small.law.over, false); assert.equal(small.idx, right.idx); assert.equal(small.band, right.band);
  const idle = made.stage2(P, { carYears: 4 }); assert.deepEqual([idle.m.M9, idle.law.over], [0, true]);
});
test('a result says nothing of it: with a month there is only `law` more', () => {
  const keys = (r) => Object.keys(r).sort(), plus = (r) => keys(r).concat('law').sort(), N = { ...P, asOf: undefined };
  assert.deepEqual(keys(E.stage1(P)), plus(E.stage1(N))); assert.deepEqual(keys(E.stage2(P, {})), plus(E.stage2(N, {})));
});

/* ---- a model saved before the law table ---- */
test('an older saved model without the law table still gives an index', () => {
  const old = JSON.parse(JSON.stringify(CAL)); delete old.court.c; delete old.meta.us; delete old.L.M9.us;
  for (const parts of [{ RORLaw: null }, { RORLaw: null, RORLawCalc: null }, { RORLawCalc: null }, { RORLaw: null, RORCalib: old }, { RORLaw: null, RORLawCalc: null, RORCalib: null }]) {
    const oldE = engineWith(parts), r = oldE.stage1(P);
    assert.ok(isFinite(r.idx)); assert.equal(r.law, undefined);
    const r2 = oldE.stage2(P, { ...SALE, credit: 700, carYears: 4 });
    assert.ok(isFinite(r2.idx) && isFinite(r2.idxHi)); assert.equal(r2.law, undefined);
    assert.equal(r2.idx, oldE.stage2(P, { credit: 700, carYears: 4 }).idx);
  }
  assert.equal(engineWith({ RORLaw: null }).stage1(P).idx, E.stage1({ ...P, asOf: undefined }).idx);
  assert.equal(engineWith({}).stage1(P).law.sum, 108900);
  assert.equal(engineWith({ RORLaw: null, RORCalib: old }).stage2(P, { carYears: 4 }).trace2.M9, undefined, 'its base has no fines to take out');
});
