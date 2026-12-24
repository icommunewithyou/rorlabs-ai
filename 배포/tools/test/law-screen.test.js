/* Run: node --test tools/test/law-screen.test.js — the legal area screen: each rule change with its amount, day and law
   (docs/superpowers/specs/2026-12-23-법제도-지수-design.md §7). Real page scripts on a stand-in page; the engine is api/engine.js
   with the month and the names the browser core adds (web-src/ror-core.js). */
'use strict';
require('./law-pin.js').install();   /* the table the expected numbers were written for */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const LAW = require('../../api/law-data.js');
const C = require('../../api/law-calc.js');
const ENGINE = require('../../api/engine.js');
const U = require('../../site/assets/ror-law.js');
const ASK = require('../../site/assets/ror-ask.js');

const SITE = path.join(__dirname, '..', '..', 'site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const MONTH = '2027-01';
const S1 = { country: 'KR', age: 40, sex: 'm', occ: 0, house: 1, income: 363, health: 1, housing: 1, deposit: 0, hours: 2, sido: '부산광역시', sgg: '해운대구', assets: { dep: 1000, stock: 0, deriv: 0, coin: 0 } };
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 0, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };
const HOME = { homesHouse: 1, homesMine: 1, joint: 0, gongMine: 200000, gongLive: 200000, holdYears: 3, liveYears: 3 };   /* 종합부동산세 falls by 374,400원 */
const RETIRED = { age: 70, occ: 14 };
const info = (T) => ({ read: T.read, items: Object.fromEntries(T.items.map((i) => [i.id, { name: i.name, law: i.law, note: i.note }])), soon: plain(T.soon), maybe: plain(T.maybe) });

class El {
  constructor(tag) { Object.assign(this, { tag, children: [], className: '', own: '', html: false, attrs: {}, style: {}, on: {}, hidden: false, value: '', parent: null }); }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  insertBefore(c) { return this.appendChild(c); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null; }
  set innerHTML(h) { this.children = []; this.own = String(h); this.html = this.own !== ''; }
  get innerHTML() { return this.own; }
  set textContent(t) { this.children = []; this.own = String(t); this.html = false; }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(''); }
  get firstChild() { return this.children[0] || null; }
  get isConnected() { return this.tag === 'body' || !!(this.parent && this.parent.isConnected); }
  get classList() { const has = () => this.className.split(/\s+/); return { contains: (c) => has().includes(c), add: (c) => { this.className += ' ' + c; }, remove: (c) => { this.className = has().filter((x) => x !== c).join(' '); } }; }
  setAttribute(k, v) { this.attrs[k] = String(v); } removeAttribute(k) { delete this.attrs[k]; } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(k, f) { (this.on[k] = this.on[k] || []).push(f); }
  focus() { El.focused = this; } scrollIntoView() { El.seen = this; } click() { if (this.onclick) this.onclick(); }
  all() { return this.children.flatMap((c) => [c].concat(c.all())); }
  matches(s) { return s.split(',').some((x) => { const [, t, c] = x.trim().match(/^([a-z0-9]*)(?:\.([\w-]+))?/i); return (t || c) && (!t || t === this.tag) && (!c || this.classList.contains(c)); }); }
  closest(s) { return this.matches(s) ? this : this.parent && this.parent.closest(s); }
  querySelectorAll(s) { return this.all().filter((x) => x.matches(s)); } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
}
/* o: {lang, s1 (null: not answered), s2, month, law: false (no ror-law.js), table: the names shown, old: a saved model without them, hist, store, locked} */
function page(o) {
  o = o || {};
  const month = o.month || MONTH, body = new El('body'), head = new El('head'), store = { ...(o.store || {}) };
  const document = { documentElement: { lang: o.lang || 'ko' }, body, head, createElement: (t) => new El(t), createTextNode: (t) => { const n = new El('#text'); n.own = t; return n; },
    querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s), getElementById: (id) => body.all().find((x) => x.attrs.id === id) || null,
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, createTreeWalker: () => ({ nextNode: () => null }) };
  const dated = (s) => (o.old || s.asOf ? s : { ...s, asOf: month });   /* as in web-src/ror-core.js: the sample keeps its own month */
  const E = { ...ENGINE, month: () => month, lawInfo: () => (o.old ? null : info(o.table || LAW)), stage1: (s) => ENGINE.stage1(dated(s)), stage2: (a, b) => ENGINE.stage2(dated(a), b) };
  const win = { document, console, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    ROREngine: E, crypto: require('node:crypto').webcrypto, TextEncoder, TextDecoder, atob, btoa, NodeFilter: { SHOW_TEXT: 4 }, CustomEvent: class {}, history: { state: null, pushState() {}, back() {} }, location: { hash: '' }, navigator: {},
    fetch: () => Promise.reject(new Error('offline')), requestAnimationFrame() {}, setTimeout: () => 0, clearTimeout() {}, addEventListener() {} };
  win.window = win; win.self = win; vm.createContext(win);
  if (o.law !== false) vm.runInContext(read('assets/ror-law.js'), win);
  if (o.facts) vm.runInContext(read('assets/facts-data.js'), win);
  vm.runInContext(read('assets/ror-onboard.js'), win);
  vm.runInContext(read('assets/ror-risk.js'), win);
  const I = win.RORLabs._;
  if (o.hist) I.sealed = { get: (k) => (k === 'hist' ? o.hist : null) };
  if (o.locked) Object.assign(I.state, { locked: true, vault: { ct: 'x' } });
  else if (o.s1 !== null) { I.state.s1 = { ...S1, ...o.s1 }; I.state.s2 = o.s2 ? plain(o.s2) : null; I.hydrate(); }
  const open = () => { win.RORLabs.openRisk('M9'); return body.querySelector('.ob-m'); };
  const m = open();
  return { win, I, store, open, m, body, text: m.textContent, sec: m.querySelector('.lw-sec'), button: (words) => m.querySelectorAll('button').find((b) => b.textContent === words) };
}
/* section() on its own, with the smallest helper there is */
function alone(r, i) {
  const body = new El('div'), win = { document: { createElement: (t) => new El(t), head: new El('head') } };
  win.self = win; vm.createContext(win); vm.runInContext(read('assets/ror-law.js'), win);
  body.drawn = win.RORLawUI.section(body, r, i === undefined ? info(LAW) : i, { el: (t, c) => { const e = new El(t); e.className = c || ''; return e; }, won: (v) => v.toLocaleString('ko-KR') + '원', openForm() {} });
  return body;
}
const rows = (p) => p.m.querySelector('.lw-list').children.map((li) => li.textContent);
const steps = (p) => p.m.querySelector('.rk-steps').children.map((li) => li.textContent);
const asked = (p) => (p.m.querySelector('.lw-ask') ? p.m.querySelector('.lw-ask').children.map((li) => li.textContent) : []);
const STEP = '제도 변화로 달라지는 돈';
const fold = (p, words) => p.m.querySelectorAll('details').find((d) => d.querySelector('summary').textContent === words);
const coming = (p) => p.m.querySelectorAll('.lw-soon').slice(0, 2).flatMap((u) => u.children.map((li) => li.textContent));

