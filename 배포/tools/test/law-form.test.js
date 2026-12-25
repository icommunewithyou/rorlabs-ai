/* Run: node --test tools/test — the optional second-stage questions about homes, sale plans, cars, year-end tax and
   pension (site/assets/ror-law.js, shown by ror-onboard.js): which ones a person sees, what the form says about answers
   that cannot be right, and what is saved. The calculation (api/law-calc.js) is the judge of what is needed. */
'use strict';
require('./law-pin.js').install();   /* the table the expected numbers were written for */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('../../api/law-data.js');
const C = require('../../api/law-calc.js');
const ENGINE = require('../../api/engine.js');
const L = require('../../site/assets/ror-law.js');

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const MONTH = '2027-01', BASES = ['2026-12', '2027-01', '2027-05', '2027-06', '2027-07', '2027-11'];
const S1 = { country: 'KR', age: 58, sex: 'm', occ: 0, house: 1, income: 363, health: 1, housing: 1, sido: '부산광역시', sgg: '해운대구', assets: { dep: 1000 } };
const names = (month) => L.groups(month || MONTH).flatMap((g) => g.f.map((f) => f[0]));
const seen = (draft, o, month) => names(month).filter((f) => L.shows(f, draft, { ...S1, ...o }, month || MONTH));
const compute = (a, month, o) => { const w = { ...S1, ...o }; return C.compute(T, { age: w.age, occ: w.occ, monthly: w.income * 1e4, sido: w.sido, a }, month || MONTH); };
const missing = (a, month, o) => compute(a, month, o).missing;
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 3, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };

/* ---- the questions ---- */
test('all 22 answers the calculation reads are asked once', () => assert.deepEqual(names().sort(), C.FIELDS.slice().sort()));
test('the groups come in order, and the questions are worded as in the design', () => {
  assert.deepEqual(L.groups(MONTH).map((g) => [g.k, g.t]), [['home', '집'], ['sell', '집을 팔 계획'], ['car', '차'], ['yearend', '연말정산'], ['pension', '연금']]);
  const q = Object.fromEntries(L.groups(MONTH).flatMap((g) => g.f.map((f) => [f[0], f[1]])));
  assert.equal(q.homesHouse, '우리 세대가 가진 집은 몇 채예요?');
  assert.equal(q.homesMine, '그중 내 이름이 들어간 집은 몇 채예요? (공동명의 포함)');
  assert.equal(q.joint, '부부 공동명의인가요? (두 채면 팔고 남는 집 기준)');
  assert.equal(q.gongMine, '공시가격 중 내 몫 합계 (만 원)');
  assert.equal(q.gongLive, '그중 지금 직접 사는 집의 내 몫 (안 살면 0)');
  assert.equal(q.sellYm, '언제 팔 계획이에요?');
  assert.equal(q.sellShare, '팔 집의 내 지분 (%)');
  assert.equal(q.sellAdj, '조정대상지역이에요?');
  assert.equal(q.sellKind, '이 집은 어느 쪽이에요?');
  assert.equal(q.tollYear, '전기·수소차를 타면, 연 고속도로 통행료 (만 원, 할인 전)');
  assert.equal(q.carKind, '1년 안에 살 차');
  assert.equal(q.rentMonth, '월세 (만 원/월)');
  assert.equal(q.pensionKind, '가입한 연금');
  for (const f in q) assert.doesNotMatch(q[f], /[—–]/, f);
});
test('each choice stands for the value the calculation gives it', () => {
  const pick = Object.fromEntries(L.groups(MONTH).flatMap((g) => g.f.filter((f) => f[2] === 'sel').map((f) => [f[0], Object.fromEntries(f[3].map(([v, t]) => [t, v]))])));
  assert.deepEqual(pick.homesHouse, { 없음: 0, '1채': 1, '2채': 2, '3채 이상': 3 });
  assert.deepEqual(pick.homesMine, pick.homesHouse);
  assert.deepEqual(pick.joint, { 예: 1, 아니오: 0 });
  assert.deepEqual(pick.sellAdj, { 예: 0, 아니오: 1, 모름: 2 });
  assert.deepEqual(pick.sellKind, { '해당 없음': 0, '이사로 잠시 두 채': 1, '지방 저가주택 등 중과 제외': 2, 모름: 3 });
  assert.deepEqual(pick.carKind, { 없음: 0, '휘발유·경유': 1, 하이브리드: 2, 전기: 3, 수소: 4, 경차: 5 });
  assert.deepEqual(pick.pensionKind, { '국민연금(직장)': 0, '국민연금(지역)': 1, '공무원·사학·군인': 2, '안 냄': 3 });
  assert.equal(pick.sellYm['없음'], 0); assert.equal(Object.keys(pick.sellYm).length, 13);
  assert.equal(Object.keys(pick.carYm).length, 12);
});
test('the months offered are the 12 that are counted', () => {
  const m = L.months('2027-11');
  assert.equal(m.length, 12);
  assert.deepEqual([m[0], m[1], m[2], m[11]], [[202711, '2027년 11월'], [202712, '2027년 12월'], [202801, '2028년 1월'], [202810, '2028년 10월']]);
  assert.deepEqual(L.months('2027-01')[0], [202701, '2027년 1월']);
});

