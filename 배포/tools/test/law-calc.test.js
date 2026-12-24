/* the 12-month comparison (api/law-calc.js): what a person pays more or less because of the rules alone */
require('./law-pin.js').install();   /* the table the expected numbers were written for */
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../api/law-data.js');
const C = require('../../api/law-calc.js');
const X = require('../../api/law-tax.js');

const clone = (x) => JSON.parse(JSON.stringify(x));
const deepFreeze = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(deepFreeze); Object.freeze(x); } return x; };
const item = (r, id) => r.items.find((i) => i.id === id);
const won = (r, id) => (item(r, id) || { won: 0 }).won;
const W = (o) => Object.assign({ age: 58, occ: 0, monthly: 3630000, sido: '부산광역시', a: {} }, o);
const run = (a, asOf, o) => C.compute(T, W({ a, ...o }), asOf || '2027-01');

/* ---- 사회보험 ---- */
test('직장인 363만 원: 국민연금 +108,900, 자영업 200만 원 +120,000', () => {
  assert.equal(won(C.compute(T, W(), '2027-01'), 'nps'), 108900);
  assert.equal(won(C.compute(T, W({ occ: 8, monthly: 2e6 }), '2027-01'), 'nps'), 120000);
});
test('상한: 637만 +191,100 · 700만은 659만에서 멈춰 +260,400', () => {
  assert.equal(won(C.compute(T, W({ monthly: 6.37e6 }), '2027-01'), 'nps'), 191100);
  assert.equal(won(C.compute(T, W({ monthly: 7e6 }), '2027-01'), 'nps'), 260400);
});
test('60세·일하지 않는 사람은 0, 공무원은 가입 종류를 물어본다', () => {
  assert.equal(won(C.compute(T, W({ age: 60 }), '2027-01'), 'nps'), 0);
  assert.deepEqual(C.compute(T, W({ occ: 14, monthly: 9e5 }), '2027-01').items, []);
  assert.ok(C.compute(T, W({ occ: 9 }), '2027-01').missing.includes('nps'));
  assert.ok(!C.compute(T, W({ occ: 9, a: { pensionKind: 2 } }), '2027-01').missing.includes('nps'));
});
test('국민연금은 만 18~59세: 17·18·59·60세', () => {
  assert.deepEqual([17, 18, 59, 60].map((age) => won(run({}, '2027-01', { age }), 'nps')), [0, 108900, 108900, 0]);
  assert.ok(!run({}, '2027-01', { age: 60, occ: 9 }).missing.includes('nps'));                /* the answer would change nothing */
});
test('가입 종류를 답하면 그 답을 따른다: 지역은 전부, 안 내면 0', () => {
  assert.deepEqual([0, 1, 2, 3].map((pensionKind) => won(run({ pensionKind }), 'nps')), [108900, 217800, 0, 0]);
  assert.equal(won(run({ pensionKind: 0 }, '2027-01', { occ: 8 }), 'nps'), 108900);
  assert.equal(won(run({ pensionKind: 1 }, '2027-01', { occ: 14 }), 'nps'), 217800);
});
test('소득이 적으면 하한 41만 원으로 내고, 0원이면 내지 않는다', () => {
  /* 상반기 41만×5% − 40만×4.75% = 1,500 · 하반기 41만×.25% = 1,025 */
  assert.equal(won(run({}, '2027-01', { monthly: 1e5 }), 'nps'), 6 * 1500 + 6 * 1025);
  assert.deepEqual(run({}, '2026-12', { monthly: 0 }).items, []);
});
test('장기요양은 확정으로 바꾸면 +11,892, 그 전에는 없다', () => {
  assert.equal(won(C.compute(T, W(), '2027-01'), 'ltc'), 0);
  const f = clone(T); f.series.ltcRate.forEach(x => { x.status = 'final'; });
  assert.equal(won(C.compute(f, W(), '2027-01'), 'ltc'), 11892);
});
test('2026년 건강보험료 인상은 2026-12에 한 달 치 1,815원, 2027-01에는 0', () => {
  assert.equal(won(C.compute(T, W(), '2026-12'), 'nhi'), 1815); assert.equal(won(C.compute(T, W(), '2027-01'), 'nhi'), 0);
});
test('지역가입자는 건강보험료를 혼자 낸다: 2026-12에 3,630원, 상한에서는 87,570원', () => {
  assert.equal(won(run({}, '2026-12', { occ: 8 }), 'nhi'), 3630); assert.equal(won(run({}, '2026-12', { occ: 10 }), 'nhi'), 3630);
  assert.equal(won(run({}, '2026-12', { occ: 8, monthly: 1e8 }), 'nhi'), 4591740 - 4504170);
  assert.equal(won(run({}, '2026-12', { occ: 9 }), 'nhi'), 1815);                              /* 공무원·공공은 직장 */
});