/* ---- the changes that are counted ---- */
test('an employee sees the pension rate with its amount, day, law and note', () => {
  const p = page({ s1: { age: 58 } });
  assert.ok(p.text.includes('제도 변화로 앞으로 1년에 달라지는 돈')); assert.equal(p.m.querySelector('.lw-sum').textContent, '+108,900원');
  assert.equal(rows(p).length, 1);
  for (const w of ['국민연금 보험료', '9.5 → 10%', '2027-01-01', '+108,900원', '국민연금법', '나중에 받을 연금도 늘어요. 여기에는 낼 돈만 넣었어요.']) assert.ok(rows(p)[0].includes(w), w);
  assert.ok(p.text.includes('늘 있는 부담: 민사소송 · 교통 과태료(전국 평균)'));
  assert.ok(p.text.includes('세금 신고용 계산이 아니라 어림이에요. 자료를 확인한 날: ' + LAW.read));
  assert.ok(!p.text.includes('일부만 반영했어요') && !p.text.includes('0으로 넣었어요'), 'neither limited nor below zero');
});
test('a sale shows the increase, the whole tax and that the index holds only a part', () => {
  const p = page({ s2: SALE });
  assert.ok(p.text.includes('+45,905,000원')); assert.ok(p.text.includes('내야 할 세금 전체는 약 123,246,000원'));
  assert.ok(p.text.includes('금액이 커서 지수에는 일부만 반영했어요.')); assert.ok(!p.text.includes('줄어드는 돈이 더 커서'));
});
test('a total below zero has a minus sign and says that the index counts it as 0', () => {
  const p = page({ s2: HOME });
  assert.equal(p.m.querySelector('.lw-sum').textContent, '−265,500원'); assert.ok(p.text.includes('−374,400원'));
  assert.ok(p.text.includes('줄어드는 돈이 더 커서 지수에는 0으로 넣었어요.')); assert.ok(!p.text.includes('일부만 반영'));
});
test('nothing changes: one plain sentence, no amount', () => {
  const p = page({ s1: RETIRED });
  assert.ok(p.text.includes('앞으로 1년, 지금 답으로는 달라지는 돈이 없어요.'));
  assert.equal(p.m.querySelector('.lw-sum'), null); assert.equal(p.m.querySelector('.lw-list'), null);
});
test('an item of 0 won is not listed', () => {
  const b = alone({ stage: 1, law: { asOf: MONTH, sum: 0, used: 0, over: false, items: [{ id: 'nps', won: 0, day: '2027-01-01', change: 'x' }], missing: [], past: [] } });
  assert.ok(b.textContent.includes('달라지는 돈이 없어요.')); assert.ok(!b.textContent.includes('국민연금'));
});
test('changes still to come are named with their state and are in neither the list nor the total', () => {
  const p = page({ s1: { age: 58 } });
  assert.ok(p.text.includes('다가오는 변화 (아직 지수에 없어요)')); assert.equal(p.I.cur().law.items.reduce((a, x) => a + x.won, 0), 108900);
  for (const s of LAW.soon) { for (const k of ['name', 'state', 'when']) assert.ok(p.text.includes(s[k]), s[k]); assert.ok(!rows(p).some((x) => x.includes(s.name))); }
});
test('changes for some people only are folded away in a details element', () => {
  const d = fold(page(), '해당되면 달라지는 변화');
  assert.equal(d.querySelector('summary').textContent, '해당되면 달라지는 변화'); assert.ok(!d.open && !('open' in d.attrs));
  for (const s of LAW.maybe) assert.ok(d.textContent.includes(s.name) && d.textContent.includes(s.who), s.name);
});
test('someone who does not drive is not told of traffic fines as a burden', () => {
  const p = page({ s2: { carYears: 4 } });
  assert.ok(p.text.includes('늘 있는 부담: 민사소송')); assert.ok(!p.text.includes('교통 과태료(전국 평균)'));
  assert.ok(steps(p).some((x) => x.includes('운전하지 않아 교통 과태료를 뺐어요')));
});
test('what the table holds goes in as text, never as markup', () => {
  const T = plain(LAW); T.read = '<b>날</b>';
  for (const i of T.items) { i.name = '<b>' + i.name; i.law = '<i>' + i.law; i.note = '<u>' + i.note; }
  for (const s of T.soon.concat(T.maybe)) for (const k in s) s[k] = '<em>' + s[k];
  const p = page({ table: T });
  for (const w of ['<b>국민연금 보험료', '<i>국민연금법', '<u>나중에', '<em>고용보험료율', '<b>날</b>']) assert.ok(p.sec.textContent.includes(w), w);
  assert.deepEqual(p.sec.all().filter((x) => x.html), []);
  const r = ENGINE.stage1({ ...S1, asOf: MONTH }); r.law.items[0].change = '<s>x</s>';
  const b = alone(r); assert.ok(b.textContent.includes('<s>x</s>')); assert.deepEqual(b.all().filter((x) => x.html), []);
});
test('headings come in order under the title', () => {
  const p = page({ s2: SALE });
  assert.equal(p.m.querySelectorAll('h3').length, 1); assert.ok(p.sec.querySelectorAll('h4').length >= 3); assert.equal(p.sec.querySelectorAll('h1,h2,h3,h5,h6').length, 0);
});