/* ---- which ones are seen ---- */
test('nothing answered: one question about homes, none about a sale', () => {
  assert.deepEqual(seen({}), ['homesHouse', 'tollYear', 'carKind', 'rentMonth', 'cardYear', 'transitYear', 'pensionKind']);
});
test('no home: the rest about homes and the sale is hidden, also with answers left over', () => {
  const homes = L.groups(MONTH).filter((g) => g.k === 'home' || g.k === 'sell').flatMap((g) => g.f.map((f) => f[0]));
  for (const d of [{ homesHouse: 0 }, { ...SALE, homesHouse: 0 }]) assert.deepEqual(seen(d).filter((f) => homes.includes(f)), ['homesHouse']);
  assert.deepEqual(seen({ ...SALE, homesHouse: 1, homesMine: 0 }).filter((f) => homes.includes(f)), ['homesHouse', 'homesMine']);
});
test('the details of a sale follow its month, and two of them the number of homes', () => {
  const sale = (d) => seen(d).filter((f) => /^sell/.test(f));
  assert.deepEqual(sale({ homesHouse: 1, homesMine: 1 }), ['sellYm']);
  assert.deepEqual(sale({ homesHouse: 1, homesMine: 1, sellYm: 0 }), ['sellYm']);
  assert.deepEqual(sale({ homesHouse: 1, homesMine: 1, sellYm: 202704 }), ['sellYm', 'sellPrice', 'sellGain', 'sellShare']);
  assert.deepEqual(sale(SALE), ['sellYm', 'sellPrice', 'sellGain', 'sellShare', 'sellGong', 'sellAdj', 'sellKind']);
  assert.deepEqual(sale({ ...SALE, sellYm: 202612 }), ['sellYm'], 'a month that has passed is no plan');
});
test('the car to buy is asked about unless there is none or it pays no such tax', () => {
  for (const [carKind, on] of [[undefined, 0], [0, 0], [1, 1], [2, 1], [3, 1], [4, 1], [5, 0]]) assert.equal(seen({ carKind }).includes('carYm') && seen({ carKind }).includes('carPrice'), !!on, String(carKind));
});
test('year-end tax is for employees only, rent for who has no home', () => {
  const YEAR = ['rentMonth', 'cardYear', 'transitYear'];
  for (const occ of [0, 1, 2, 3, 4, 5, 6, 7, 9]) assert.deepEqual(seen({}, { occ }).filter((f) => YEAR.includes(f)), YEAR, 'occ ' + occ);
  for (const occ of [8, 10, 11, 12, 13, 14]) assert.deepEqual(seen({}, { occ }).filter((f) => YEAR.includes(f)), [], 'occ ' + occ);
  assert.ok(seen({ homesHouse: 0 }).includes('rentMonth')); assert.ok(!seen({ homesHouse: 1 }).includes('rentMonth'));
});
test('joint ownership with two homes: asked when the sale is before the 6월 1일 that is counted, as the calculation needs it', () => {
  const asked = {};
  for (const month of ['2026-12', '2027-05', '2027-06', '2027-07']) {
    asked[month] = [];
    for (const [ym] of L.months(month)) {
      const d = { ...SALE, joint: undefined, sellYm: ym }, on = L.shows('joint', d, S1, month);
      assert.equal(on, missing(d, month).includes('jbt'), month + ' ' + ym);
      if (on) asked[month].push(ym);
    }
  }
  assert.deepEqual(asked, { '2026-12': [202612, 202701, 202702, 202703, 202704, 202705], '2027-05': [202705], '2027-06': [],
    '2027-07': [202707, 202708, 202709, 202710, 202711, 202712, 202801, 202802, 202803, 202804, 202805] });
  assert.ok(L.shows('joint', { homesHouse: 1, homesMine: 1 }, S1, '2027-06')); assert.ok(!L.shows('joint', { homesHouse: 1 }, S1, MONTH));
  assert.ok(!L.shows('joint', { ...SALE, homesHouse: 3 }, S1, MONTH)); assert.ok(!L.shows('joint', { ...SALE, homesMine: 1 }, S1, MONTH), 'none of mine is left');
});
test('how long it was held is asked for one home, or when one is to be sold', () => {
  const years = (d) => seen(d).filter((f) => /Years$/.test(f));
  for (const d of [{ homesHouse: 1, homesMine: 1 }, SALE, { ...SALE, homesHouse: 3 }]) assert.deepEqual(years(d), ['holdYears', 'liveYears']);
  for (const sellYm of [undefined, 0, 202612]) assert.deepEqual(years({ ...SALE, sellYm }), []);
});
test('the value of the only home is not asked when it is sold before the counted 6월 1일', () => {
  const gong = (sellYm, homesHouse) => seen({ homesHouse, homesMine: 1, sellYm }).filter((f) => /^gong/.test(f)).length;
  assert.deepEqual([gong(undefined, 1), gong(202704, 1), gong(202705, 1), gong(202706, 1), gong(202704, 2)], [2, 0, 0, 2, 2]);
});
test('the kind of pension is asked at 18 to 59, as the calculation counts it', () => {
  assert.deepEqual([17, 18, 59, 60, 75].map((age) => seen({}, { age }).includes('pensionKind')), [false, true, true, false, false]);
});