/* ---- 집 ---- */
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 0, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };
const m = (a, asOf, o) => run({ ...SALE, ...a }, asOf, o);
test('4월과 6월 매도가 같은 값이고 실제 세금도 나온다', () => {
  for (const ym of [202704, 202706]) { const x = item(m({ sellYm: ym }), 'cgt'); assert.equal(x.won, 45905000); assert.equal(x.total, 123246000); }
});
test('기준월 2027-04까지는 유예와 견주고 2027-05부터 0', () => {
  assert.equal(won(m({ sellYm: 202707 }, '2027-04'), 'cgt'), 45905000);
  assert.equal(won(m({ sellYm: 202707 }, '2027-05'), 'cgt'), 0);
});
test('5월까지 팔 집은 종부세에서 빠지고, 6월 매도면 들어간다', () => {
  assert.equal(won(m(), 'jbt'), 0);                                                            /* 남는 집 12억 한 채 */
  assert.equal(won(m({ sellYm: 202705 }), 'jbt'), 0);
  assert.equal(won(m({ sellYm: 202706 }), 'jbt'), 3504777);
  assert.equal(won(m({ sellYm: 0 }), 'jbt'), 3504777);
});
test('5월까지 팔고 한 채가 남으면 1주택 규칙, 사는 집을 팔면 남는 집은 비거주', () => {
  const two = { gongMine: 350000, holdYears: 15, liveYears: 15, sellKind: 1 };                 /* the years are the sold home's: no credit for the one that stays */
  assert.equal(won(m({ ...two, gongLive: 200000, sellGong: 150000 }), 'jbt'), -374400);
  assert.equal(won(m({ ...two, gongLive: 150000, sellGong: 150000 }), 'jbt'), 499200);
  const h = { homes: 1, mine: 1, joint: false, parts: [20e8], live: 20e8, age: 70, hold: 0, stay: 0 };
  assert.equal(won(m({ ...two, gongLive: 200000, sellGong: 150000 }, '2027-01', { age: 70 }), 'jbt'), Math.round(X.jbtChange(T, 2027, h).won));
});
test('세 채 가운데 하나를 5월까지 팔면 두 채로 세고, 나머지는 똑같이 나눈다', () => {
  const three = { homesHouse: 3, homesMine: 3, gongMine: 300000, gongLive: 120000, sellGong: 80000 };
  const h = (o) => ({ joint: false, live: 12e8, age: 58, hold: 0, stay: 0, ...o });
  assert.equal(won(m(three), 'jbt'), Math.round(X.jbtChange(T, 2027, h({ homes: 2, mine: 2, parts: [12e8, 10e8] })).won));
  assert.equal(won(m({ ...three, sellYm: 0 }), 'jbt'), Math.round(X.jbtChange(T, 2027, h({ homes: 3, mine: 3, parts: [12e8, 9e8, 9e8] })).won));
  assert.equal(won(m({ ...three, sellYm: 202706 }), 'jbt'), Math.round(X.jbtChange(T, 2027, h({ homes: 3, mine: 3, parts: [12e8, 8e8, 10e8] })).won));
});
test('한 채를 5월까지 팔면 종부세는 0이고 더 묻지 않는다', () => {
  const r = run({ homesHouse: 1, homesMine: 1, sellYm: 202705 }); assert.equal(won(r, 'jbt'), 0); assert.ok(!r.missing.includes('jbt'));
});
const ONE = { homesHouse: 1, homesMine: 1, joint: 0, gongMine: 200000, gongLive: 200000, holdYears: 3, liveYears: 3 };
test('한 채 20억: 거주 −374,400 · 비거주 +499,200 · 부부 내 몫 10억 +38,400 · +844,800', () => {
  assert.equal(won(run(ONE), 'jbt'), -374400); assert.equal(won(run({ ...ONE, gongLive: 0 }), 'jbt'), 499200);
  assert.equal(won(run({ ...ONE, joint: 1, gongMine: 100000, gongLive: 100000 }), 'jbt'), 38400);
  assert.equal(won(run({ ...ONE, joint: 1, gongMine: 100000, gongLive: 0 }), 'jbt'), 844800);
});
test('종부세는 창 안의 6월에 한 번: 2027-06까지는 2027년, 2027-07부터는 2028년', () => {
  const big = { ...ONE, gongMine: 400000, gongLive: 400000 };
  assert.equal(won(run(big, '2027-06'), 'jbt'), 5529600); assert.equal(won(run(big, '2027-07'), 'jbt'), 3720000);
  assert.equal(item(run(big, '2027-06'), 'jbt').day, '2027-01-01'); assert.equal(item(run(big, '2027-07'), 'jbt').day, '2028-01-01');
  assert.equal(won(run(big, '2026-06'), 'jbt'), 0);                                            /* 2025년 값은 표에 없다 */
  /* 2027-07에 고른 2028년 5월 매도는 2028년 6월 1일 전이다 */
  assert.equal(won(run({ ...big, sellYm: 202805 }, '2027-07'), 'jbt'), 0); assert.equal(won(run({ ...big, sellYm: 202806 }, '2027-07'), 'jbt'), 3720000);
});
test('이사로 두 채면 종부세도 1주택 규칙: 판 집 몫만큼 세액공제', () => {
  const x = C.compute(T, W({ a: { ...SALE, sellKind: 1, sellYm: 202706 } }), '2027-01');
  assert.equal(won(x, 'jbt'), -157646);
});
test('이사로 두 채면 1주택으로 센다', () => {
  const x = C.compute(T, W({ a: { ...SALE, sellKind: 1, sellPrice: 200000, sellGain: 100000, liveYears: 5 } }), '2027-01');
  assert.equal(won(x, 'cgt'), 0);                                             /* 2027년 1주택 거주 5년은 변화 없음 */
});
test('두 채인데 어느 쪽인지 모르면 종부세도 짐작하지 않는다', () => {
  for (const sellKind of [3, undefined]) assert.ok(m({ sellKind, sellYm: 202706 }).missing.includes('jbt'));
  assert.ok(!m({ sellKind: 3 }).missing.includes('jbt'));                                      /* sold by May: one home stays either way */
  for (const k of ['sellGong', 'holdYears', 'liveYears']) assert.ok(m({ sellKind: 1, sellYm: 202706, [k]: undefined }).missing.includes('jbt'), k);
});
test('부부의 1주택 매도는 2,500만 원 공제를 나누지 않고, 지분을 비우면 50%', () => {
  /* 20억, 차익 10억, 10년 거주, 절반: 과세 4,000만. 2027년 부부 −2,500만 → 1,089,000 · 남 −1,250만 → 3,151,500 · 2026년 −250만 → 4,801,500 */
  const o = { ...ONE, liveYears: 10, holdYears: 10, sellYm: 202707, sellPrice: 200000, sellGain: 100000 };
  const pick = (a) => { const x = item(run({ ...o, ...a }), 'cgt'); return [x.won, x.total]; };
  assert.deepEqual(pick({ joint: 1, sellShare: 50 }), [-3712500, 1089000]); assert.deepEqual(pick({ joint: 1 }), [-3712500, 1089000]);
  assert.deepEqual(pick({ joint: 0, sellShare: 50 }), [-1650000, 3151500]);
  assert.deepEqual(pick({ joint: 0 }), [-5940000, 8184000]);                                   /* 비우면 100% */
});
test('중과 제외·비조정지역은 양도세 변화 0, 보유 2년 미만도 0이고 묻지 않는다', () => {
  for (const a of [{ sellKind: 2 }, { sellAdj: 1 }, { holdYears: 1 }]) { const r = m(a); assert.equal(won(r, 'cgt'), 0); assert.ok(!r.missing.includes('cgt')); }
});