test('a car says which tax its amount is, a home its whole tax', () => {
  const car = { carKind: 2, carYm: 202703, carPrice: 3000 }, p = page({ s2: car }), row = rows(p).find((x) => x.startsWith('자동차 개별소비세'));
  assert.ok(row.includes('개별소비세와 거기에 붙는 세금은 약 1,482,890원'), row); assert.ok(!p.text.includes('내야 할 세금 전체'));
  const both = rows(page({ s2: { ...SALE, ...car } }));
  assert.ok(both.find((x) => x.startsWith('집 팔 때')).includes('내야 할 세금 전체는 약 123,246,000원')); assert.ok(both.find((x) => x.startsWith('자동차')).includes('거기에 붙는 세금은 약'));
});
test('a plan answered in full that no rule changes is said to change nothing, one not asked about is not', () => {
  const HOUSE = '양도소득세: 제도 때문에 달라지는 돈은 없어요', CAR = '자동차 개별소비세: 제도 때문에 달라지는 돈은 없어요';
  const one = { homesHouse: 1, homesMine: 1, joint: 0, gongMine: 60000, gongLive: 60000, holdYears: 5, liveYears: 5, sellYm: 202704, sellPrice: 90000, sellGain: 20000 }, car = { carKind: 3, carYm: 202703, carPrice: 3000 };
  const says = (o) => { const p = page(o); return [p.text.includes(HOUSE), p.text.includes(CAR)]; };
  assert.deepEqual(says({ s2: { ...one, ...car } }), [true, true]);
  assert.deepEqual(says({ s2: one }), [true, false]); assert.deepEqual(says({ s2: car }), [false, true]);
  assert.deepEqual(says({}), [false, false], 'not asked');
  assert.deepEqual(says({ s2: { ...one, sellYm: 0, carKind: 0 } }), [false, false], 'no plan');
  assert.deepEqual(says({ s2: { ...one, sellGain: undefined, ...car, carPrice: undefined } }), [false, false], 'an answer is missing');
  assert.deepEqual(says({ month: '2027-06', s2: { ...one, ...car } }), [false, false], 'passed');
  assert.deepEqual(says({ s2: { ...SALE, carKind: 2, carYm: 202703, carPrice: 3000 } }), [false, false], 'counted with an amount');
  assert.ok(page({ s1: RETIRED, s2: one }).text.includes('앞으로 1년, 지금 답으로는 달라지는 돈이 없어요.'));
});
test('three changes to come are seen, the rest is folded in the order of the table', () => {
  const p = page(), d = fold(p, '나머지 ' + (LAW.soon.length - 3) + '개 보기');
  assert.ok(d && !d.open && !('open' in d.attrs)); assert.equal(p.m.querySelector('.lw-soon').children.length, 3); assert.equal(d.querySelector('ul').children.length, LAW.soon.length - 3);
  coming(p).forEach((x, i) => assert.ok(x.startsWith(LAW.soon[i].name), x));
  const T = plain(LAW); T.soon = T.soon.slice(0, 3); assert.ok(!page({ table: T }).text.includes('나머지'));
});
test('a day to come that has passed is not shown as one', () => {
  const GONE = '예정일이 지났어요. 확정되면 넣어요.', T = plain(LAW), when = ['시행일 미정', '2027-04-14', '2027-01-31까지 인하', '2027-01-01 예정', '2027년 4월 예정', '2027년', '2027년 12월 예정'];
  T.soon = when.map((w, i) => ({ name: '변화' + i, state: '확정 전이에요', when: w }));
  const gone = (month) => coming(page({ table: T, month })).map((x, i) => { assert.notEqual(x.includes(GONE), x.includes(when[i]), x); return x.includes(GONE) ? i : -1; }).filter((i) => i >= 0);
  assert.deepEqual(gone('2027-01'), []); assert.deepEqual(gone('2027-02'), [2, 3]); assert.deepEqual(gone('2027-04'), [2, 3]); assert.deepEqual(gone('2027-05'), [1, 2, 3, 4]);
});
test('a year with no month has passed once a later year has begun', () => {
  const T = plain(LAW); T.soon = [{ name: '변화', state: '확정 전이에요', when: '2027년' }];
  const text = (month) => coming(page({ table: T, month }))[0];
  assert.ok(text('2027-12').includes('2027년') && !text('2027-12').includes('예정일이 지났어요'), text('2027-12'));
  assert.ok(text('2028-01').includes('예정일이 지났어요. 확정되면 넣어요.') && !text('2028-01').includes('2027년'), text('2028-01'));
});
test('a passed day does not say twice that it waits for confirmation', () => {
  const T = plain(LAW); T.soon = [{ name: '변화', state: '대신 줄 지원금이 확정되면 함께 넣어요', when: '2027-01-01' }];
  const text = coming(page({ table: T, month: '2027-02' }))[0];
  assert.ok(text.endsWith('대신 줄 지원금이 확정되면 함께 넣어요 · 예정일이 지났어요.'), text);
});
test('the two folded lists share one line', () => {
  const p = page();
  assert.match(read('assets/ror-law.js'), /\.lw-more\+\.lw-more\{margin-top:0;border-top:0\}/);
  const list = p.sec.children, i = list.indexOf(fold(p, '나머지 ' + (LAW.soon.length - 3) + '개 보기'));
  assert.ok(list[i + 1] === fold(p, '해당되면 달라지는 변화'), 'they are neighbours, so the rule applies');
});
test('one-time taxes are said to be in the next 12 months only', () => {
  const future = read('assets/ror-future.js'), ask = read('assets/ror-ask.js');
  for (const src of [future, ask]) {
    assert.ok(src.includes('집을 팔거나 차를 살 때 내는 세금은 앞으로 1년에만 넣었어요.'));
    assert.ok(src.includes('The tax on selling a home or buying a car is counted in the next 12 months only.'));
    assert.doesNotMatch(src, /올해에만|this year only/);
  }
});
test('the list of what a second-stage result used names the rules when they moved it', async () => {
  const used = async (s2) => { const p = page({ s2 }), m = p.body.appendChild(p.I.el('div', '')); m.appendChild(p.I.el('div', 'ob-body')); p.I.computeStage2(m); await new Promise((r) => setTimeout(r, 20)); return m.textContent; };
  const NONE = '입력한 값 가운데 통계로 반영된 항목이 아직 없어요.', RULES = '제도 변화 · 2단계 답을 넣어 세금·보험료 규칙으로 다시 계산했어요', FROM = '국가법령정보센터 ' + LAW.read.slice(0, 4);
  const sale = await used(SALE), none = await used({ tollYear: 0 });
  assert.ok(sale.includes(RULES), sale); assert.ok(sale.includes(FROM)); assert.ok(!sale.includes(NONE));
  assert.ok(none.includes(NONE), none); assert.ok(!none.includes(RULES));
});

