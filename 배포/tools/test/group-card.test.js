'use strict';
/* The 그룹 동향 card: real figures of the group chosen by life stage, 시·도 and job group once 50 people are in it, and
   until then a line that says when it opens. Pure functions, then the real page (real-page.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./real-page.js');
const G = require('../../site/assets/ror-group.js');

const PAGE = 'ko/index.html', AT = '2026-12-25T03:00:00Z';
const SCRIPTS = ['ror-law.js', 'ror-sealed.js', 'ror-onboard.js', 'ror-group.js'];
const ME = { sido: '부산광역시', sgg: '해운대구', age: 58, sex: 'm', occ: 0, hours: 2, house: 1, income: 363, health: 1, housing: 0, country: 'KR', assets: { dep: 1000, stock: 0, deriv: 0, coin: 0 } };
const Q = [60, 70, 80, 90, 100, 110, 120, 130, 140];
const of = (n, q) => ({ n, q: q || Q });
const WHEN = /50명 이상 모이면 확인할 수 있어요/;

test('a group counts only when it is the one chosen, whole, and 50 or more', () => {
  const c = { stage: '45-54', region: '', occ: '' };
  assert.equal(G.groupOf({ '45-54||': of(50) }, c).n, 50);
  for (const bad of [null, {}, { '45-54||': of(49) }, { '65-74||': of(80) }, { '45-54||': { n: 80 } }, { '45-54||': of(80, [1, 2, 'x']) }]) assert.equal(G.groupOf(bad, c), null);
});

test('the place in the group is counted from the nearer end, lower being safer', () => {
  assert.deepEqual(G.placeOf(50, Q), { safe: true, pct: 10 });
  assert.deepEqual(G.placeOf(95, Q), { safe: true, pct: 50 });
  assert.deepEqual(G.placeOf(105, Q), { safe: false, pct: 50 });
  assert.deepEqual(G.placeOf(500, Q), { safe: false, pct: 10 });
  assert.equal(G.placeOf(NaN, Q), null);
});

/* the page with the server's answer about the groups, or null for a request that fails */
async function visit(groups, store) {
  const asked = [];
  const p = await P.open({ page: PAGE, at: AT, scripts: SCRIPTS, store: store || {}, fetch: (url) => {
    if (!/\/cohort\/groups/.test(url)) return null;
    asked.push(url);
    return groups ? Promise.resolve({ ok: true, json: () => Promise.resolve({ groups }) }) : Promise.reject(new Error('offline'));
  } });
  await new Promise((r) => setTimeout(r, 60));
  const el = (id) => p.doc.getElementById(id);
  return Object.assign(p, { asked, el, rows: () => p.text('#grpRows'), note: () => p.text('#grpNote'), choose: (id, v) => { el(id).value = v; el(id).onchange(); } });
}
const SAMPLE = P.read(PAGE).text('#grpRows');

test('as served, the card has no 준비 중, says when it opens, and calls its numbers samples', () => {
  const page = P.read(PAGE);
  assert.equal(page.text('.t-pulse .tag'), '그룹 동향');
  assert.match(page.text('#grpNote'), WHEN);
  assert.match(page.text('#grpNote'), /예시/);
  assert.ok(!/준비 중/.test(page.text('.t-pulse')));
});

test('the three lists: life stages, every 시·도, the job groups of the questions', async () => {
  const p = await visit({}), options = (id) => p.el(id).querySelectorAll('option').map((o) => o.textContent);
  assert.deepEqual(options('grpStage'), ['모든 생애주기', '15~24세', '25~34세', '35~44세', '45~54세', '55~64세', '65~74세', '75~84세', '85세 이상']);
  assert.equal(options('grpRegion').length, 17);
  assert.ok(options('grpRegion').includes('전남광주통합특별시'));
  assert.equal(options('grpOcc').length, 16);
  assert.deepEqual([options('grpOcc')[1], options('grpOcc')[15]], ['사무·관리', '은퇴']);
});

test('a visitor starts at their own life stage and sees that group and their place in it', async () => {
  const p = await visit({ '55-64||': of(1230) }, { 'ror-s1': ME });
  assert.equal(p.el('grpStage').value, '55-64');
  assert.match(p.rows(), /약 1,230명/);
  assert.match(p.rows(), /지수 100/);
  assert.match(p.rows(), /(안전|위험)한 쪽 \d0% 안/);
  assert.ok(!/예시/.test(p.note()));
  assert.deepEqual(p.asked.map((u) => u.replace(/^.*\/cohort/, '')), ['/groups?country=KR']);
});

test('choosing age, region and job group shows that group, without asking the server again', async () => {
  const p = await visit({ '55-64||': of(300), '25-34|서울특별시|it': of(70, Q.map((v) => v + 7)) }, { 'ror-s1': ME });
  p.choose('grpStage', '25-34'); p.choose('grpRegion', '서울특별시');
  assert.match(p.rows(), /– .*– .*–/, 'a group that is not open shows no numbers at all');
  assert.match(p.note(), WHEN);
  assert.ok(!/예시/.test(p.note()));
  p.choose('grpOcc', 'it');
  assert.match(p.rows(), /약 70명/);
  assert.match(p.rows(), /지수 107/);
  p.doc.dispatchEvent({ type: 'ror:score', detail: {} });
  assert.equal(p.el('grpStage').value, '25-34', 'a new result does not undo the choice');
  assert.equal(p.asked.length, 1);
});

test('before anything is chosen a small group keeps the samples, marked as samples', async () => {
  const p = await visit({ '65-74||': of(90) }, { 'ror-s1': ME });
  assert.equal(p.rows(), SAMPLE);
  assert.match(p.note(), /아직 50명이 안 됐어요/);
  assert.match(p.note(), WHEN);
  assert.match(p.note(), /예시/);
});

test('a failed request says nothing about the size of the group', async () => {
  const p = await visit(null, { 'ror-s1': ME });
  assert.equal(p.rows(), SAMPLE);
  assert.match(p.note(), /불러오지 못했어요/);
  assert.ok(!/아직/.test(p.note()));
  p.choose('grpRegion', '서울특별시');
  assert.ok(!/아직/.test(p.note()));
});

test('without answers the groups can be looked at, but there is no place in them', async () => {
  const p = await visit({ '||': of(60) });
  assert.equal(p.el('grpStage').value, '');
  assert.match(p.rows(), /약 60명/);
  assert.match(p.rows(), /질문에 답하면 보여요/);
});

test('answers that are locked away are not called missing', async () => {
  const p = await visit({ '||': of(60) }), I = p.win.RORLabs._;
  I.state.vault = { v: 1 }; I.state.locked = true;
  p.doc.dispatchEvent({ type: 'ror:score', detail: {} });
  assert.match(p.rows(), /잠금을 풀면 보여요/);
  assert.ok(!/질문에 답하면 보여요/.test(p.rows()));
});

test('the card forgets the visitor when the answers are locked away', async () => {
  const p = await visit({ '55-64||': of(60) }, { 'ror-s1': ME }), I = p.win.RORLabs._;
  I.state.s1 = I.state.r1 = I.state.r2 = null;
  p.doc.dispatchEvent({ type: 'ror:score', detail: {} });
  assert.equal(p.el('grpStage').value, '');
  assert.equal(p.rows(), SAMPLE);
});

test('text only, and the comparison uses what the server keeps', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../site/assets/ror-group.js'), 'utf8');
  assert.match(src, /serverPayload\(/);
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(src));
});