/* ---- 모름, 어긋난 답, 지난 달 (Review Focus 2, 3) ---- */
test('모름, 어긋난 답, 지난 달', () => {
  assert.ok(m({ sellAdj: 2 }).missing.includes('cgt')); assert.ok(m({ sellKind: 3 }).missing.includes('cgt'));
  assert.ok(m({ homesMine: 3 }).missing.includes('jbt')); assert.ok(m({ gongLive: 250000 }).missing.includes('jbt'));
  assert.ok(m({ sellShare: 120 }).missing.includes('cgt')); assert.ok(m({ sellGain: 130000 }).missing.includes('cgt')); assert.ok(m({ sellPrice: '많이' }).missing.includes('cgt'));
  const old = m({ sellYm: 202612 }); assert.deepEqual(old.past, ['sell']); assert.equal(won(old, 'cgt'), 0);
});
test('어긋난 답으로는 어떤 금액도 내지 않는다', () => {
  const none = (r, id) => { assert.ok(r.missing.includes(id), id); assert.equal(item(r, id), undefined); };
  none(m({ homesMine: 3 }), 'jbt'); none(m({ homesMine: 3 }), 'cgt');
  none(m({ sellYm: 0, gongLive: 250000 }), 'jbt');
  none(m({ sellGong: 250000 }), 'jbt');                                                        /* 팔 집 몫 > 내 몫 합계 */
  none(m({ gongLive: 150000 }), 'jbt');                                                        /* 두 집의 몫을 더하면 합계보다 크다 */
  none(m({ gongLive: 100000 }), 'jbt');                                                        /* 두 채뿐인데 더해도 합계가 안 된다 */
  none(run({ ...ONE, gongLive: 120000 }), 'jbt');                                              /* 한 채인데 사는 집 몫이 합계와 다르다 */
  none(run({ ...ONE, liveYears: 4 }), 'jbt'); none(m({ liveYears: 11 }), 'cgt');               /* 산 기간 > 보유 기간 */
  for (const sellShare of [120, 0, -1, '50', NaN]) none(m({ sellShare }), 'cgt');
  none(m({ sellGain: 130000 }), 'cgt'); none(m({ sellGain: -1 }), 'cgt');
  none(m({ homesHouse: 3, sellKind: 1 }), 'cgt');                                              /* 세 채는 이사로 잠시 두 채일 수 없다 */
  for (const sellYm of [202713, 202700, 202802, 2027, '202704', 1]) none(m({ sellYm }), 'cgt');  /* 12개월 밖이거나 달이 아니다 */
  none(run({ carKind: 2, carPrice: 4000, carYm: 202801 }), 'car');
});
test('지난 매도 달은 계획 없음: 종부세는 두 채로, 다시 고르면 계산한다', () => {
  const r = m({ sellYm: 202703 }, '2027-04');
  assert.deepEqual(r.past, ['sell']); assert.ok(!r.missing.includes('cgt')); assert.equal(won(r, 'jbt'), 3504777);
  assert.deepEqual(m({ sellYm: 202704 }, '2027-04').past, []); assert.equal(won(m({ sellYm: 202704 }, '2027-04'), 'cgt'), 45905000);
  assert.equal(won(m({ sellYm: 202803 }, '2027-04'), 'cgt') > 0, true);                        /* the last month of the window */
});
test('지난 구입 달도 다시 묻는다. 팔 집과 차가 모두 지났으면 둘 다', () => {
  const r = m({ sellYm: 202703, carKind: 3, carYm: 202702, carPrice: 6000 }, '2027-04');
  assert.deepEqual(r.past, ['sell', 'car']); assert.equal(won(r, 'car'), 0); assert.ok(!r.missing.includes('car'));
});
test('숨은 칸에 남은 답은 계산에도 다시 묻기에도 쓰지 않는다', () => {
  const r = m({ homesHouse: 0, sellYm: 202612, carKind: 0, carYm: 202612, carPrice: 'x' });
  assert.deepEqual(r.past, []); assert.ok(!r.missing.includes('jbt') && !r.missing.includes('cgt') && !r.missing.includes('car')); assert.equal(won(r, 'jbt'), 0);
  assert.equal(won(m({ homesMine: 0, sellYm: 202612 }), 'jbt'), 0); assert.deepEqual(m({ homesMine: 0, sellYm: 202612 }).past, []);
  assert.equal(won(m({ sellYm: 0, sellKind: 1, sellGong: 5 }), 'jbt'), 3504777);               /* 팔 계획이 없으면 이사도, 팔 집 몫도 없다 */
  assert.equal(won(run({ ...ONE, sellYm: 0, sellKind: 1, sellGong: 5 }), 'jbt'), -374400);
});

/* ---- 빠지거나 어긋난 집 답은 짐작하지 않고 다시 묻는다 ---- */
const asks = (r, id) => { assert.ok(r.missing.includes(id), id + ' is asked'); assert.equal(item(r, id), undefined); };
test('팔 집의 몫이 어긋나면 6월 뒤에 팔아도 종부세를 묻는다', () => {
  const three = { homesHouse: 3, homesMine: 3, gongMine: 300000, gongLive: 120000 };
  for (const sellYm of [202704, 202706, 202712]) {
    for (const sellGong of [250000, 70000, 0, -1, '80000']) asks(m({ sellYm, sellGong }), 'jbt');
    for (const sellGong of [250000, 190000, 0]) asks(m({ ...three, sellYm, sellGong }), 'jbt');
  }
  assert.equal(won(m({ sellYm: 202706, sellGong: undefined }), 'jbt'), 3504777);               /* blank is not at odds: the other home is the one to sell */
});
test('이사 1주택 규칙은 두 집이 모두 내 이름일 때만 (종합부동산세법 시행령 제2조의3①)', () => {
  const mine = (gong, a) => m({ homesMine: 1, sellKind: 1, sellYm: 202706, gongMine: gong, sellGong: gong, gongLive: 0, ...a });
  /* 20억, 살지 않음: 2026년 (20−9)×.6 = 6.6억 → 4,200,000 − 1,584,000 = 2,616,000. 재산세 4,170,000
     2027년 상한 (2,616,000 + 4,170,000) × 1.5 − 4,170,000 = 6,009,000. 차이 × 1.2 */
  assert.equal(won(mine(200000), 'jbt'), Math.round((6009000 - 2616000) * 1.2)); assert.equal(won(mine(200000), 'jbt'), 4071600);
  /* 11억: 1.2억 → 600,000 − 288,000 = 312,000. 재산세 2,010,000, 상한 1,473,000 */
  assert.equal(won(mine(110000), 'jbt'), Math.round((1473000 - 312000) * 1.2)); assert.equal(won(mine(110000), 'jbt'), 1393200);
  for (const sellKind of [0, 3, undefined]) assert.equal(won(mine(200000, { sellKind }), 'jbt'), 4071600);     /* the kind changes nothing here */
  assert.equal(won(mine(200000, { sellPrice: 200000, sellGain: 100000, liveYears: 5 }), 'cgt'), 0);            /* 양도세 still counts one home */
});
test('한 채를 팔 때 공동명의를 모르면 양도세를 묻는다', () => {
  const o = { ...ONE, holdYears: 10, liveYears: 10, sellYm: 202707, sellPrice: 200000, sellGain: 100000 };
  for (const joint of [undefined, 2, '1']) for (const sellShare of [undefined, 50]) asks(run({ ...o, joint, sellShare }), 'cgt');
  assert.equal(won(m({ joint: undefined }), 'cgt'), 45905000);                                 /* two homes: not asked for this tax */
});
test('몫이 같은 두 집 가운데 하나를 5월까지 팔면 어느 집이 남는지 알 수 없다', () => {
  const same = { gongMine: 400000, gongLive: 200000, sellGong: 200000 };
  asks(m(same), 'jbt'); assert.ok(item(m({ ...same, sellYm: 202706 }), 'jbt'));
  asks(m({ homesHouse: 3, homesMine: 3, gongMine: 210000, gongLive: 70000, sellGong: 70000 }), 'jbt');         /* the other two count as 7억 each */
  assert.equal(won(m({ gongMine: 350000, gongLive: 150000, sellGong: 150000 }), 'jbt'), 499200);               /* the shares differ: the lived-in home goes */
});
test('5월까지 팔고 남는 한 채의 공동명의: 부부면 부부 규칙, 모르면 묻는다', () => {
  const left = (a) => m({ gongMine: 180000, gongLive: 100000, sellGong: 80000, ...a });        /* 남는 집의 내 몫 10억 */
  assert.equal(won(left({ joint: 1 }), 'jbt'), 38400); assert.equal(won(left({ joint: 1, gongMine: 180000, gongLive: 80000 }), 'jbt'), 844800);
  assert.equal(won(left({ joint: 0 }), 'jbt'), 0); asks(left({ joint: undefined }), 'jbt'); asks(left({ joint: undefined, sellKind: 1 }), 'jbt');
  assert.equal(won(left({ joint: undefined, sellYm: 202706 }), 'jbt'), won(left({ sellYm: 202706 }), 'jbt'));  /* not asked when both homes are still there */
  const other = { homesMine: 1, gongMine: 80000, gongLive: 0, sellGong: 80000 };               /* the home that stays is not mine */
  for (const joint of [0, 1, undefined]) { const r = m({ ...other, joint }); assert.equal(won(r, 'jbt'), 0); assert.ok(!r.missing.includes('jbt')); }   /* not asked, so not read */
});
test('팔 계획이 없거나 지난 달이면 집 답이 없어도 양도세를 묻지 않는다', () => {
  for (const sellYm of [0, 202612]) for (const homesMine of [1, 3]) assert.ok(!run({ homesHouse: 1, homesMine, sellYm }).missing.includes('cgt'));
  assert.ok(run({ homesHouse: 1, homesMine: 1 }).missing.includes('cgt'));
});
test('앞 질문이 비면 뒤에 남은 답은 읽지 않는다: 집 수 → 내 집 수 → 팔 달', () => {
  const o = { monthly: 5e6 }, none = run({ rentMonth: 150 }, '2027-01', o);
  assert.equal(won(none, 'rent'), -660000);
  for (const homesMine of [0, 1, 2, 3]) for (const sellYm of [undefined, 0, 202612, 202704]) assert.deepEqual(run({ ...SALE, homesHouse: undefined, homesMine, sellYm, rentMonth: 150 }, '2027-01', o), none);
  for (const sellYm of [undefined, 0, 202612, 202704]) { const r = m({ homesMine: undefined, sellYm }); asks(r, 'cgt'); asks(r, 'jbt'); assert.deepEqual(r.past, []); }
});
test('내 집이 여러 채인데 적지 않은 집의 몫이 0으로 남으면 어긋난 답', () => {
  asks(m({ sellYm: 0, gongLive: 200000 }), 'jbt'); asks(m({ sellYm: 0, gongMine: 0, gongLive: 0 }), 'jbt');
  asks(m({ homesHouse: 3, homesMine: 3, sellYm: 202706 }), 'jbt');                             /* 12 + 8 = 20억, nothing for the third */
  assert.equal(won(run({ ...ONE, gongMine: 0, gongLive: 0 }), 'jbt'), 0); assert.ok(!run({ ...ONE, gongMine: 0, gongLive: 0 }).missing.includes('jbt'));
});