/* ---- many answer sets against the calculation ---- */
function random(seed) {   /* mulberry32 */
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const VALUES = { homesHouse: [0, 1, 2, 3], homesMine: [0, 1, 2, 3], joint: [0, 1], gongMine: [0, 80000, 200000], gongLive: [0, 80000, 100000, 120000, 200000], holdYears: [1, 5, 10], liveYears: [0, 5, 12],
  sellPrice: [50000, 120000, 200000], sellGain: [10000, 60000], sellShare: [0, 50, 100, 120], sellGong: [0, 80000, 100000, 120000, 200000], sellAdj: [0, 1, 2], sellKind: [0, 1, 2, 3], tollYear: [0, 60],
  carKind: [0, 1, 2, 3, 4, 5], carPrice: [3000, 9000], rentMonth: [0, 110], cardYear: [0, 3000], transitYear: [0, 120], pensionKind: [0, 1, 2, 3] };
const lastMonth = (month) => +C.addMonths(month, -1).replace('-', '');
const values = (f, month) => (f === 'sellYm' ? [0, lastMonth(month)] : f === 'carYm' ? [lastMonth(month)] : []).concat(VALUES[f] || L.months(month).map((m) => m[0]));
const PEOPLE = [{ occ: 0 }, { occ: 9 }, { occ: 8 }, { occ: 14, income: 90 }, { occ: 0, age: 60 }, { occ: 0, age: 59 }, { occ: 2, income: 900 }];
const pick = (r, list) => list[Math.floor(r() * list.length)];
function walk(seed, times, f) {
  const r = random(seed);
  for (let i = 0; i < times; i++) {
    const month = pick(r, BASES), who = pick(r, PEOPLE), full = {};
    for (const k of C.FIELDS) full[k] = pick(r, values(k, month));
    f(full, month, who, r);
  }
}
const visible = (a, month, who) => Object.fromEntries(C.FIELDS.filter((f) => a[f] !== undefined && L.shows(f, a, { ...S1, ...who }, month)).map((f) => [f, a[f]]));
test('answers left over in a hidden question change nothing in the calculation, with other questions left blank too', () => {
  let hidden = 0;
  walk(7, 12000, (full, month, who, r) => {
    const keep = pick(r, [1, .8, .5]), a = Object.fromEntries(C.FIELDS.filter(() => r() < keep).map((f) => [f, full[f]])), on = visible(a, month, who);
    hidden += Object.keys(a).length - Object.keys(on).length;
    assert.deepEqual(compute(a, month, who), compute(on, month, who), JSON.stringify([month, who, a]));
  });
  assert.ok(hidden > 12000);
});
test('every question on the form can change the result, whatever the answers that brought it there', () => {
  const r = random(23), GATES = ['homesHouse', 'homesMine', 'sellYm', 'carKind'], REST = C.FIELDS.filter((f) => !GATES.includes(f));
  let n = 0;
  const useless = (f, who) => f === 'rentMonth' && who.income > 8000 / 12;   /* no rent credit above 총급여 8,000만 원: the form does not say so */
  for (const month of BASES) for (const who of PEOPLE) {
    const s1 = { ...S1, ...who }, months = L.months(month).map((m) => m[0]);
    for (const homesHouse of [undefined, 0, 1, 2, 3]) for (const homesMine of homesHouse ? [undefined, 0, 1, 2, 3].filter((x) => !(x > homesHouse)) : [undefined]) for (const sellYm of homesMine ? [undefined, 0, lastMonth(month), months[0], months[6], months[11]] : [undefined]) {
      const gates = { homesHouse, homesMine, sellYm, carKind: pick(r, [undefined, ...VALUES.carKind]) };
      for (const f of C.FIELDS.filter((x) => L.shows(x, gates, s1, month))) {
        if (useless(f, who)) continue;
        let changes = false;
        for (let i = 0; i < 400 && !changes; i++) {
          const a = { ...gates }; for (const k of REST) if (r() < .95) a[k] = pick(r, values(k, month));
          const results = [undefined, ...values(f, month)].map((v) => ({ ...a, [f]: v })).filter((x) => L.shows(f, x, s1, month)).map((x) => JSON.stringify(compute(x, month, who)));
          changes = new Set(results).size > 1;
        }
        assert.ok(changes, f + ' changes nothing with ' + JSON.stringify([month, who, gates])); n++;
      }
    }
  }
  assert.ok(n > 5000, String(n));
});
test('whatever one answer would complete, its question is on the form', () => {
  let tried = 0;
  walk(11, 1500, (full, month, who, r) => {
    const a = {}; for (const f of C.FIELDS) if (r() < .7) a[f] = full[f];
    const lack = missing(a, month, who);
    for (const f of C.FIELDS) {
      if (L.shows(f, a, { ...S1, ...who }, month)) continue;
      for (const v of values(f, month)) {
        const now = missing({ ...a, [f]: v }, month, who); tried++;
        for (const id of lack) assert.ok(now.includes(id), id + ' would be complete with the hidden ' + f + '=' + v + ' ' + JSON.stringify([month, who, a]));
      }
    }
  });
  assert.ok(tried > 10000);
});
test('answering only what the form shows completes everything the answers can complete', () => {
  walk(13, 4000, (full, month, who, r) => {
    let a = {}; for (const f of C.FIELDS) if (r() < .4) a[f] = full[f];
    for (let more = true; more;) {
      more = false;
      for (const f of C.FIELDS) if (a[f] === undefined && L.shows(f, a, { ...S1, ...who }, month)) { a = { ...a, [f]: full[f] }; more = true; }
    }
    const could = missing(full, month, who);
    for (const id of missing(a, month, who)) assert.ok(could.includes(id), id + ' ' + JSON.stringify([month, who, a]));
  });
});
test('when everything shown is answered and an item is still not counted, the form says why', () => {
  let said = 0;
  walk(17, 8000, (full, month, who) => {
    const lack = missing(full, month, who); if (!lack.length) return;
    const on = visible(full, month, who), w = L.warnings(full, { ...S1, ...who }, month);
    if (Object.keys(w).length) { said++; return; }
    assert.ok(on.sellAdj === 2 || on.sellKind === 3, JSON.stringify([lack, month, who, full]));
  });
  assert.ok(said > 1000);
});

/* ---- answers that cannot be right ---- */
const HOME = { homesHouse: 1, homesMine: 1, joint: 0, gongMine: 100000, gongLive: 100000, holdYears: 10, liveYears: 5 };
const warn = (a, month, o) => L.warnings(a, { ...S1, ...o }, month || MONTH);
test('answers that fit each other get no word', () => {
  for (const a of [{}, HOME, SALE, { ...HOME, gongLive: 0 }, { ...SALE, homesHouse: 2, homesMine: 1, gongMine: 80000, gongLive: 0 }]) assert.deepEqual(warn(a), {}, JSON.stringify(a));
});
test('each pair of answers that cannot both be right is pointed out at one field', () => {
  const says = (a, field, words) => { const w = warn(a); assert.deepEqual(Object.keys(w), [field], JSON.stringify(a)); assert.match(w[field], words); };
  says({ ...HOME, homesMine: 2 }, 'homesMine', /^우리 세대가 가진 집보다 많아요\. 확인해 주세요\.$/);
  says({ ...HOME, gongLive: 100001 }, 'gongLive', /^내 몫 합계보다 커요\. 확인해 주세요\.$/);
  says({ ...HOME, gongLive: 50000 }, 'gongLive', /같아야/);
  says({ ...HOME, liveYears: 11 }, 'liveYears', /^산 기간이 보유 기간보다 길어요\. 확인해 주세요\.$/);
  says({ ...SALE, gongLive: 200000, sellGong: undefined }, 'gongLive', /남지 않아요/);
  says({ ...SALE, sellGong: 200001 }, 'sellGong', /내 몫 합계보다 커요/);
  says({ ...SALE, sellGong: 70000 }, 'sellGong', /내 몫 합계와 맞지 않아요/);
  says({ ...SALE, sellGong: 0 }, 'sellGong', /0보다/);
  for (const sellShare of [0, 100.5, -1]) says({ ...SALE, sellShare }, 'sellShare', /^0보다 크고 100 이하로 적어 주세요\.$/);
  says({ ...SALE, sellGain: 120001 }, 'sellGain', /^차익이 매도가보다 커요\. 확인해 주세요\.$/);
  says({ ...SALE, sellGain: -5 }, 'sellGain', /^손해를 보면 0으로 적어 주세요\.$/);
  says({ ...SALE, homesHouse: 3, sellKind: 1 }, 'sellKind', /2채/);
  says({ ...HOME, gongMine: -1, gongLive: undefined }, 'gongMine', /0 이상/);
  says({ ...HOME, gongMine: 2e8, gongLive: undefined }, 'gongMine', /만 원/);
});
test('two homes with the same share, one sold early: the form says why that tax is not counted', () => {
  const SAME = '두 집의 내 몫이 같아서 어느 집이 남는지 알 수 없어요. 이 경우 종부세는 계산하지 않아요.', same = { ...SALE, gongMine: 160000, gongLive: 80000, sellGong: 80000 };
  for (const homesHouse of [2, 3]) { assert.deepEqual(warn({ ...same, homesHouse }), { sellGong: SAME }); assert.ok(missing({ ...same, homesHouse }).includes('jbt')); }
  assert.deepEqual(warn({ ...same, sellYm: 202706 }), {}); assert.deepEqual(warn({ ...same, gongMine: 170000 }), {}); assert.deepEqual(warn({ ...same, homesMine: 1, gongMine: 80000 }), {});
});
test('a hidden answer is not pointed out', () => assert.deepEqual(warn({ ...SALE, homesHouse: 0, homesMine: 3, sellShare: 0, liveYears: 50 }), {}));
test('a month that has passed is asked for again', () => {
  assert.deepEqual(warn({ ...SALE, sellYm: 202612 }), { sellYm: '지난 달이에요. 다시 골라 주세요.' });
  assert.deepEqual(warn({ carKind: 1, carYm: 202612, carPrice: 3000 }), { carYm: '지난 달이에요. 다시 골라 주세요.' });
  assert.deepEqual(warn({ carKind: 0, carYm: 202612 }), {});
});
test('large amounts are read back in 억', () => {
  for (const [man, words] of [[9999, ''], [10000, '1억 원'], [120000, '12억 원'], [123400, '12억 3,400만 원'], [0, ''], ['', ''], [null, ''], [-120000, ''], [1200000, '120억 원'], [9999.6, ''], [19999.6, '1억 9,999만 원'], [1e8, '10,000억 원'], [100000001, '']]) assert.equal(L.readBack(man), words, String(man));
});
test('what is kept: 0 is an answer, blank is not, numbers written as text are numbers, a passed month stays', () => {
  assert.deepEqual(L.clean({ homesHouse: 0, homesMine: '', joint: null, gongMine: '120000', sellYm: 0, carYm: 202612, tollYear: 0, credit: 700, cardYear: 'x' }), { homesHouse: 0, gongMine: 120000, sellYm: 0, carYm: 202612, tollYear: 0 });
  assert.deepEqual(L.clean(SALE), SALE);
  assert.deepEqual(L.clean({ ...SALE, homesHouse: 0 }), { ...SALE, homesHouse: 0 }, 'hidden answers are kept');
});
test('hidden answers do not count as filled', () => {
  assert.equal(L.filled(null, S1, MONTH), 0); assert.equal(L.filled({ credit: 700 }, S1, MONTH), 0);
  assert.equal(L.filled({ ...SALE, homesHouse: 0 }, S1, MONTH), 1); assert.equal(L.filled(SALE, S1, MONTH), Object.keys(SALE).length);
});

/* ---- the form itself: ror-law.js and ror-onboard.js in a vm against a small stand-in for the page ---- */
class El {
  constructor(tag) { Object.assign(this, { tag, children: [], className: '', own: '', attrs: {}, style: {}, on: {}, hidden: false, value: '', parent: null }); }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null; }
  set innerHTML(h) { this.children = []; this.own = String(h); }
  get innerHTML() { return this.own; }
  set textContent(t) { this.children = []; this.own = String(t); }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(''); }
  get firstChild() { return this.children[0] || null; }
  get isConnected() { return this.tag === 'body' || !!(this.parent && this.parent.isConnected); }
  get classList() { const has = () => this.className.split(/\s+/); return { contains: (c) => has().includes(c), add: (c) => { this.className += ' ' + c; }, remove: (c) => { this.className = has().filter((x) => x !== c).join(' '); } }; }
  setAttribute(k, v) { this.attrs[k] = String(v); } removeAttribute(k) { delete this.attrs[k]; } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(k, f) { (this.on[k] = this.on[k] || []).push(f); } fire(k) { (this.on[k] || []).forEach((f) => f({ target: this })); }
  focus() {} scrollIntoView() {} click() { if (this.onclick) this.onclick(); }
  all() { return this.children.flatMap((c) => [c].concat(c.all())); }
  matches(s) { return s.split(',').some((x) => { const [, t, c] = x.trim().match(/^([a-z0-9]*)(?:\.([\w-]+))?/i); return (t || c) && (!t || t === this.tag) && (!c || this.classList.contains(c)); }); }
  querySelectorAll(s) { return this.all().filter((x) => x.matches(s)); } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  get shown() { return !this.hidden && (!this.parent || this.parent.shown); }
  closest(s) { return this.matches(s) ? this : this.parent && this.parent.closest(s); }
  /* a page of one column: each field seen is 100 px high, and the window (.ob-m) is what scrolls */
  getBoundingClientRect() {
    const m = this.closest('.ob-m'), box = this.closest('.ob-field');
    return { top: m.querySelectorAll('.ob-field').filter((x) => x.shown).indexOf(box) * 100 - (m.scrollTop || 0) };
  }
}
function page(o) {
  o = o || {};
  const body = new El('body'), head = new El('head'), store = {}, sent = [], timers = [];
  const document = { documentElement: { lang: o.lang || 'ko' }, body, head, createElement: (t) => new El(t), createTextNode: (t) => { const n = new El('#text'); n.own = t; return n; },
    querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s), getElementById: () => null, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, createTreeWalker: () => ({ nextNode: () => null }) };
  const win = { document, console, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    ROREngine: { ...ENGINE, ...(o.noMonth ? {} : { month: () => o.month || MONTH }) }, crypto: require('node:crypto').webcrypto, TextEncoder, TextDecoder, atob, btoa, NodeFilter: { SHOW_TEXT: 4 }, CustomEvent: class {},
    history: { state: null, pushState() {}, back() {} }, location: { hash: '' }, navigator: {}, fetch: (u, x) => { sent.push([u, x && x.body]); return Promise.reject(new Error('offline')); },
    requestAnimationFrame() {}, setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout: (i) => { if (i) timers[i - 1] = null; }, addEventListener() {} };
  win.window = win; win.self = win; vm.createContext(win);
  if (o.law !== false) vm.runInContext(read('assets/ror-law.js'), win);
  vm.runInContext(read('assets/ror-onboard.js'), win);
  const I = win.RORLabs._;
  I.state.s1 = { ...S1, ...o.s1 }; I.state.s2 = o.s2 ? plain(o.s2) : null; I.hydrate();
  Object.assign(I.state, { plain: true, skipVault: true });   /* saved on the device without a passphrase */
  const open = () => { win.RORLabs.openStage2(); I.renderForm(body.querySelector('.ob-m')); };
  open();
  const modal = () => body.querySelector('.ob-m'), input = (f) => modal().all().find((x) => x.attrs.id === 'lw-' + f);
  return { win, I, body, store, sent, open, modal, input, words: () => modal().all().filter((x) => x.shown).map((x) => x.own).join(' '),
    says: (f) => { const x = modal().all().find((n) => n.attrs.id === 'lw-w-' + f); return x.shown ? x.textContent : ''; },
    type(f, v, bad) { const x = input(f); x.value = String(v); x.validity = { badInput: !!bad }; x.fire(x.tag === 'select' ? 'change' : 'input'); }, wait() { timers.splice(0).forEach((f) => f && f()); },
    save() { modal().querySelectorAll('button').find((b) => b.classList.contains('pri')).click(); } };
}
const chosen = (sel) => (sel.children.find((c) => c.selected) || sel.children[0]).value;

