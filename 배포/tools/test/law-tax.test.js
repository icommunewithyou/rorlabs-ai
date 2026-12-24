/* the tax formulas (api/law-tax.js) against worked examples: the research files and an independent prototype */
require('./law-pin.js').install();   /* the table the expected numbers were written for */
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../api/law-data.js');
const X = require('../../api/law-tax.js');

const near = (a, b) => assert.ok(Math.abs(a - b) <= 1, a + ' vs ' + b);   /* one won */
const clone = (x) => JSON.parse(JSON.stringify(x));
const deepFreeze = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(deepFreeze); Object.freeze(x); } return x; };

/* ---- 종합부동산세 ---- */
const H = (o) => Object.assign({ homes: 1, mine: 1, joint: false, parts: [20e8], live: 0, age: 58, hold: 0, stay: 0 }, o);
test('종부세 20억 한 채: 거주 −374,400 · 비거주 +499,200', () => {
  near(X.jbtChange(T, 2027, H({ live: 20e8 })).won, -374400);
  near(X.jbtChange(T, 2027, H()).won, 499200);
});
test('공시가격 12억은 0, 14억은 거주·비거주 모두 −460,800', () => {
  near(X.jbtChange(T, 2027, H({ parts: [12e8] })).won, 0);
  near(X.jbtChange(T, 2027, H({ parts: [14e8] })).won, -460800);
  near(X.jbtChange(T, 2027, H({ parts: [14e8], live: 14e8 })).won, -460800);
});
test('부부 공동명의 반반: 내 몫 거주 +38,400 · 비거주 +844,800', () => {
  near(X.jbtChange(T, 2027, H({ joint: true, parts: [10e8], live: 10e8 })).won, 38400);
  near(X.jbtChange(T, 2027, H({ joint: true, parts: [10e8] })).won, 844800);
});
test('두 채·세 채', () => {
  const two = X.jbtChange(T, 2027, H({ homes: 2, mine: 2, parts: [12e8, 8e8], live: 12e8 }));
  near(two.before, 3426371); near(two.after, 6931148);
  const three = X.jbtChange(T, 2027, H({ homes: 3, mine: 3, parts: [9e8, 7e8, 4e8], live: 9e8 }));
  near(three.before, 3672518); near(three.after, 7308777);                    /* 150% 상한이 먼저 걸린다(상한 전 7,980,755) */
});
test('세액공제와 150% 상한: 조사 파일의 예시(2027년 재산세 비율 60%)', () => {
  const T60 = clone(T); T60.series.jbt.find(x => x.from === '2027-01').v.propRatio.one = 0.6;
  near(X.jbtChange(T60, 2027, H({ live: 20e8, age: 62, hold: 10, stay: 10 })).after, 639360);
  near(X.jbtChange(T60, 2027, H({ parts: [60e8], live: 60e8, age: 71, hold: 16, stay: 16 })).after, 11507760);
});
test('the 150% limit takes last year\'s tax at last year\'s age and years (종합부동산세법 시행령 제5조②2호)', () => {
  const after = (won, age, years) => X.jbtChange(T, 2027, H({ parts: [won], live: won, age, hold: years, stay: years }));
  /* 60억, 62세·15년: 작년은 61세·14년이라 공제 60% → 10,806,400. (+ 재산세 10,170,000) × 1.5 − 10,170,000 = 21,294,600 */
  near(after(60e8, 62, 15).after, 25553520);
  near(after(60e8, 65, 10).after, 35279280);                                                 /* 작년 64세·9년: 40% */
  near(after(40e8, 70, 15).after, 10862640);                                                 /* 작년 69세·14년: 70% */
  near(after(60e8, 62, 15).before, 27016000 * .3 * 1.2);                                     /* before keeps the person as now: 20% + 50% */
  near(after(60e8, 0, 0).after, after(60e8, 1, 1).after);                                    /* nothing goes below zero */
});
test('the overlap is one formula for every household (시행령 제4조의3①), the top rate from the table', () => {
  /* 이사로 두 채 12억+8억, 60%: 집마다 2,250,000 + 1,290,000, 합계로 4,170,000 → 과세 4.2억의 겹치는 몫은 1,008,000 × 3,540/4,170 */
  near(X.jbt(T, 2027, H({ parts: [12e8, 8e8], live: 12e8 })).tax, 2340000 - 1008000 * 3540 / 4170);
  const t = clone(T), rows = t.tables.propertyTax.standard; rows[rows.length - 1].rate = .005;
  near(X.jbt(t, 2027, H({ live: 20e8 })).tax, 2340000 - 4.2e8 * .45 * .005);
});