/* ---- 차 ---- */
test('하이브리드 4,000만 원: 4월과 7월 구입이 같은 값', () => {
  for (const ym of [202704, 202707]) assert.equal(won(C.compute(T, W({ a: { carKind: 2, carYm: ym, carPrice: 4000 } }), '2027-01'), 'car'), 1594156);
});
test('차의 실제 세금도 나온다. 경차와 계획 없음은 묻지 않는다', () => {
  const x = item(run({ carKind: 1, carYm: 202704, carPrice: 4000 }), 'car');
  assert.equal(x.total, Math.round(27652955 * .05 * 1.43)); assert.ok(x.won > 0 && x.won < x.total);
  for (const a of [{ carKind: 5 }, { carKind: 0 }, { carKind: 2, carYm: 0 }]) { const r = run(a); assert.equal(won(r, 'car'), 0); assert.ok(!r.missing.includes('car')); }
  for (const a of [{ carKind: 2 }, { carKind: 2, carYm: 202704 }, { carKind: 2, carPrice: 4000 }]) assert.ok(run(a).missing.includes('car'));
});

/* ---- 연말정산 ---- */
test('카드 +49,500, 월세 6,000만·150만 −660,000, 2,400만·110만은 0', () => {
  assert.equal(won(C.compute(T, W({ monthly: 5e7 / 12, a: { cardYear: 1500, transitYear: 120 } }), '2027-01'), 'card'), 49500);
  assert.equal(won(C.compute(T, W({ monthly: 5e6, a: { rentMonth: 150 } }), '2027-01'), 'rent'), -660000);
  assert.equal(won(C.compute(T, W({ monthly: 2e6, a: { rentMonth: 110 } }), '2027-01'), 'rent'), 0);
});
test('월세 공제율은 연봉 5,500만까지 17%, 8,000만까지 15%, 그 위는 없다', () => {
  const rent = (year) => run({ rentMonth: 150 }, '2027-01', { monthly: year / 12 });
  assert.equal(won(rent(55e6), 'rent'), -Math.round(4e6 * .17 * 1.1)); assert.equal(won(rent(55e6 + 12), 'rent'), -660000);
  assert.equal(won(rent(80e6), 'rent'), -660000);
  assert.equal(won(rent(80e6 + 12), 'rent'), 0); assert.ok(!run({}, '2027-01', { monthly: 80e6 / 12 + 1 }).missing.includes('rent'));
});
test('월세 공제가 남은 세금을 다 덮으면 카드도 월세도 달라지지 않는다', () => {
  /* 2,400만, 카드 1,500만 + 대중교통 120만: 카드만 있으면 공제 183만 → 153만, 6% 구간에서 근로소득세액공제 55%를 빼고 8,100 × 1.1 */
  assert.equal(won(run({ cardYear: 1500, transitYear: 120 }, '2027-01', { monthly: 2e6 }), 'card'), 8910);
  const r = run({ cardYear: 1500, transitYear: 120, rentMonth: 110 }, '2027-01', { monthly: 2e6 });
  assert.equal(item(r, 'card'), undefined); assert.equal(item(r, 'rent'), undefined); assert.equal(r.sum, won(r, 'nps'));
});
test('카드와 월세는 규칙별로 나눈다: 월세가 한도보다 적으면 월세 항목은 없다', () => {
  const both = { cardYear: 1000, transitYear: 80, rentMonth: 40 };
  const low = run(both, '2027-01', { monthly: 2e6 }); assert.equal(item(low, 'rent'), undefined); assert.equal(item(low, 'card'), undefined);
  const mid = run({ ...both, cardYear: 1500, transitYear: 120 }, '2027-01', { monthly: 5e7 / 12 });         /* the rent credit leaves tax to pay */
  assert.equal(won(mid, 'card'), 49500); assert.equal(item(mid, 'rent'), undefined);
  /* 3,000만, 월세 150만: 새 월세 한도가 남은 세금까지 닿는다. 카드 몫은 예전 월세 한도로, 월세 몫은 새 카드 규칙으로 */
  const wage = 30e6, now = '2027-01', at = (card) => X.wageTax(T, now, wage, X.cardDeduct(T, card, wage, 1500e4, 120e4));
  const pay = (card, cap) => at(card) - Math.min(cap * .17, at(card)), p = run({ cardYear: 1500, transitYear: 120, rentMonth: 150 }, now, { monthly: wage / 12 });
  assert.equal(won(p, 'card'), Math.round((pay('2027-01', 10e6) - pay('2026-01', 10e6)) * 1.1)); assert.equal(won(p, 'rent'), Math.round((pay('2027-01', 14e6) - pay('2027-01', 10e6)) * 1.1));
});
test('카드·월세는 직장인만, 집이 있으면 월세는 없다', () => {
  const a = { cardYear: 1500, transitYear: 120, rentMonth: 150 };
  for (const occ of [8, 10, 11, 12, 13, 14]) { const r = run(a, '2027-01', { occ, monthly: 5e6 }), e = run({}, '2027-01', { occ }); assert.equal(won(r, 'card') + won(r, 'rent'), 0); assert.ok(!e.missing.includes('card') && !e.missing.includes('rent')); }
  assert.ok(won(run(a, '2027-01', { occ: 9, monthly: 5e6 }), 'rent') < 0);
  const h = run({ ...ONE, rentMonth: 150 }, '2027-01', { monthly: 5e6 }); assert.equal(won(h, 'rent'), 0); assert.ok(!run(ONE).missing.includes('rent'));
  assert.ok(run({ cardYear: 1500 }).missing.includes('card')); assert.ok(run({ transitYear: 0 }).missing.includes('card'));
});
test('쓴 달에 센다: 2027-07에는 상반기가 이미 새 제도라 반만', () => {
  assert.equal(won(run({ rentMonth: 150 }, '2027-07', { monthly: 5e6 }), 'rent'), -330000);
  assert.equal(won(run({ cardYear: 1500, transitYear: 120, rentMonth: 150 }, '2028-01', { monthly: 5e6 }), 'card'), 0);
});