test('the Korean form shows the first questions as before, then the new ones with their own label', () => {
  const p = page();
  assert.equal(p.modal().querySelectorAll('.ob-grp').length, 6 + 5);
  assert.ok(p.words().includes('모두 선택이에요. 답은 이 기기에서만 계산하고, 우리는 볼 수 없어요.'));
  for (const f of C.FIELDS) {
    const label = p.modal().all().find((x) => x.tag === 'label' && x.attrs.for === 'lw-' + f);
    assert.ok(label && label.textContent, f); assert.ok(p.input(f), f);
    if (p.input(f).tag === 'select') assert.equal(p.input(f).children[0].value, '', f + ' starts unanswered');
    const box = p.modal().all().find((x) => x.attrs.id === 'lw-w-' + f);
    assert.equal(box.attrs.role, 'status'); assert.ok(p.input(f).attrs['aria-describedby'].split(' ').includes('lw-w-' + f), f);
  }
  assert.ok(!p.input('homesMine').shown); assert.ok(!p.input('sellYm').shown);
});
test('a field comes and goes with the answers, without the form being drawn again', () => {
  const p = page(), house = p.input('homesHouse');
  p.type('homesHouse', 2); assert.ok(p.input('homesMine').shown); assert.ok(!p.input('rentMonth').shown); assert.ok(!p.words().includes('조정대상지역: 서울'));
  p.type('homesMine', 2); p.type('sellYm', 202704); assert.ok(p.input('sellKind').shown); assert.ok(p.input('joint').shown);
  assert.ok(p.words().includes('조정대상지역: 서울 전역, 과천·광명·의왕·하남·구리, 성남 분당·수정·중원, 수원 영통·장안·팔달, 안양 동안, 용인 수지·기흥, 화성 동탄'));
  p.type('homesHouse', 0); assert.ok(!p.input('homesMine').shown && !p.input('sellPrice').shown);
  assert.equal(p.input('homesHouse'), house);
  p.type('homesHouse', 2); assert.ok(p.input('sellKind').shown, 'the hidden answers were kept');
});
test('a retired person is not asked about year-end tax, not even its heading', () => {
  assert.ok(page().words().includes('연말정산')); assert.ok(!page({ s1: { occ: 14 } }).words().includes('연말정산'));
});
test('the unit and the amount in 억 stand under an amount', () => {
  const p = page({ s2: SALE });
  assert.ok(p.words().includes('12억 원')); assert.ok(p.words().includes('대중교통비는 빼고 적어요. 신용카드로 계산해요.'));
  p.type('sellPrice', 1200000); assert.ok(p.words().includes('120억 원'));
  p.type('sellPrice', ''); assert.ok(!p.words().includes('120억 원'));
  const unit = (f) => p.modal().all().find((x) => x.attrs.id === 'lw-u-' + f).textContent;
  for (const f of ['gongLive', 'sellGong', 'cardYear', 'transitYear']) assert.match(unit(f), /만 원/, f);
});
test('the share not answered is shown as the calculation takes it', () => {
  const p = page({ s2: { ...HOME, sellYm: 202704 } });
  assert.match(p.input('sellShare').placeholder, /100/); p.type('joint', 1); assert.match(p.input('sellShare').placeholder, /50/);
});
test('answers that cannot be right: said once the typing stops, gone as soon as they fit, and saved all the same', () => {
  const p = page({ s2: HOME });
  p.type('liveYears', 12); assert.equal(p.says('liveYears'), '', 'not while typing'); p.wait();
  assert.equal(p.says('liveYears'), '산 기간이 보유 기간보다 길어요. 확인해 주세요.'); assert.equal(p.input('liveYears').attrs['aria-invalid'], 'true');
  p.type('liveYears', 9); assert.equal(p.says('liveYears'), ''); assert.equal(p.input('liveYears').attrs['aria-invalid'], undefined);
  p.type('homesMine', 3); assert.match(p.says('homesMine'), /확인해 주세요/);
  p.save(); assert.equal(p.I.state.s2.homesMine, 3);
  assert.match(page({ s2: { ...HOME, liveYears: 12 } }).says('liveYears'), /길어요/, 'also when the form opens');
});
test('a number that cannot be read keeps the stored answer, and the form asks for a number', () => {
  const p = page({ s2: { ...HOME, tollYear: 60 } }), echo = (f) => p.modal().all().find((x) => x.attrs.id === 'lw-u-' + f).textContent;
  p.type('gongMine', 1); p.type('gongMine', '', true); assert.equal(echo('gongMine'), ''); assert.equal(p.says('gongMine'), ''); p.wait();
  assert.equal(p.says('gongMine'), '숫자로 적어 주세요.'); assert.equal(p.input('gongMine').attrs['aria-invalid'], 'true');
  p.type('tollYear', ''); p.save(); assert.deepEqual(plain(p.I.state.s2), HOME);
  const q = page({ s2: HOME }); q.type('gongMine', '', true); q.wait(); q.type('gongMine', 100000); assert.equal(q.says('gongMine'), '');
  const n = page(); n.type('tollYear', '', true); n.save(); assert.deepEqual(plain(n.I.state.s2), {});
});
const told = (p) => { const x = p.modal().all().find((n) => n.attrs.id === 'lw-m-sellYm'); assert.equal(x.attrs.role, 'status'); return x.shown ? x.textContent : ''; };
const UP = (...names) => '위에 ' + names.join(', ') + ' 질문이 생겼어요.', JOINT = '공동명의', HOLD = '보유 기간', LIVE = '실제로 산 기간';
test('a sale month that brings a question up above says so under the month', () => {
  const { joint, ...open } = SALE, p = page({ s2: { ...open, sellYm: 0 } });
  assert.equal(told(p), '');
  p.type('sellYm', 202704); assert.equal(told(p), UP(JOINT));
  p.type('sellYm', 202706); assert.equal(told(p), ''); p.type('sellYm', 202705); assert.equal(told(p), UP(JOINT));
  p.type('sellYm', 0); assert.equal(told(p), ''); p.type('sellYm', 202704); p.type('joint', 1); assert.equal(told(p), '');
  p.type('sellYm', 0); p.type('sellYm', 202705); assert.equal(told(p), '', 'it comes up again with its answer in it');
  const q = page({ s2: { ...SALE, sellYm: 0 } }); q.type('sellYm', 202704); assert.equal(told(q), '', 'every question that came up was answered before');
});
test('the line under the month names every question that came up and is still open', () => {
  const p = page({ s2: { homesHouse: 2, homesMine: 2, gongMine: 200000, gongLive: 120000 } });
  p.type('sellYm', 202704); assert.equal(told(p), '위에 공동명의, 보유 기간, 실제로 산 기간 질문이 생겼어요.');
  p.type('sellPrice', 120000); assert.equal(told(p), UP(JOINT, HOLD, LIVE), 'another answer does not take it away');
  p.type('sellYm', 202705); assert.equal(told(p), UP(JOINT, HOLD, LIVE), 'nor another month with the same questions');
  p.type('joint', 0); assert.equal(told(p), UP(HOLD, LIVE));
  p.type('holdYears', '', true); assert.equal(told(p), UP(HOLD, LIVE), 'what cannot be read is no answer');
  p.type('holdYears', 10); assert.equal(told(p), UP(LIVE));
  p.type('liveYears', 0); assert.equal(told(p), '');
  const q = page({ s2: { homesHouse: 2, homesMine: 2 } });
  q.type('sellYm', 202704); q.type('holdYears', 10); q.type('liveYears', 3); assert.equal(told(q), UP(JOINT));
  q.type('sellYm', 202708); assert.equal(told(q), '', 'joint is hidden again');
  q.type('sellYm', 202704); assert.equal(told(q), UP(JOINT), 'the years are answered');
  q.type('homesHouse', 3); assert.equal(told(q), '', 'and here too');
});
test('the month field stays where it is when questions come up or go above it', () => {
  const p = page({ s2: { homesHouse: 2, homesMine: 2 } }), m = p.modal(), top = () => p.input('sellYm').getBoundingClientRect().top;
  m.scrollTop = 900; let was = top();
  p.type('sellYm', 202704); assert.ok(p.input('joint').shown && p.input('holdYears').shown); assert.equal(top(), was); assert.equal(m.scrollTop, 1200);
  p.type('sellYm', 202708); assert.equal(top(), was); assert.equal(m.scrollTop, 1100);
  p.type('sellYm', 0); assert.equal(top(), was); assert.equal(m.scrollTop, 900);
});
test('a sale month that has passed opens empty with a word, and stays until another choice is saved', () => {
  const p = page({ s2: { ...SALE, sellYm: 202612 } });
  assert.equal(chosen(p.input('sellYm')), ''); assert.equal(p.says('sellYm'), '지난 달이에요. 다시 골라 주세요.');
  assert.equal(p.I.state.s2.sellYm, 202612);
  p.open(); assert.equal(p.says('sellYm'), '지난 달이에요. 다시 골라 주세요.', 'still there when opened again');
  p.type('sellYm', 202703); assert.equal(p.says('sellYm'), ''); assert.equal(p.I.state.s2.sellYm, 202612);
  p.save(); assert.equal(p.I.state.s2.sellYm, 202703);
  const q = page({ s2: { ...SALE, sellYm: 202612 } }); q.type('tollYear', 0); q.save(); assert.equal(q.I.state.s2.sellYm, 202612, 'left as it was'); assert.equal(q.I.state.s2.sellPrice, SALE.sellPrice);
  q.open(); assert.equal(chosen(q.input('sellYm')), ''); assert.equal(q.says('sellYm'), '지난 달이에요. 다시 골라 주세요.');
  q.type('sellYm', 0); q.save(); assert.equal(q.I.state.s2.sellYm, 0);
});
test('a save keeps the new answers with the old ones, 0 too, and drops what was cleared', () => {
  const p = page({ s2: { credit: 700, healthIns: true, homesHouse: 1 } });
  p.type('homesHouse', 0); p.type('tollYear', 0); p.type('cardYear', 2400); p.type('cardYear', ''); p.save();
  assert.deepEqual(plain(p.I.state.s2), { credit: 700, homesHouse: 0, tollYear: 0 });
  assert.deepEqual(JSON.parse(p.store['ror-s2']), { credit: 700, homesHouse: 0, tollYear: 0 });
});
test('the list before the form has one line for the new questions, filled only by answers that are seen', () => {
  const line = (s2) => { const p = page({ s2 }); p.win.RORLabs.openStage2(); const rows = p.modal().querySelector('.ob-src').children.map((x) => x.textContent); return [rows.length, rows[6]]; };
  assert.equal(line(null)[0], 7); assert.match(line(null)[1], /집·차·연말정산·연금.*입력 전/); assert.match(line({ homesHouse: 0 })[1], /입력됨/);
  assert.match(line({ credit: 700, joint: 1 })[1], /입력 전/);
});
test('nothing of the new answers is sent or written elsewhere', async () => {
  const p = page({ s2: { credit: 700 } }); p.save(); await new Promise((r) => setImmediate(r));
  const q = page({ s2: { credit: 700, ...SALE, tollYear: 61, cardYear: 3001 } }); q.I.state.token = p.I.state.token; q.save(); await new Promise((r) => setImmediate(r));
  assert.ok(q.sent.length > 0); assert.deepEqual(q.sent, p.sent);
  assert.deepEqual(Object.keys(q.store).filter((k) => /homes|sell|3001/.test(q.store[k])), ['ror-s2']);
  assert.doesNotMatch(read('assets/ror-law.js'), /fetch|XMLHttp|sendBeacon|localStorage|console|location/);
});
test('the English page, and a Korean page without the new script, keep their form', () => {
  const groups = (o) => page(o).modal().querySelectorAll('.ob-grp').length;
  const en = page({ lang: 'en' }), was = page({ lang: 'en', law: false });
  assert.equal(en.words(), was.words()); assert.equal(groups({ lang: 'en' }), en.I.T.s2Groups.length); assert.doesNotMatch(en.words(), /[가-힣]/);
  assert.equal(groups({ law: false }), 6); assert.equal(groups({ noMonth: true }), 6);
  const stored = { ...SALE, sellYm: 202612, tollYear: 0, carPrice: '3000' };
  for (const o of [{ law: false }, { noMonth: true }]) { const p = page({ ...o, s2: { credit: 700, visits: 3, ...stored } }); p.save(); assert.deepEqual(plain(p.I.state.s2), { credit: 700, ...stored }); }
  const names = read('assets/ror-onboard.js').match(/var LAW_KEYS='([^']*)'/)[1].split(' ');
  assert.deepEqual(names.sort(), C.FIELDS.slice().sort());
});
test('only the Korean page loads the script, just before the form', () => {
  const load = (f) => read(f).match(/data-load="([^"]*)"/)[1].split('|').map((s) => s.replace(/\?.*/, ''));
  const ko = load('ko/index.html'), at = ko.indexOf('/assets/ror-law.js');
  assert.ok(at > 0); assert.equal(ko[at + 1], '/assets/ror-onboard.js'); assert.ok(!load('index.html').includes('/assets/ror-law.js'));
});