/* the share of the tax the one-home credit takes away. 20억, lived in: 2,760,000 − 864,000 in 2026, 2,340,000 − 756,000 in 2027 */
const LEFT = { 2026: 1896000, 2027: 1584000, 2028: 1584000 };
const credit = (year, o) => +(1 - X.jbt(T, year, H(Object.assign({ live: 20e8 }, o))).tax / LEFT[year]).toFixed(6);
test('the age credit starts at 60, 65 and 70', () => {
  assert.deepEqual([59, 60, 64, 65, 69, 70].map(age => credit(2027, { age })), [0, .2, .2, .3, .3, .4]);
});
test('the years credit steps at 5, 10 and 15: holding in 2026, the better of the two in 2027, residence in 2028', () => {
  const Y = [4, 5, 9, 10, 14, 15];
  assert.deepEqual(Y.map(hold => credit(2026, { hold })), [0, .2, .2, .4, .4, .5]);
  assert.deepEqual(Y.map(stay => credit(2026, { stay })), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(Y.map(hold => credit(2027, { hold })), [0, .1, .1, .2, .2, .25]);
  assert.deepEqual(Y.map(stay => credit(2027, { hold: 15, stay })), [.25, .25, .25, .4, .4, .5]);
  assert.deepEqual(Y.map(hold => credit(2028, { hold })), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(Y.map(stay => credit(2028, { hold: 15, stay })), [0, .2, .2, .4, .4, .5]);
});
test('age and years together stop at 80%', () => {
  assert.equal(credit(2027, { age: 65, hold: 15, stay: 15 }), .8);
  assert.equal(credit(2027, { age: 70, hold: 15, stay: 15 }), .8);
});
test('the credit stops at 8 million won in 2027 and 6 million in 2028, without a limit in 2026', () => {
  const big = { parts: [60e8], live: 60e8 }, old = { age: 70, hold: 15, stay: 15 };
  const taken = (year) => X.jbt(T, year, H(big)).tax - X.jbt(T, year, H({ ...big, ...old })).tax;
  near(taken(2027), 8e6); near(taken(2028), 6e6);
  near(taken(2026), .8 * X.jbt(T, 2026, H(big)).tax);
});
test('with creditShare only that share of the tax gets the credit', () => {
  assert.equal(credit(2027, { age: 70, creditShare: .4 }), .16);
  assert.equal(credit(2027, { age: 70, creditShare: 1 }), .4);
  assert.equal(credit(2027, { age: 70, creditShare: 0 }), 0);
  /* 이사로 두 채: 12억(거주)+8억, 10년 보유한 8억 집을 판다. (1,484,287.8 × .92 − 1,782,043.2 × .84) × 1.2 */
  near(X.jbtChange(T, 2027, H({ parts: [12e8, 8e8], live: 12e8, hold: 10, creditShare: .4 })).won, -157646);
});
test('a temporary second home keeps the ordinary property tax ratio of 60% (지방세법 시행령 제109조①2호)', () => {
  near(X.jbt(T, 2027, H({ parts: [12e8, 8e8], live: 12e8 })).prop, 2250000 + 1290000);          /* the 150% limit counts with it too */
  near(X.jbt(T, 2027, H({ parts: [20e8], live: 20e8 })).prop, 2970000);                        /* one home: 45% as before */
});
test('a couple takes the cheaper way each year, the one-home rule when its credit wins', () => {
  /* 집 28억, 내 몫 14억. 특례 2027: (28−14)×.7 = 9.8억 → 8,540,000 − 1,764,000 = 6,776,000, 80% 공제 뒤 1,355,200의 절반 */
  const o = H({ joint: true, parts: [14e8], live: 14e8, age: 70, hold: 15, stay: 15 });
  near(X.jbt(T, 2027, o).tax, 677600);
  /* 공제가 없으면 특례는 3,388,000, 각자는 (14−9)×.7 = 3.5억 → 1,850,000 − 630,000 */
  near(X.jbt(T, 2027, { ...o, age: 58, hold: 0, stay: 0 }).tax, 1220000);
});
test('the property tax is for each home, a couple counts its share of the whole home', () => {
  near(X.jbt(T, 2027, H()).prop, 2970000);                                                   /* 9억×.4% − 63만 */
  near(X.jbt(T, 2027, H({ joint: true, parts: [10e8] })).prop, 1485000);
  near(X.jbt(T, 2027, H({ homes: 2, mine: 2, parts: [12e8, 8e8] })).prop, 2250000 + 1290000);
});
test('a second home in the household ends the one-home rule, even when only one is mine', () => {
  /* 9억+α: 4억+5억×1 = 9억 공제, (12−9)×.7=2.1억 → 1,050,000, 겹치는 몫 2.1억×.6×.4% */
  near(X.jbt(T, 2027, H({ homes: 2, parts: [12e8], live: 12e8 })).tax, 1050000 - 504000);
  assert.equal(X.jbt(T, 2027, H({ homes: 2, parts: [9e8] })).tax, 0);
  assert.ok(X.jbt(T, 2027, H({ homes: 2, parts: [9e8 + 1e4] })).tax > 0);
});
test('2028: both sides obey the 150% limit, and the limit is set from last year before its own limit', () => {
  const o = H({ homes: 3, mine: 3, parts: [9e8, 7e8, 4e8], live: 9e8 }), c = X.jbtChange(T, 2028, o);
  near(c.before, X.jbtChange(T, 2027, o).after); near(c.before, 7308777);
  near(c.after, 7980755);                                                                    /* 2028년 세율은 3주택에 같다 */
});
test('a year the table does not have gives null, no home gives 0', () => {
  assert.equal(X.jbt(T, 2025, H()), null); assert.equal(X.jbtChange(T, 2026, H()), null);
  assert.deepEqual(X.jbtChange(T, 2027, H({ homes: 0, mine: 0, parts: [] })), { before: 0, after: 0, won: 0 });
});

/* ---- 양도소득세 ---- */
const S = (o) => Object.assign({ homes: 2, adj: true, exempt: false, price: 12e8, gain: 3e8, share: 1, hold: 10, stay: 0 }, o);
const one = (o) => S(Object.assign({ homes: 1, price: 20e8, gain: 10e8, stay: 5 }, o));
test('2주택 매도: 유예 77,341,000 → 2027년 123,246,000', () => {
  near(X.cgt(T, '2026-04', S()), 77341000); near(X.cgt(T, '2026-05', S()), 123246000); near(X.cgt(T, '2027-04', S()), 123246000);
});
test('지분 절반 +21,875,000 · 3주택 +63,755,000 · 중과 제외와 비조정지역은 변화 0', () => {
  near(X.cgt(T, '2027-04', S({ share: .5 })) - X.cgt(T, '2026-01', S({ share: .5 })), 21875000);
  near(X.cgt(T, '2027-04', S({ homes: 3 })) - X.cgt(T, '2026-01', S({ homes: 3 })), 63755000);
  for (const o of [{ exempt: true }, { adj: false }]) near(X.cgt(T, '2027-04', S(o)), X.cgt(T, '2026-01', S(o)));
});
test('1주택 20억, 차익 10억: 거주 5년 43,901,000 → 60,621,000(2028) → 77,341,000(2029), 거주 10년은 8,184,000(2027)', () => {
  near(X.cgt(T, '2027-04', one()), 43901000); near(X.cgt(T, '2028-04', one()), 60621000); near(X.cgt(T, '2029-04', one()), 77341000);
  near(X.cgt(T, '2026-12', one({ stay: 10 })), 14124000); near(X.cgt(T, '2027-01', one({ stay: 10 })), 8184000);
  assert.equal(X.cgt(T, '2027-04', one({ price: 12e8 })), 0); assert.equal(X.cgt(T, '2027-04', one({ hold: 1 })), null);
});
test('one home: nothing at 12억, only the part above it just after', () => {
  assert.equal(X.cgt(T, '2027-04', one({ price: 12e8, gain: 12e8, stay: 0 })), 0);
  /* 12.1억, 차익 12.1억: 과세 1,000만, 보유 10년 20% → 800만 − 250만 = 550만의 6.6% */
  near(X.cgt(T, '2027-04', one({ price: 12.1e8, gain: 12.1e8, stay: 0 })), 363000);
  assert.ok(X.cgt(T, '2027-04', S({ price: 12e8 })) > 0);                                    /* 두 채면 12억이어도 낸다 */
});
test('the 25 million deduction: up to 30억, 10 years lived, one home, from 2027', () => {
  /* 30억, 차익 5억: 과세 3억, 80% 공제 → 6,000만. −2,500만 = 3,500만 / −250만 = 5,750만 */
  const o = one({ price: 30e8, gain: 5e8, stay: 10 }), big = 1.1 * (840000 + 21e6 * .15), small = 1.1 * (6240000 + 7.5e6 * .24);
  near(X.cgt(T, '2027-04', o), big); near(X.cgt(T, '2026-12', o), small);
  const above = { ...o, price: 30e8 + 1e4 };
  assert.ok(X.cgt(T, '2027-04', above) - small > 0 && X.cgt(T, '2027-04', above) - small < 100);
  near(X.cgt(T, '2027-04', { ...o, stay: 9 }), X.cgt(T, '2026-12', { ...o, stay: 9 }));
});
test('co-owners who are not a couple divide the 25 million by share, never below the ordinary 2.5 million (제103조④)', () => {
  /* 내 차익 5억, 과세 2억, 80% 공제 → 4,000만. 부부 −2,500만 = 1,500만 / 남 −1,250만 = 2,750만 */
  const o = one({ stay: 10, share: .5 });
  near(X.cgt(T, '2027-04', { ...o, couple: true }), 1.1 * 990000);
  near(X.cgt(T, '2027-04', { ...o, couple: false }), 1.1 * 2865000);
  near(X.cgt(T, '2027-04', o), 1.1 * 2865000);                                               /* not said: not a couple */
  near(X.cgt(T, '2027-04', { ...o, share: .05 }), 1.1 * 90000);                              /* 400만 − 250만 */
  near(X.cgt(T, '2026-12', { ...o, couple: false }), X.cgt(T, '2026-12', { ...o, couple: true }));
});
test('held 2 years: no long-holding deduction yet, lived in or not (제95조②, 보유 3년 이상)', () => {
  /* 과세 4억 − 250만 = 3.975억 */
  const full = 1.1 * (94060000 + 97.5e6 * .4);
  for (const ym of ['2027-04', '2028-04', '2029-04']) for (const stay of [0, 2]) near(X.cgt(T, ym, one({ hold: 2, stay })), full);
  near(X.cgt(T, '2027-04', one({ hold: 3, stay: 0 })), 1.1 * (94060000 + (4e8 * .94 - 2.5e6 - 3e8) * .4));
  near(X.cgt(T, '2027-04', one({ hold: 3, stay: 2 })), 1.1 * (37060000 + (4e8 * .8 - 2.5e6 - 1.5e8) * .38 + (4e8 * .8 - 2.5e6 - 3e8) * .02));
});
test('one home never lived in for 2 years follows the general table in 2028 and gets nothing in 2029', () => {
  const o = one({ stay: 0 });                                                                 /* 보유 10년: 20% → 10% → 0 */
  const tax = (rate) => X.cgt(T, '2027-04', one({ hold: 2, stay: 0, gain: 10e8 * (1 - rate) }));
  near(X.cgt(T, '2027-04', o), tax(.2)); near(X.cgt(T, '2028-04', o), tax(.1)); near(X.cgt(T, '2029-04', o), tax(0));
});
test('other homes: the better of holding 1% and living 2% in 2028, living only in 2029', () => {
  const free = (o) => S({ adj: false, ...o }), tax = (rate) => X.cgt(T, '2027-04', free({ hold: 2, gain: 3e8 * (1 - rate) }));
  near(X.cgt(T, '2028-04', free({ hold: 20 })), tax(.15)); near(X.cgt(T, '2028-04', free({ hold: 20, stay: 10 })), tax(.2));
  near(X.cgt(T, '2029-04', free({ hold: 20 })), tax(0)); near(X.cgt(T, '2029-04', free({ hold: 20, stay: 20 })), tax(.3));
});
test('the deduction stops at 20억 in 2028 and 10억 in 2029, by share', () => {
  /* 100억에 사서 200억: 과세 94억, 80%면 75.2억 */
  const o = one({ price: 200e8, gain: 100e8, hold: 10, stay: 10 }), tax = (x) => 1.1 * (384060000 + (x - 2.5e6 - 10e8) * .45);
  near(X.cgt(T, '2027-04', o), tax(94e8 * .2)); near(X.cgt(T, '2028-04', o), tax(74e8)); near(X.cgt(T, '2029-04', o), tax(84e8));
  near(X.cgt(T, '2029-04', { ...o, share: .5 }), tax(42e8));
});
test('the surcharge grows in 2028 and 2029', () => {
  const base = 3e8 - 2.5e6, plain = 1.1 * (37060000 + (base - 1.5e8) * .38);
  near(X.cgt(T, '2028-04', S()), plain + base * .12); near(X.cgt(T, '2029-04', S()), plain + base * .22); near(X.cgt(T, '2029-04', S({ homes: 3 })), plain + base * .33);
});

/* ---- 근로소득 ---- */
test('카드 공제: 5,000만 855,000 → 555,000 · 9,000만 2,980,000 → 2,500,000', () => {
  near(X.cardDeduct(T, '2026-06', 50e6, 15e6, 1.2e6), 855000); near(X.cardDeduct(T, '2027-06', 50e6, 15e6, 1.2e6), 555000);
  near(X.cardDeduct(T, '2026-06', 90e6, 40e6, 1.2e6), 2980000); near(X.cardDeduct(T, '2027-06', 90e6, 40e6, 1.2e6), 2500000);
});
test('card spending below a quarter of pay gives nothing; the quarter comes off credit card spending first', () => {
  assert.equal(X.cardDeduct(T, '2026-06', 50e6, 11e6, 1.2e6), 0); assert.equal(X.cardDeduct(T, '2027-06', 50e6, 0, 0), 0);
  near(X.cardDeduct(T, '2026-06', 50e6, 12e6, 1.2e6), 7e5 * .4); near(X.cardDeduct(T, '2027-06', 50e6, 12e6, 1.2e6), 7e5 * .15);
});
test('the card limit is 300만 up to 7,000만 of pay and 250만 above; 대중교통 adds up to its own limit until 2026', () => {
  near(X.cardDeduct(T, '2027-06', 70e6, 90e6, 0), 3e6); near(X.cardDeduct(T, '2027-06', 70e6 + 1, 90e6, 0), 2.5e6);
  near(X.cardDeduct(T, '2026-06', 70e6, 90e6, 20e6), 6e6); near(X.cardDeduct(T, '2026-06', 71e6, 90e6, 20e6), 4.5e6);
});
test('간이 결정세액: 2,400만 303,961 · 5,000만 2,769,945 · 6,000만 4,045,434 · 0원은 0', () => {
  near(X.wageTax(T, '2027-01', 24e6, 0), 303961); near(X.wageTax(T, '2027-01', 50e6, 0), 2769945);
  near(X.wageTax(T, '2027-01', 60e6, 0), 4045434); assert.equal(X.wageTax(T, '2027-01', 0, 0), 0);
});
test('the pension part of the wage tax stops at the pay ceiling', () => {
  /* 1억 2,000만: 근로소득공제 15,150,000, 본인 1,500,000, 연금 659만×5%×12, 건강 3.595%, 장기요양 .4724%, 고용 .9% → 과세 93,435,120. 세액공제 500,000 */
  near(X.wageTax(T, '2027-01', 120e6, 0), 15360000 + 5435120 * .35 - 500000);
});
test('a deduction lowers the wage tax at the top rate and never below zero', () => {
  near(X.wageTax(T, '2027-01', 50e6, 0) - X.wageTax(T, '2027-01', 50e6, 1e6), 150000);
  assert.equal(X.wageTax(T, '2027-01', 24e6, 1e9), 0);
});

/* ---- 자동차 ---- */
test('차 세금', () => {
  near(X.carTax(T, '2027-04', 'hy', 30e6) - X.carTax(T, '2026-01', 'hy', 30e6), 1644500);
  near(X.carTax(T, '2027-04', 'gas', 30e6) - X.carTax(T, '2026-01', 'gas', 30e6), 643500);
  near(X.carTax(T, '2027-04', 'ev', 50e6), 715000); near(X.carTax(T, '2027-04', 'ev', 40e6), 0); assert.equal(X.carTax(T, '2027-04', 'mini', 10e6), 0);
  near(X.carBase(T, '2027-04', 'gas', 40e6), 27652955);
});
test('the 3.5% rate saved at most 100만; the hydrogen relief', () => {
  near(X.carTax(T, '2027-04', 'gas', 100e6) - X.carTax(T, '2026-06', 'gas', 100e6), 1430000);
  near(X.carTax(T, '2027-04', 'h2', 80e6), (4e6 - 3e6) * 1.43); near(X.carTax(T, '2026-07', 'h2', 80e6), 0);
});
test('the taxed price and its tax add up to the price paid', () => {
  for (const kind of ['gas', 'hy', 'ev', 'h2', 'mini']) for (const ym of ['2026-01', '2027-04']) {
    const base = X.carBase(T, ym, kind, 60e6); near(base / .8 * 1.1 + X.carTax(T, ym, kind, base), 60e6);
  }
});

/* ---- all ---- */
test('a pending value is never read, even after its date', () => { assert.equal(X.at(T.series.ltcRate, '2027-05'), 0.009448); });
test('a pending entry placed first is not read for the ordinary deduction or the full car rate', () => {
  const t = clone(T);
  t.series.basicLong.unshift({ from: '2024-01', v: 9e6, status: 'pending' }); t.series.carRate.unshift({ from: '2024-01', v: { rate: .2 }, status: 'pending' });
  assert.equal(X.cgt(t, '2027-04', S()), X.cgt(T, '2027-04', S()));
  assert.equal(X.carTax(t, '2026-01', 'gas', 30e6), X.carTax(T, '2026-01', 'gas', 30e6));
});
test('at: the last value in force that month, null before the first', () => {
  assert.equal(X.at(T.series.npsRate, '2026-12'), .095); assert.equal(X.at(T.series.npsRate, '2027-01'), .1); assert.equal(X.at(T.series.npsRate, '2024-12'), null);
});
test('bracket: nothing at or below zero, continuous at the steps', () => {
  assert.equal(X.bracket(0, T.tables.incomeTax), 0); assert.equal(X.bracket(-5, T.tables.incomeTax), 0);
  near(X.bracket(14e6, T.tables.incomeTax), 840000); near(X.bracket(20e8, T.tables.incomeTax), 20e8 * .45 - 65940000);
});
test('frozen input: nothing is changed, the same answer twice', () => {
  const F = deepFreeze(clone(T)), h = deepFreeze(H({ parts: [12e8, 8e8], live: 12e8, creditShare: .4, age: 70 })), s = deepFreeze(S());
  const run = () => [X.jbtChange(F, 2027, h), X.jbtChange(F, 2027, deepFreeze(H({ joint: true }))), X.jbtChange(F, 2027, deepFreeze(H({ homes: 2, mine: 2, parts: [12e8, 8e8] }))),
    X.cgt(F, '2027-04', s), X.wageTax(F, '2027-01', 50e6, 0), X.cardDeduct(F, '2026-06', 50e6, 15e6, 1e6), X.carBase(F, '2027-04', 'hy', 40e6)];
  assert.deepEqual(run(), run()); assert.deepEqual(F, T);
});