/* ---- 통행료, 하수도 ---- */
test('통행료 100만: 2027-01 +100,000, 2027-07 +150,000 · 서울 하수도 +5,760', () => {
  assert.equal(won(C.compute(T, W({ a: { tollYear: 100 } }), '2027-01'), 'toll'), 100000);
  assert.equal(won(C.compute(T, W({ a: { tollYear: 100 } }), '2027-07'), 'toll'), 150000);
  assert.equal(won(C.compute(T, W({ sido: '서울특별시' }), '2027-01'), 'sewer'), 5760);
});
test('2028-01: 통행료 100만 +200,000 · 서울 하수도 (630 − 560) × 6 × 12 = 5,040', () => {
  assert.equal(won(run({ tollYear: 100 }, '2028-01'), 'toll'), 200000);
  assert.equal(won(run({}, '2028-01', { sido: '서울특별시' }), 'sewer'), 5040); assert.equal(won(run({}, '2028-01'), 'sewer'), 0);
});

/* ---- 결과의 모양 ---- */
test('아무 답도 없으면 빠진 항목의 이름만, 집·차·계획이 없으면 그것도 없다', () => {
  assert.deepEqual(C.compute(T, W(), '2027-01').missing, ['jbt', 'cgt', 'card', 'rent', 'car', 'toll']);
  assert.deepEqual(C.compute(T, W({ a: { homesHouse: 0, carKind: 0, tollYear: 0, rentMonth: 0, cardYear: 0, transitYear: 0 } }), '2027-01').missing, []);
});
test('이름과 시행일: 창 안에서 마지막으로 시작한 확정 변화', () => {
  const x = item(run({}), 'nps'); assert.deepEqual(x, { id: 'nps', won: 108900, day: '2027-01-01', change: '9.5 → 10%' });
  assert.equal(item(run({}, '2026-12'), 'nhi').change, '7.09 → 7.19%');
  assert.equal(item(run({}, '2026-12'), 'ltc').change, '0.9182 → 0.9448%');                    /* the pending 2027 step is not shown */
  const one = { ...ONE, holdYears: 10, liveYears: 5, sellPrice: 200000, sellGain: 100000 };
  assert.equal(item(run({ ...one, sellYm: 202801 }, '2027-05'), 'cgt').day, '2028-01-01');
});
test('집과 차는 그 사람의 세금을 바꾼 변화를 보여 준다', () => {
  for (const sellYm of [202704, 202712]) assert.equal(item(m({ sellYm }), 'cgt').day, '2026-05-10');      /* 두 채: 유예가 끝난 것 */
  const one = { ...ONE, holdYears: 10, liveYears: 10, sellYm: 202704, sellPrice: 200000, sellGain: 100000 };
  assert.equal(item(run(one), 'cgt').day, '2027-01-01');
  assert.equal(item(m({ sellYm: 202801 }, '2027-04'), 'cgt').day, '2028-01-01');                          /* both touch it: the later one */
  const car = (carKind, carYm, asOf) => item(run({ carKind, carYm, carPrice: 4000 }, asOf), 'car').day;
  assert.equal(car(1, 202704), '2026-07-01'); assert.equal(car(2, 202704), '2027-01-01');
  assert.equal(car(1, 202801, '2027-05'), '2026-07-01');                                                  /* the 2028 step is for electric cars */
});
/* ---- 바뀐 내용의 글은 그 사람에게 맞는 것 ---- */
const says = (r, id) => item(r, id).change;
test('양도세 글: 2주택과 3주택, 중과가 없으면 오래 가진 집 공제만', () => {
  assert.equal(says(m(), 'cgt'), '2주택 중과 유예 끝, 세율 +5%p · 오래 가진 집 공제 없음');
  assert.equal(says(m({ holdYears: 2 }), 'cgt'), '2주택 중과 유예 끝, 세율 +5%p');                    /* held under 3 years: there was no deduction to lose */
  assert.equal(says(m({ homesHouse: 3, homesMine: 3, gongMine: 300000 }), 'cgt'), '3주택 이상 중과 유예 끝, 세율 +10%p · 오래 가진 집 공제 없음');
  const y28 = (a) => says(m({ sellYm: 202801, ...a }, '2027-05'), 'cgt'), y29 = (a) => says(m({ sellYm: 202901, ...a }, '2028-05'), 'cgt');
  assert.equal(y28(), '2주택 중과 세율 +10%p'); assert.equal(y29(), '2주택 중과 세율 +20%p');
  assert.equal(y28({ homesHouse: 3 }), '3주택 이상 중과 세율 +15%p'); assert.equal(y29({ homesHouse: 3 }), '3주택 이상 중과 세율 +30%p');
  for (const a of [{ sellKind: 2 }, { sellAdj: 1 }]) { assert.equal(y28(a), '보유 기간으로 받는 오래 가진 집 공제 1년에 2 → 1%'); assert.equal(y29(a), '오래 가진 집 공제 없음(2년 이상 산 집만 받아요)'); }
  assert.equal(y28({ sellAdj: 1, holdYears: 20, liveYears: 10 }), '오래 가진 집 공제는 산 기간 위주로'); assert.equal(y29({ sellAdj: 1, holdYears: 20, liveYears: 5 }), '오래 가진 집 공제는 산 기간으로만');
});
test('양도세 글: 한 채', () => {
  const one = { ...ONE, holdYears: 10, liveYears: 5, sellYm: 202801, sellPrice: 200000, sellGain: 100000 };
  assert.equal(says(run(one, '2027-05'), 'cgt'), '오래 가진 집 공제는 산 기간 위주로');
  const rich = { ...one, liveYears: 10, sellPrice: 2000000, sellGain: 1900000 };
  assert.equal(says(run(rich, '2027-05'), 'cgt'), '오래 가진 집 공제는 집 한 채에 최대 20억 원');      /* 10 years lived in: the rate is 80% as before */
  assert.equal(says(run({ ...rich, sellYm: 202901 }, '2028-05'), 'cgt'), '오래 가진 집 공제는 집 한 채에 최대 10억 원');
  const long = { ...one, liveYears: 10, sellYm: 202704 };
  assert.equal(says(run(long), 'cgt'), '10년 이상 산 1주택(30억 원 이하) 기본공제 250만 → 2,500만 원'); assert.equal(says(run({ ...long, joint: 1 }), 'cgt'), says(run(long), 'cgt'));
  assert.equal(says(run({ ...long, sellShare: 50 }), 'cgt'), '10년 이상 산 1주택(30억 원 이하) 기본공제 250만 → 2,500만 원(지분만큼 나눠요)');
});
test('종부세 글: 사는 한 채, 안 사는 한 채, 부부, 여러 채', () => {
  const RATIO = '공시가격 반영 비율 60 → 70%';
  assert.equal(says(run(ONE), 'jbt'), '1주택 공제 12억 → 14억 원(사는 집) · ' + RATIO);
  assert.equal(says(run({ ...ONE, gongLive: 0 }), 'jbt'), RATIO);                                       /* 12억 before and after */
  assert.equal(says(run({ ...ONE, gongMine: 140000, gongLive: 0 }), 'jbt'), '1주택은 공시가격 14억 원까지 안 내요');
  assert.equal(says(run({ ...ONE, joint: 1, gongMine: 100000, gongLive: 0 }), 'jbt'), '부부가 각자 받는 공제 9억 → 6억 원(안 사는 집) · ' + RATIO);
  assert.equal(says(run({ ...ONE, joint: 1, gongMine: 100000, gongLive: 100000 }), 'jbt'), RATIO);
  const old = { ...ONE, joint: 1, gongMine: 140000, gongLive: 140000, holdYears: 15, liveYears: 15 };
  assert.match(says(run(old, '2027-01', { age: 70 }), 'jbt'), /^부부 1주택 방식 공제 12억 → 14억 원\(사는 집\)/);
  assert.equal(says(m({ sellYm: 0 }), 'jbt'), '두 채 이상인 세대의 공제 9억 → 4억 원 + 사는 집 비중만큼 최대 5억 원 · ' + RATIO);
  assert.equal(says(m({ homesMine: 1, sellYm: 0, gongMine: 120000 }), 'jbt'), RATIO);                    /* my only home, lived in: 4 + 5 = 9억 */
});
test('종부세 글: 세율과 세액공제는 그것이 바뀐 사람에게만', () => {
  assert.match(says(run({ ...ONE, gongMine: 400000, gongLive: 400000 }), 'jbt'), /세율 인상/);
  assert.match(says(run({ ...ONE, holdYears: 15, liveYears: 0, gongLive: 0 }), 'jbt'), /보유 기간 몫이 절반으로/);
  assert.equal(says(run({ ...ONE, gongMine: 400000, gongLive: 400000 }, '2027-07'), 'jbt'), '세율 한 번 더 인상');
  assert.equal(says(run({ ...ONE, holdYears: 15, liveYears: 0, gongLive: 0 }, '2027-07'), 'jbt'), '1주택 세액공제에서 보유 기간 몫이 없어져요');
});
test('종부세 글: 부부에게 유리한 방식이 바뀌면 그렇게 말하고, 예전 방식에 생긴 일을 함께', () => {
  const pair = (gong, live, years, stay, asOf, age) => says(run({ ...ONE, joint: 1, gongMine: gong, gongLive: live ? gong : 0, holdYears: years, liveYears: stay }, asOf, { age }), 'jbt');
  const way = (year, gong, live, hold, stay, age) => X.jbt(T, year, { homes: 1, mine: 1, joint: true, parts: [gong * 1e4], live: live ? gong * 1e4 : 0, age, hold, stay }).way;
  /* 안 사는 집, 내 몫 10억, 65세(공제 30%). 2026년 각자 192,000 < 663,600 · 2027년 각자 896,000 > 1,156,000 × .7 = 809,200 */
  assert.deepEqual([2026, 2027].map((y) => way(y, 100000, false, 3, 0, 65)), ['each', 'one']);
  assert.equal(pair(100000, false, 3, 0, '2027-01', 65), '부부가 각자 받는 공제 9억 → 6억 원(안 사는 집) · 각자 내는 방식의 세금이 더 올라 부부 1주택 방식으로 계산했어요');
  /* 사는 집, 내 몫 40억, 70세·15년: 1주택 방식의 세액공제에 한도가 생겨 각자 내기로 */
  assert.deepEqual([2026, 2027].map((y) => way(y, 400000, true, 15, 15, 70)), ['one', 'each']);
  assert.equal(pair(400000, true, 15, 15, '2027-01', 70), '1주택 세액공제 한도 800만 원 생김 · 부부 1주택 방식의 세금이 더 올라 각자 내는 쪽으로 계산했어요');
});
test('종부세 글: 원인이 겹쳐 하나만 되돌려서는 안 보여도 오른 까닭을 말한다', () => {
  const half = (gong, hold, stay, age, asOf, live) => item(run({ ...ONE, joint: 1, gongMine: gong, gongLive: live ? gong : 0, holdYears: hold, liveYears: stay }, asOf, { age }), 'jbt');
  const TURN = '부부 1주택 방식의 세금이 더 올라 각자 내는 쪽으로 계산했어요';
  const a = half(217500, 17, 17, 62, '2027-07'), b = half(205000, 12, 0, 62, '2027-07');
  assert.equal(a.won, 3522240); assert.match(a.change, /^(세율 한 번 더 인상|1주택 세액공제[^·]*) · /); assert.ok(a.change.endsWith(' · ' + TURN));
  /* 세액공제가 보유 기간만으로는 없어진다: 20% + 20% → 20% */
  assert.equal(b.won, 1720920); assert.match(b.change, /^(세율 한 번 더 인상|1주택 세액공제[^·]*) · /); assert.ok(b.change.endsWith(' · ' + TURN));
  let turns = 0;
  for (const asOf of ['2027-01', '2027-07']) for (const age of [50, 60, 62, 65, 70]) for (const [hold, stay] of [[3, 0], [5, 0], [5, 5], [10, 0], [10, 5], [12, 0], [12, 12], [15, 0], [15, 5], [15, 10], [17, 17]]) for (const live of [0, 1])
    for (let gong = 60000; gong <= 600000; gong += 2500) {
      const x = half(gong, hold, stay, age, asOf, live); if (!x || !/계산했어요/.test(x.change)) continue;
      turns++; const where = [asOf, age, hold, stay, live, gong, x.won, x.change].join(' '), rest = x.change.replace(/[^·]*계산했어요/, '');
      if (x.won > 0) assert.match(rest, /반영 비율|세율|세액공제|각자 받는 공제/, where); else assert.ok(rest, where);
    }
  assert.ok(turns > 1000, turns + ' couples changed the way');
});
test('차 글은 고른 차의 것만', () => {
  const car = (carKind, carYm, asOf) => says(run({ carKind, carYm, carPrice: 9000 }, asOf), 'car');
  assert.deepEqual([1, 2, 3, 4].map((k) => car(k, 202704)), ['3.5 → 5%', '하이브리드 감면(최대 70만 원) 끝', '전기차 감면 한도 300만 → 200만 원', '수소차 감면 한도 400만 → 300만 원']);
  assert.deepEqual([3, 4].map((k) => car(k, 202801, '2027-05')), ['전기차 감면 한도 100만 원으로 줄어듦', '수소차 감면 한도 150만 원으로 줄어듦']);
  assert.deepEqual([3, 4].map((k) => car(k, 202901, '2028-05')), ['전기차 감면 끝', '수소차 감면 끝']);
});
test('보험료 상한과 하한에 걸린 사람에게는 상한과 하한을', () => {
  assert.equal(says(run({}, '2026-01', { monthly: 7e6 }), 'nps'), '소득 상한 637만 → 659만 원'); assert.equal(says(run({}, '2026-01', { monthly: 3e5 }), 'nps'), '소득 하한 40만 → 41만 원');
  assert.equal(says(run({}, '2026-01', { monthly: 2e8 }), 'nhi'), '한 달 보험료 상한 450만 → 459만 원'); assert.equal(says(run({}, '2026-01'), 'nhi'), '7.09 → 7.19%');
  assert.equal(says(run({}, '2026-01', { monthly: 2e8 }), 'ltc'), '0.9182 → 0.9448% · 건강보험료 상한 450만 → 459만 원');
  assert.equal(says(run({ cardYear: 1500, transitYear: 120 }, '2027-01', { monthly: 5e6 }), 'card'), '대중교통비 공제율 40 → 15%');
});
/* a fixed random stream, so a failure can be repeated */
function draw(seed) {                                                                            /* mulberry32 */
  let s = seed;
  return (n) => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n); };
}
test('수많은 사람에게서 글이 그 사람의 답과 맞는다', () => {
  const R = draw(20261224), of = (...l) => l[R(l.length)], seen = {};
  const at = (s, ym) => X.at(T.series[s], ym), month = (n) => +n.replace('-', '');
  for (let n = 0; n < 12000; n++) {
    const asOf = C.addMonths('2026-01', R(48)), house = R(4), mine = house ? 1 + R(house) : 0, hold = R(22), stay = R(hold + 1), joint = R(2);
    const gong = 60000 + R(60) * 10000, live = R(2) ? Math.round(gong / Math.max(1, mine)) : 0, sellGong = Math.round(gong / Math.max(1, mine)) + (mine > 1 ? 5000 : 0);
    const ym = C.addMonths(asOf, R(12)), price = 50000 + R(60) * 10000, gain = R(price), monthly = of(3e5, 2e6, 3e6, 4.5e6, 6.5e6, 9e6, 2e8), plan = R(3);
    const a = { homesHouse: house, homesMine: mine, joint, gongMine: gong, gongLive: live, holdYears: hold, liveYears: stay, sellYm: plan ? month(ym) : 0, sellPrice: price, sellGain: gain, sellShare: of(undefined, 100, 50),
      sellGong: mine === 1 ? gong : sellGong, sellAdj: R(2), sellKind: R(3), carKind: R(5), carYm: month(ym), carPrice: 2000 + R(9000), tollYear: 50, cardYear: R(4000), transitYear: R(3) * 100, rentMonth: R(200) };
    const r = C.compute(T, W({ age: of(40, 58, 62, 70), occ: of(0, 8, 9), monthly, sido: of('서울특별시', '부산광역시'), a }), asOf);
    for (const i of r.items) {
      const t = i.change, where = asOf + ' ' + i.id + ' ' + t + ' ' + JSON.stringify(a), ok = (x) => assert.ok(x, where), from = i.day.slice(0, 7);
      ok(typeof t === 'string' && t && !/undefined|\[object/.test(t)); seen[i.id + ' ' + i.day.slice(0, 7) + ' ' + t] = 1;
      if (i.id === 'cgt') {
        const moving = house === 2 && a.sellKind === 1, one = house === 1 || moving, heavy = !one && a.sellAdj === 0 && a.sellKind !== 2 && at('heavy', from) !== null;
        assert.equal(/중과/.test(t), heavy, where);
        if (heavy) {                                                                              /* …and cgt's own result has the surcharge in it */
          const o = { homes: house, adj: true, exempt: false, price: price * 1e4, gain: gain * 1e4, share: (a.sellShare || 100) / 100, hold, stay };
          const none = { ...T, series: { ...T.series, heavy: [{ from: '2025-01', status: 'final', v: { two: 0, three: 0, localTwo: 0, localThree: 0 } }] } };
          ok(X.cgt(T, from, o) > X.cgt(none, from, o)); assert.equal(/3주택/.test(t), house >= 3, where); assert.equal(/2주택/.test(t), house === 2, where);
        }
        if (/공제 없음/.test(t)) ok(hold >= 3 && (heavy || stay < 2));
        if (/산 기간/.test(t)) ok(!heavy && stay >= 2 && hold >= 3);
        if (/보유 기간으로/.test(t)) ok(!heavy && hold >= 3 && (one ? stay < 2 : 2 * Math.min(stay, 15) <= Math.min(hold, 15) || stay < 2));
        if (/기본공제/.test(t)) { ok(one && stay >= 10 && price <= 300000); assert.equal(/지분만큼/.test(t), a.sellShare === 50 && !(house === 1 && joint), where); }
        if (/최대/.test(t)) ok(gain > 200000 / 2);
      }
      if (i.id === 'jbt') {
        const june = asOf.slice(5) <= '06' ? asOf.slice(0, 4) + '-06' : C.addMonths(asOf.slice(0, 4) + '-06', 12), gone = plan && ym < june, left = house - (gone ? 1 : 0);
        const moving = !gone && plan && house === 2 && mine === 2 && a.sellKind === 1, one = left === 1 || moving, couple = left === 1 && joint === 1, lived = live > 0 && !(gone && live === a.sellGong);
        if (/1주택/.test(t)) ok(one); if (/두 채 이상/.test(t)) ok(!one); if (/부부/.test(t)) ok(couple); if (/각자 받는/.test(t)) ok(!lived);
        if (/\(사는 집\)/.test(t)) ok(lived); if (/공시가격 14억/.test(t)) ok(!lived && !couple); if (/세액공제/.test(t)) ok(one && (a.age || 1)); if (/12억 → 14억/.test(t)) assert.equal(/부부/.test(t), couple, where);
      }
      if (i.id === 'rent') ok(a.rentMonth * 12 > 1000 && house === 0);
      if (i.id === 'card') ok(a.transitYear > 0);
      if (i.id === 'car') assert.ok({ 1: /^3.5/, 2: /하이브리드|^3.5/, 3: /전기차|^3.5/, 4: /수소차|^3.5/ }[a.carKind].test(t), where);
      if (/소득 상한/.test(t)) ok(monthly > 6.37e6); if (/소득 하한/.test(t)) ok(monthly < 4.1e5); if (/보험료 상한/.test(t)) ok(monthly > 1.2e8);
      if (i.id === 'nhi' && /7.19/.test(t)) ok(monthly < 1.3e8);
    }
  }
  assert.ok(Object.keys(seen).length > 40, Object.keys(seen).length + ' texts met');
});
test('국민연금 소득 상한은 상한을 넘게 버는 사람에게만 보여 준다', () => {
  assert.equal(item(run({}, '2026-01'), 'nps').day, '2026-01-01'); assert.equal(item(run({}, '2026-01', { monthly: 7e6 }), 'nps').day, '2026-07-01');
});
test('세 채의 2028년 종부세는 150% 상한에 막혔던 2027년 변화가 이어진 것이다', () => {
  /* 2028년 세율은 3주택에 2027년과 같다 */
  const a = { homesHouse: 3, homesMine: 3, gongMine: 210000, gongLive: 70000 }, x = item(run(a, '2027-07'), 'jbt');
  const h = { homes: 3, mine: 3, joint: false, parts: [7e8, 7e8, 7e8], live: 7e8, age: 58, hold: 0, stay: 0 };
  assert.equal(X.jbt(T, 2028, h).tax, X.jbt(T, 2027, h).tax); assert.equal(x.won, Math.round(X.jbtChange(T, 2028, h).won));
  assert.equal(x.day, '2027-01-01');
});
test('금액이 있는 항목에는 언제나 보여 줄 변화가 있다', () => {
  const people = [W({ sido: '서울특별시', monthly: 7e6, a: { ...SALE, tollYear: 100, carKind: 3, carPrice: 9000, cardYear: 5000, transitYear: 200 } }),
    W({ occ: 8, age: 70, a: { ...ONE, gongMine: 900000, gongLive: 900000, holdYears: 15, liveYears: 15, sellPrice: 250000, sellGain: 100000 } }),
    W({ monthly: 4e6, a: { homesHouse: 3, homesMine: 3, gongMine: 200000, gongLive: 90000, rentMonth: 150 } }), W({ monthly: 4e6, a: { rentMonth: 150, cardYear: 2000, transitYear: 150 } })];
  let ym = '2026-01', n = 0;
  for (; ym <= '2033-12'; ym = C.addMonths(ym, 1)) for (const p of people) for (const k of [0, 4, 11]) {
    const month = +C.addMonths(ym, k).replace('-', ''), r = C.compute(T, { ...p, a: { ...p.a, sellYm: month, carYm: month } }, ym);
    for (const i of r.items) { n++; assert.ok(i.change && i.day, ym + ' ' + i.id + ' ' + i.won); assert.ok(i.day.slice(0, 7) <= C.addMonths(ym, 11)); }
    assert.equal(r.sum, r.items.reduce((a, i) => a + i.won, 0));
  }
  assert.ok(n > 300);
});
test('기준월이 없거나 잘못됐거나 표보다 이르면 2027-01', () => {
  for (const asOf of [undefined, null, '', '2027-13', '2027-1', 202701, '2025-12', '1999-01', 'x', {}]) { const r = C.compute(T, W(), asOf); assert.equal(r.asOf, '2027-01'); assert.equal(won(r, 'nps'), 108900); }
  assert.equal(C.compute(T, W(), '2026-01').asOf, '2026-01');
  for (const k in T.series) if (k !== 'jbt' && k !== 'heavy') assert.ok(T.series[k][0].from <= '2025-01', k);   /* 2026-01 is the first month with a year before it */
});
test('addMonths', () => {
  assert.equal(C.addMonths('2027-01', -12), '2026-01'); assert.equal(C.addMonths('2027-01', -1), '2026-12'); assert.equal(C.addMonths('2027-02', 11), '2028-01'); assert.equal(C.addMonths('2027-12', 0), '2027-12');
});
test('어떤 값이 와도 던지지 않고, 금액은 정수다', () => {
  const bad = ['', '12', '많이', null, undefined, NaN, Infinity, -Infinity, -1, 1e30, Number.MAX_VALUE, 1.5, true, [], {}];
  const full = { ...SALE, joint: 1, tollYear: 100, carKind: 2, carYm: 202704, carPrice: 4000, rentMonth: 100, cardYear: 1500, transitYear: 100, pensionKind: 0 };
  assert.deepEqual(Object.keys(full).sort(), C.FIELDS.slice().sort());
  const good = (r) => { assert.ok(Number.isInteger(r.sum)); for (const i of r.items) { assert.ok(Number.isInteger(i.won) && i.won !== 0); if ('total' in i) assert.ok(Number.isInteger(i.total) && i.total >= 0); } };
  for (const asOf of ['2026-01', '2027-01', '2028-07', '2099-12', null]) for (const v of bad) {
    for (const base of [full, { ...full, ...ONE }, { ...full, homesHouse: 3, homesMine: 3 }]) for (const k of C.FIELDS) good(C.compute(T, W({ a: { ...base, [k]: v } }), asOf));
    for (const k of ['age', 'occ', 'monthly', 'sido', 'a']) good(C.compute(T, W({ a: full, [k]: v }), asOf));
    good(C.compute(T, v, asOf));
    good(C.compute(T, W({ a: Object.fromEntries(C.FIELDS.map((k) => [k, v])) }), asOf));
  }
  const bare = W(); delete bare.a; assert.equal(won(C.compute(T, bare, '2027-01'), 'nps'), 108900);
});
test('쓸 수 없는 1단계 답은 0으로 치지 않고 빠진 답으로', () => {
  assert.deepEqual(run({}, '2027-01', { monthly: NaN }).missing.slice(0, 3), ['nps', 'nhi', 'ltc']);
  assert.deepEqual(run({}, '2027-01', { occ: 'x' }).missing.slice(0, 3), ['nps', 'nhi', 'ltc']);
  assert.ok(run({}, '2027-01', { age: null }).missing.includes('nps')); assert.ok(run(ONE, '2027-01', { age: null }).missing.includes('jbt'));
  assert.deepEqual(run({}, '2027-01', { age: null, occ: 14 }).missing, ['jbt', 'cgt', 'car', 'toll']);
});
test('the inputs are not changed and the same input gives the same answer', () => {
  const F = deepFreeze(clone(T)), who = deepFreeze(W({ a: { ...SALE, sellKind: 1, sellYm: 202706, tollYear: 100, carKind: 2, carYm: 202704, carPrice: 4000, cardYear: 1500, transitYear: 120, rentMonth: 100 } }));
  const a = C.compute(F, who, '2027-01'); assert.deepEqual(C.compute(F, who, '2027-01'), a); assert.ok(a.items.length > 3); assert.deepEqual(F, T);
});
