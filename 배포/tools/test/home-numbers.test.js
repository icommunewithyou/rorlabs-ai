'use strict';
/* The numbers on the home page, read off the real page with the real scripts run in it (real-page.js): the visitor's own
   everywhere once there is a result, one and the same sample before that, whatever the month, the engine or a saved model. */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./real-page.js');
const E = require('../../api/engine.js');
const { RANK_MONTH } = require('../scale/population.js');

const DAYS = [['2026-12-24T03:00:00Z', '2026-12'], ['2027-01-15T03:00:00Z', '2027-01']];
const KR = { sido: '부산광역시', sgg: '해운대구', age: 58, sex: 'm', occ: 0, hours: 2, house: 1, income: 363, health: 1, housing: 0, country: 'KR', assets: { dep: 1000 } };
const US = { age: 61, sex: 'f', occ: 0, house: 1, income: 3000, health: 2, housing: 1, country: 'US', fx: 1, assets: { dep: 500, stock: 0, deriv: 0, coin: 0 } };
/* a home sold in the next 12 months: a large amount in the legal area */
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 0, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };
const KO = 'ko/index.html', EN = 'index.html';

/* what the page must say for a result, written here in the page's own words */
function words(page, r, I) {
  const ko = page === KO, n = (x) => String(Math.round(x)), idx = n(r.idx), pct = (Math.round(r.idx / 12 * 10) / 10).toFixed(1) + '%';
  const big = Number(r.el.toPrecision(3)).toLocaleString('en-US'), el = (ko ? '₩' : '$') + big, rank = I.rankOf(r.idx).toLocaleString('en-US');
  return { idx, pct, el, rank, range: n(r.idxLo) + '~' + n(r.idxHi), grade: I.T.grades[r.grade], best: I.T.mods[r.best], top: I.T.mods[r.top[0]], subj: idx + (/[2459]$/.test(idx) ? '가' : '이') };
}
/* the circle, the result card, the sentence below the circle and the share card: whole sentences, nothing left out */
function shows(p, page, w) {
  const has = (sel, s) => assert.ok(p.text(sel).includes(s), sel + ': "' + p.text(sel) + '" should say "' + s + '"');
  if (page === KO) {
    assert.equal(p.text('.score .num'), w.idx); has('.score .inc', `연소득의 ${w.pct} 손실위험`); has('.score .rank', `안전 순위 ${w.rank}위 / 1만 명`);
    assert.equal(p.text('.t-score .big'), w.el);
    assert.equal(p.text('.t-score .band'), `연소득의 ${w.pct} 손실위험 · 위험 지수 ${w.idx} ${w.grade} · 안전 순위 ${w.rank}위 / 1만 명 · 오차 범위 ${w.range}`);
    assert.equal(p.text('.t-score .foot'), `숫자를 누르면 지수 ${w.subj} 나온 이유를 보여 드려요`);
    has('#shareCard', `${w.idx} ${w.grade} · 100 = 연소득의 8.3% · 낮을수록 안전 1년에 예상되는 손해 ${w.el} 가장 안전${w.best}손보는 중${w.top}안전 순위${w.rank}위`);
    has('.hero .lead', `지수 ${w.idx}${/[2459]$/.test(w.idx) ? '면' : '이면'} 연소득의 ${w.pct}를`);   /* 96이면, 104면 */
  } else {
    assert.equal(p.text('.score .num'), w.idx); has('.score .inc', `${w.pct} of yearly income at risk`); has('.score .rank', `Safety rank ${w.rank} of 10,000`);
    assert.equal(p.text('.t-score .big'), w.el);
    assert.equal(p.text('.t-score .band'), `${w.pct} of yearly income at risk · index ${w.idx} ${w.grade} · safety rank ${w.rank} of 10,000 · range ${w.range}`);
    assert.equal(p.text('.t-score .foot'), `Tap the number to see why the index is ${w.idx}`);
    has('#shareCard', `${w.idx} ${w.grade} · 100 = 8.3% of yearly income · lower is safer About ${w.el} a year Safest${w.best}Working on${w.top}Safety rank${w.rank}`);
    has('.hero .lead', `An index of ${w.idx} means ${w.pct} of your yearly income`);
  }
}
/* everything a visitor reads or hears in the first screen, the result card and the share card */
const heard = (p) => ['.hero', '.t-score', '#shareCard'].map((s) => p.text(s)).join(' ') + ' ' + p.doc.querySelector('.t-score svg').getAttribute('aria-label');
const number = (s) => new RegExp('(?<![\\d.,~])' + s.replace(/[.$]/g, '\\$&') + '(?![\\d,~]|\\.\\d)');
function sampleIn(p, sample, mine) {
  const t = heard(p); return ['idx', 'pct', 'el', 'rank', 'range'].filter((k) => sample[k] !== mine[k] && number(sample[k]).test(t)).map((k) => k + ' ' + sample[k]);
}