/* ---- what an answer would add ---- */
test('the items that wait for an answer are named, with what to answer and one button', () => {
  const p = page();
  assert.ok(p.text.includes('답하면 계산되는 변화'));
  assert.deepEqual(asked(p).map((x) => LAW.items.find((i) => x.startsWith(i.name)).id), plain(p.I.cur().law.missing));
  assert.ok(asked(p).every((x) => LAW.items.some((i) => x.startsWith(i.name) && x.length > i.name.length)), 'each says what to answer');
  p.button('2단계에서 답하기').click();
  assert.ok(p.body.querySelector('.ob-m').textContent.includes('우리 세대가 가진 집은 몇 채예요?'));
  assert.equal(El.focused.attrs.id, 'lw-homesHouse'); assert.equal(El.seen.attrs['aria-label'], '집');
});
test('with some answers given, the question that is left is the one named and opened', () => {
  const p = page({ s2: { ...SALE, sellAdj: 2 } });
  assert.ok(asked(p).some((x) => x.startsWith('집 팔 때 양도소득세') && x.includes('조정대상지역이에요?') && x.includes('모름')), asked(p).join('\n'));
  p.button('2단계에서 답하기').click(); assert.equal(El.focused.attrs.id, 'lw-sellAdj');
  const q = page({ s2: { ...SALE, sellGain: 130000 } });
  assert.ok(asked(q).some((x) => x.includes('차익이 매도가보다 커요. 확인해 주세요.')));
});
test('a month that has passed is asked for again', () => {
  const p = page({ month: '2027-06', s2: { ...SALE, carKind: 1, carYm: 202703, carPrice: 3000 } });
  assert.deepEqual(asked(p).filter((x) => x.includes('고른 달이 지났어요. 다시 골라 주세요.')).map((x) => x.slice(0, 3)), ['집 팔', '자동차']);
  p.button('2단계에서 답하기').click(); assert.equal(El.focused.attrs.id, 'lw-sellYm');
});
test('two homes of the same share and an early sale: the form\'s own sentence, no invitation', () => {
  const same = { ...SALE, gongLive: 100000, sellGong: 100000 }, p = page({ s2: same });
  assert.ok(p.I.cur().law.missing.includes('jbt'));
  assert.ok(p.text.includes('두 집의 내 몫이 같아서 어느 집이 남는지 알 수 없어요. 이 경우 종부세는 계산하지 않아요.'));
  assert.ok(!asked(p).some((x) => x.startsWith('종합부동산세')));
  const all = page({ s2: { ...same, tollYear: 0, carKind: 0, cardYear: 0, transitYear: 0 } });
  assert.deepEqual(plain(all.I.cur().law.missing), ['jbt']); assert.equal(all.button('2단계에서 답하기'), undefined); assert.ok(!all.text.includes('답하면 계산되는 변화'));
});
/* every item that is missing leads, question by question, to an amount: never to a question that is hidden or does not matter */
test('answering what is named completes each item', () => {
  let state = 7;
  const rnd = () => { state = state + 0x6D2B79F5 | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const good = (a) => ({ homesHouse: 2, homesMine: Math.min(2, a.homesHouse), joint: 0, gongMine: 200000, gongLive: a.homesMine === 1 ? a.gongMine : 0, holdYears: 25, liveYears: 0, sellYm: 202705, sellPrice: 140000, sellGain: 30000,
    sellShare: 100, sellGong: a.homesMine === 1 ? a.gongMine : a.gongLive > 0 ? (a.gongMine - a.gongLive) / (a.homesMine - 1) : a.gongMine * .3, sellAdj: 1, sellKind: 0, tollYear: 0, carKind: 1, carYm: 202703, carPrice: 3000, rentMonth: 50, cardYear: 100, transitYear: 10, pensionKind: 0 });
  const values = { homesHouse: [0, 1, 2, 3], homesMine: [0, 1, 2, 3], joint: [0, 1], gongMine: [0, 90000, 200000], gongLive: [0, 90000, 200000], holdYears: [1, 10], liveYears: [0, 5, 20], sellYm: [0, 202612, 202703, 202705, 202709], sellPrice: [120000],
    sellGain: [30000, 130000], sellShare: [50, 0, 120], sellGong: [0, 50000, 90000, 250000], sellAdj: [0, 1, 2], sellKind: [0, 1, 2, 3], tollYear: [0, 10], carKind: [0, 1, 5], carYm: [202612, 202706], carPrice: [3000], rentMonth: [0, 50], cardYear: [100], transitYear: [10], pensionKind: [0, 3] };
  let walked = 0;
  for (let n = 0; n < 3000; n++) {
    const s1 = { ...S1, occ: pick([0, 8, 9, 14]), age: pick([30, 65]) }; let a = {};
    for (const f of C.FIELDS) if (rnd() < .6) a = { ...a, [f]: pick(values[f]) };
    const missing = (x) => C.compute(LAW, { age: s1.age, occ: s1.occ, monthly: 3630000, sido: s1.sido, a: x }, MONTH).missing;
    for (const id of missing(a)) {
      let x = a, same = false;
      for (let i = 0; i < 12 && missing(x).includes(id); i++) {
        const need = U.need(id, x, s1, MONTH);
        assert.ok(need, id + ' ' + JSON.stringify(x));
        if (need.same) { same = true; break; }
        assert.ok(U.shows(need.field, x, s1, MONTH), need.field + ' is hidden');
        if (need.field === 'sellGong' && x.gongMine === 0) x = { ...x, gongMine: 200000 };   /* no part of nothing: the form says so at the field */
        x = { ...x, [need.field]: good(x)[need.field] };
      }
      if (same) continue;
      assert.ok(!missing(x).includes(id), id + ' never completes: ' + JSON.stringify([a, x])); walked++;
    }
  }
  assert.ok(walked > 3000, String(walked));
});

/* ---- without the table, without the file, locked, English ---- */
test('a saved model without the law table shows the screen as it was', () => {
  const p = page({ old: true, s2: SALE });
  assert.equal(p.sec, null); assert.ok(p.text.includes('법·제도 지수')); assert.ok(p.text.includes('자료')); assert.ok(!p.text.includes('제도 변화로'));
  const q = page({ s1: { age: 58 } }); delete q.I.cur().law;
  assert.equal(q.open().querySelector('.lw-sec'), null);
  assert.equal(alone({ stage: 1 }).drawn, false); assert.equal(alone(ENGINE.stage1({ ...S1, asOf: MONTH }), null).drawn, false);
});
test('without ror-law.js the screen works and names the step', () => {
  const p = page({ law: false, s2: SALE });
  assert.equal(p.sec, null); assert.ok(steps(p).some((x) => x.includes(STEP)));
});
/* ---- before any answer, or locked: the sample person's changes, said to be the sample's ---- */
const WHO = '서울 서초구, 40세, 사무·관리, 월 소득 363만 원';
test('locked, or with no answers yet, the rule changes of the sample person are listed and said to be theirs', () => {
  for (const o of [{ locked: true }, { s1: null }]) {
    const p = page(o);
    assert.ok(p.sec, 'the section is there'); assert.equal(p.sec.children[0].textContent, '예시 인물(' + WHO + ')로 계산한 금액이에요. 2027년 1월부터 1년을 셌어요.');
    assert.equal(p.m.querySelector('.lw-sum').textContent, '+114,660원');
    assert.equal(rows(p).length, 2); assert.ok(rows(p)[0].includes('국민연금 보험료')); assert.ok(rows(p)[1].includes('서울 하수도 요금'));
    assert.ok(p.text.includes('늘 있는 부담: 민사소송 · 교통 과태료(전국 평균)'));
    for (const x of LAW.soon.concat(LAW.maybe)) assert.ok(p.text.includes(x.name), x.name);
    assert.ok(p.text.indexOf('제도 변화로 앞으로') < p.text.indexOf('이 %는 이렇게 나왔어요'), 'first on the screen');
  }
  assert.ok(page({ locked: true }).text.includes('내 정보가 잠겨 있어요'));
});
test('the sample names what more answers would count, with no button to a form that is not open yet', () => {
  for (const o of [{ locked: true }, { s1: null }]) {
    const p = page(o);
    for (const id of p.I.cur().law.missing) assert.ok(asked(p).some((x) => x.startsWith(LAW.items.find((i) => i.id === id).name)), id);
    assert.equal(p.button('2단계에서 답하기'), undefined);
  }
  assert.ok(page().button('2단계에서 답하기'));
});
test('the sample is counted for its own month, but a day to come is judged by today', () => {
  const p = page({ s1: null, month: '2027-07' }), li = (w) => coming(p).find((x) => x.includes(w));
  assert.equal(p.m.querySelector('.lw-sum').textContent, '+114,660원');
  assert.ok(li('상습 교통위반 과태료 더 물리기').includes('예정일이 지났어요'));
  assert.ok(!li('상습 교통위반 과태료 더 물리기').includes('2027-06-03'));
});
test('the sample does not use up the notice for those with an older result', () => {
  const hist = [{ d: '2026-12-01', v: 100, m: {}, st: 1, ver: '3.3.0', fp: 'a' }], p = page({ s1: null, hist });
  assert.ok(!p.text.includes('위험이 커진 게 아니라')); assert.ok(!('ror-law-seen' in p.store));
});
test('the sample is said to be a person, not everyone\'s starting point, in every area', () => {
  const p = page({ s1: null });
  for (const k of ['M1', 'M4', 'M9']) {
    p.win.RORLabs.openRisk(k); const t = p.body.querySelectorAll('.ob-m').at(-1).textContent;
    assert.ok(t.includes('예시 인물(' + WHO + ')로 계산했어요'), k); assert.ok(!t.includes('모든 사람의 출발점'), k);
  }
});
test('the legal area says what each question does there, the second-stage ones too', () => {
  const p = page({ s1: null }), li = p.m.querySelectorAll('.rk-src')[0].children.map((x) => x.textContent);
  assert.deepEqual(li, ['사는 곳 (관할 법원의 소송 건수, 서울은 하수도 요금)', '나이 (국민연금을 내는 나이)', '하는 일 (연금과 건강보험을 내는 방식)', '월 소득 (보험료)', '2단계 답 (집, 집을 팔 계획, 차, 연말정산, 연금)']);
  for (const o of [{ old: true }, { law: false }]) { const q = page({ s1: null, ...o }); assert.equal(q.sec, null); assert.ok(q.text.includes('지역 통계') && !q.text.includes('2단계 답 ('), 'nothing is told of changes that are not counted'); }
  p.win.RORLabs.openRisk('M7'); assert.ok(p.body.querySelectorAll('.ob-m').at(-1).textContent.includes('지역 통계'), 'other areas keep their words');
});
test('traffic fines are told next to lawsuits, before them, with the amount of the table', () => {
  const F = require('../../site/assets/facts-data.js'), CAL = require('../../api/calib-data.js');
  assert.equal(F.fines.won, LAW.base.fines.won); assert.equal(F.fines.year, LAW.base.fines.year); assert.equal(F.fines.org, LAW.base.fines.org);
  assert.equal(F.court.regional, undefined, 'the table by court stays with the calculation');
  assert.equal(F.fines.perAdult, Math.round(LAW.base.fines.won / CAL.meta.adults));
  for (const o of [{ s1: null }, {}]) {
    const t = page({ ...o, facts: true }).text;
    assert.ok(t.includes('교통 과태료는 얼마나 될까'));
    assert.ok(t.includes('2025년에 매긴 교통 과태료와 범칙금은 1조 3,136억 원이에요. 어른 한 사람 몫으로 나누면 1년에 약 28,700원이에요.'), t);
    assert.ok(t.includes('경찰청 자료를 인용한 보도의 값이고, 회사 차에 매긴 돈도 섞여 있어요.'));
    assert.ok(t.indexOf('교통 과태료는 얼마나') < t.indexOf('소송은 얼마나 흔할까'));
  }
  assert.ok(!/traffic fines/i.test(page({ lang: 'en', law: false, s1: null, facts: true }).text));
});
test('the English page has the two step names, and nothing else is new', () => {
  const p = page({ lang: 'en', law: false, s2: { ...SALE, carYears: 4 } });
  assert.equal(p.sec, null); assert.ok(steps(p).some((x) => x.includes('Rule changes over the next year'))); assert.ok(steps(p).some((x) => x.includes('No traffic fines: you do not drive')));
  assert.deepEqual(page({ lang: 'en', law: false, s1: null }).m.querySelector('.rk-src').children.map((x) => x.textContent), ['Where you live (government area statistics)']);
});

/* ---- the record of steps ---- */
const RAW = /(^|[^\w가-힣])(law2?|noFines)([^\w가-힣]|$)/;
test('no list or label shows the key of a step', () => {
  for (const lang of ['ko', 'en']) for (const s2 of [null, SALE, HOME, { carYears: 4 }, { ...HOME, carYears: 4 }]) {
    const p = page({ lang, law: lang === 'ko', s2 }), r = p.I.cur();
    assert.doesNotMatch(p.text, RAW);
    for (const s of r.trace.M9.concat((r.trace2 || {}).M9 || [])) assert.doesNotMatch(p.win.RORLabs.stepLabel(s), RAW);
  }
});
test('a law step that moved nothing is not a line', () => {
  const p = page({ s2: SALE }), r = p.I.cur(); r.trace.M9.find((s) => s.f === 'law').v = 0; r.trace2.M9.find((s) => s.f === 'law2').v = 0;
  assert.ok(!p.open().querySelector('.rk-steps').textContent.includes(STEP));
  assert.ok(!steps(page({ s1: RETIRED })).join().includes(STEP));
});
test('the second line of the same name says that it is the difference to the first stage', () => {
  const two = steps(page({ s2: SALE })).filter((x) => x.includes(STEP));
  assert.equal(two.length, 2); assert.ok(two[1].includes('1단계에서 넣은 금액과 달라진 만큼이에요.')); assert.ok(!two[0].includes('달라진 만큼'));
});
test('over the limit the step shows what it did to the index, not what it would have', () => {
  const p = page({ s2: SALE }), r = p.I.cur(), first = r.trace.M9.reduce((a, s) => a + s.v, 0), pct = Math.round((Math.pow(2, first / 100) - 1) * 100);
  assert.equal(r.m.M9, 0); assert.ok(steps(p).some((x) => x.includes('손해 +' + pct + '%')), steps(p).join('\n'));
});
test('Ask gives the rule changes as one reason, limited like the index', () => {
  const r = ENGINE.stage2({ ...S1, asOf: MONTH }, SALE), up = ASK.drivers(r, 'M9', 'up', 5).filter((s) => /^law/.test(s.f));
  assert.deepEqual(up.map((s) => s.f), ['law']);
  const rest = r.trace.M9.filter((s) => s.f !== 'law').reduce((a, s) => a + s.v, 0);
  assert.equal(up[0].pct, Math.round((Math.pow(2, rest / 100) - 1) * 100));
  const home = ENGINE.stage2({ ...S1, asOf: MONTH }, HOME);
  assert.deepEqual(['up', 'down'].flatMap((d) => ASK.drivers(home, 'M9', d, 5)).filter((s) => /^law/.test(s.f)), [], 'added in stage 1, taken back in stage 2');
});

/* ---- the notice, once ---- */
test('the wider calculation is explained once, to those with an older result on this device', () => {
  const day = (ver) => ({ d: '2026-12-01', v: 100, m: {}, st: 1, ver, fp: 'a' }), words = '위험이 커진 게 아니라 세금·보험료·과태료까지 계산하게 됐어요.';
  assert.equal(U.widened([day('3.3.0'), day('3.4.0')], null), true); assert.equal(U.widened([day('3.3.0')], true), false);
  for (const h of [null, [], [day('3.4.0')], [day('3.4.0'), day('3.5.0')], [day('3.10.0')], [day('')], [{}]]) assert.equal(U.widened(h, null), false, JSON.stringify(h));
  const p = page({ hist: [day('3.3.0'), day('3.4.0')] });
  assert.ok(p.text.includes(words)); assert.equal(p.store['ror-law-seen'], 'true'); assert.ok(!p.open().textContent.includes(words));
  const fresh = page({ hist: [day('3.4.0')] }); assert.ok(!fresh.text.includes(words)); assert.ok(!('ror-law-seen' in fresh.store));
  assert.ok(!('ror-law-seen' in page({ hist: [day('3.3.0')], locked: true }).store), 'not shown, so not seen');
  assert.match(read('assets/ror-onboard.js'), /\['ror-vault'[^\]]*'ror-law-seen'/, 'deleting everything takes it too');
});