/* the visitors of each page */
const PEOPLE = [
  ['first questions', KO, { 'ror-s1': KR }, (m) => E.stage1({ ...KR, asOf: m })],
  ['a large amount in the legal area', KO, { 'ror-s1': KR, 'ror-s2': SALE }, (m) => E.stage2({ ...KR, asOf: m }, SALE)],
  ['an answer from the U.S.', EN, { 'ror-s1': US }, () => E.stage1(US)],
  ['an answer from the U.S. with records', EN, { 'ror-s1': US, 'ror-s2': { creditScore: 610, loanBalance: 90000, monthlyRepay: 900 } }, () => E.stage2(US, { creditScore: 610, loanBalance: 90000, monthlyRepay: 900 })],
];
for (const [at, month] of DAYS) {
  for (const [who, page, store, result] of PEOPLE) test(`${month} · ${page} · ${who}: every number is the visitor's own`, async () => {
    const empty = await P.open({ page, at }), sample = words(page, empty.win.RORLabs._.cur(), empty.win.RORLabs._);
    const p = await P.open({ page, at, store }), r = result(month), mine = words(page, r, p.win.RORLabs._);
    assert.notEqual(mine.idx, sample.idx); assert.notEqual(mine.rank, sample.rank); assert.notEqual(mine.range, sample.range);
    shows(p, page, mine);
    assert.deepEqual(sampleIn(p, sample, mine), [], 'a number of the sample is left');
    assert.equal(p.doc.querySelector('.score .smp').hidden, true);
  });
  for (const page of [KO, EN]) test(`${month} · ${page} · nobody has answered: circle, card and share card show one sample, the one in the page`, async () => {
    const before = P.read(page), p = await P.open({ page, at }), I = p.win.RORLabs._, w = words(page, I.cur(), I);
    assert.equal(I.cur().stage, 0);
    shows(p, page, w); shows(before, page, w);
    assert.equal(p.text('.score .smp'), page === KO ? '샘플' : 'sample');
  });
}

test('the large amount moves the result far from the sample', async () => {
  assert.ok(E.stage2({ ...KR, asOf: '2026-12' }, SALE).idx - E.stage1({ ...KR, asOf: '2026-12' }).idx > 5);
});

test('the sample is counted for the month of the rank table, and the later years start from the same person', async () => {
  const p = await P.open({ page: KO, at: DAYS[0][0] }), I = p.win.RORLabs._;
  assert.equal(I.exampleAnswers().asOf, RANK_MONTH);
  assert.equal(I.cur().law.asOf, RANK_MONTH);
  const us = await P.open({ page: EN, at: DAYS[0][0] });
  assert.equal(us.win.RORLabs._.exampleAnswers().asOf, undefined, 'the U.S. sample has no Korean month');
});

/* a model saved before the legal table: no rules, one set of weights. The device uses it while the server cannot be reached */
function older() {
  const b = { ...P.MODEL._bundle() }; delete b.RORLaw;
  const c = JSON.parse(JSON.stringify(b.RORCalib)); c.W = c.meta.us.W; c.meta.F = c.meta.us.F; delete c.meta.us; c.W = { ...c.W, M1: c.W.M1 + 0.05, M4: c.W.M4 - 0.05 }; b.RORCalib = c;
  return { ...P.seal(b), at: Date.parse(DAYS[0][0]) };
}
for (const [page, s1] of [[KO, KR], [EN, US]]) test(`${page} · a saved older model gives other values: they stand everywhere`, async () => {
  const at = DAYS[0][0], fresh = await P.open({ page, at }), now = fresh.win.RORLabs._.cur();
  const empty = await P.open({ page, at, payload: null, store: { 'ror-m': older() } }), I = empty.win.RORLabs._, sample = words(page, I.cur(), I);
  assert.notEqual(Math.round(I.cur().idx * 10), Math.round(now.idx * 10), 'this model does give the sample another index');
  shows(empty, page, sample);
  const p = await P.open({ page, at, payload: null, store: { 'ror-m': older(), 'ror-s1': s1 } }), mine = words(page, p.win.RORLabs._.cur(), p.win.RORLabs._);
  shows(p, page, mine); assert.deepEqual(sampleIn(p, sample, mine), []);
});

for (const page of [KO, EN]) test(`${page} · one result after another: the words around the numbers stay`, async () => {
  const p = await P.open({ page, at: DAYS[0][0] }), I = p.win.RORLabs._, base = I.cur();
  const as = (idx, lo, hi, grade, el) => ({ ...base, stage: 1, idx, idxLo: lo, idxHi: hi, grade, el });
  /* 100 and 8.3% are in "100 = 8.3% of yearly income" too */
  for (const r of [as(100, 90, 110, 'watch', 5000), as(55, 44, 66, 'safe', 2750), as(12, 10, 100, 'safe+', 100), as(203, 150, 260, 'risk+', 9100)]) { I.applyToPage(r); shows(p, page, words(page, r, I)); }
  /* and after the answers were locked away and opened again */
  p.win.RORLabs.lock(); const r = as(64, 50, 80, 'ok', 3200); I.applyToPage(r); shows(p, page, words(page, r, I));
});

test('the window with the share card has the visitor\'s numbers, also on a page without the card', async () => {
  for (const edit of [undefined, (h) => h.replace('id="shareCard"', 'id="noCard"')]) {
    const p = await P.open({ page: KO, at: DAYS[0][0], store: { 'ror-s1': KR }, ...(edit ? { edit } : {}) }), I = p.win.RORLabs._, w = words(KO, I.cur(), I);
    p.win.RORLabs.openShare();
    const bare = (x) => x.replace(/\s+/g, ''), t = bare(p.text('.ob-share .card-share'));
    for (const x of [w.idx + w.grade, '가장 안전' + w.best, '손보는 중' + w.top, '안전 순위' + w.rank + '위']) assert.ok(t.includes(bare(x)), t + ' should say ' + x);
  }
});

test('nothing on the page is found by looking for the sample\'s numbers', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../site/assets/ror-onboard.js'), 'utf8');
  assert.doesNotMatch(src, /swapText|createTreeWalker/);
});
