/* 보험금 점검: tools/build-insurers.js checks the hand-copied insurer disclosures and writes site/assets/insurers-data.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const B = require('../build-insurers.js');
const mini = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'insurers-mini.json'), 'utf8'));
const firm = (raw, name) => raw.firms.find(f => f.name === name);
const errs = raw => B.validate(raw).join('\n');
const names = rows => rows.map(r => r.name);

test('the fixture passes the checks', () => {
  assert.deepStrictEqual(B.validate(mini()), []);
});

test('a source that is not an association or the FSS is refused', () => {
  const r = mini(); r.sources.lifeClaims.url = 'https://www.example-insurer.co.kr/claims';
  assert.match(errs(r), /lifeClaims/);
});

test('a date that is not a date is refused', () => {
  const r = mini(); r.sources.solvency.asOf = '2026-13-40';
  assert.match(errs(r), /solvency/);
});

test('a half-year source must end on 30 June or 31 December', () => {
  const r = mini(); r.sources.nonlifeLong.asOf = '2026-09-30';
  assert.match(errs(r), /nonlifeLong/);
});

test('solvency must be the figure after transitional relief', () => {
  const r = mini(); r.sources.solvency.basis = 'before';
  assert.match(errs(r), /solvency/);
});

test('a share outside 0–100% is refused', () => {
  const r = mini(); firm(r, '가생명').claims.long.unpaid = 140;
  assert.match(errs(r), /가생명/);
});

test('a negative number of days is refused', () => {
  const r = mini(); firm(r, '라손보').claims.long.lateDays = -1;
  assert.match(errs(r), /라손보/);
});

test('a missing figure needs a note', () => {
  const r = mini(); firm(r, '가생명').sales = null;
  assert.match(errs(r), /가생명/);
  firm(r, '가생명').notes.sales = '공시에 없어요';
  assert.deepStrictEqual(B.validate(r), []);
});

test('a negative solvency ratio is a real figure, not an error', () => {
  const r = mini(); firm(r, '라손보').solvency.after = -41.8;
  assert.deepStrictEqual(B.validate(r), []);
});

test('the claim count in the lawsuit disclosure must be a whole number', () => {
  const r = mini(); firm(r, '라손보').suits.claims = 12.5;
  assert.match(errs(r), /라손보/);
});

test('a solvency ratio of 0 is refused: FINE shows 0 for an insurer without transitional relief', () => {
  const r = mini(); firm(r, '라손보').solvency.after = 0;
  assert.match(errs(r), /라손보.*solvency/);
});

test('an insurer without transitional relief is marked noRelief, needs a note, and stays out of the median', () => {
  const r = mini(); firm(r, '가생명').solvency = { after: null, before: null, noRelief: true };
  assert.match(errs(r), /가생명/);
  firm(r, '가생명').notes = Object.assign({}, firm(r, '가생명').notes, { solvency: '파인 0' });
  assert.deepStrictEqual(B.validate(r), []);
  const s = B.summarize(r), row = s.views.life.find(x => x.name === '가생명');
  assert.strictEqual(row.solvency, null);
  assert.strictEqual(row.noRelief, true);
});

const FISIS = { name: '금융감독원 금융통계정보시스템 · 자본적정성', url: 'https://fisis.fss.or.kr/page/fsv101.jsp?PART_DIV=H', asOf: '2026-06-30', cycle: 'half' };
const noReliefFirm = (r, after, before) => {
  firm(r, '가생명').solvency = { after: after, before: before, noRelief: true };
  firm(r, '가생명').notes = Object.assign({}, firm(r, '가생명').notes, { solvency: '경과조치 없음' });
};

test('a ratio for an insurer without transitional relief needs the FISIS source', () => {
  const r = mini(); noReliefFirm(r, 208.17, 208.17);
  assert.match(errs(r), /solvencyNoRelief/);
  r.sources.solvencyNoRelief = FISIS;
  assert.deepStrictEqual(B.validate(r), []);
});

test('without transitional relief the ratio before and after is the same figure', () => {
  const r = mini(); r.sources.solvencyNoRelief = FISIS; noReliefFirm(r, 208.17, 190);
  assert.match(errs(r), /가생명.*before/);
});

test('the FISIS source must be on fisis.fss.or.kr', () => {
  const r = mini(); noReliefFirm(r, 208.17, 208.17);
  r.sources.solvencyNoRelief = Object.assign({}, FISIS, { url: 'https://example.com/x' });
  assert.match(errs(r), /solvencyNoRelief/);
});

test('a ratio filled from FISIS shows in the cell and counts in the median', () => {
  const r = mini(); r.sources.solvencyNoRelief = FISIS; noReliefFirm(r, 208.17, 208.17);
  const s = B.summarize(r), row = s.views.life.find(x => x.name === '가생명');
  assert.strictEqual(row.solvency, 208.17);
  assert.strictEqual(row.noRelief, true);
  const vals = s.views.life.map(x => x.solvency).filter(v => typeof v === 'number');
  assert.ok(vals.includes(208.17) && s.medians.life.solvency !== null);
});

test('a non-life link for a solvency source must also be on an allowed host', () => {
  const r = mini(); r.sources.solvency.urlNonlife = 'https://example.com/n';
  assert.match(errs(r), /solvency.*urlNonlife/);
  r.sources.solvency.urlNonlife = 'https://fine.fss.or.kr/fine/fncco/coreMngmt/fisisNonlife.do?menuNo=900050';
  assert.deepStrictEqual(B.validate(r), []);
});

test('the same insurer twice is refused', () => {
  const r = mini(); r.firms.push(JSON.parse(JSON.stringify(firm(r, '라손보'))));
  assert.match(errs(r), /라손보/);
});

test('the sector must be life or nonlife', () => {
  const r = mini(); firm(r, '라손보').sector = 'health';
  assert.match(errs(r), /라손보/);
});

test('a life insurer has no car-insurance figures', () => {
  const r = mini(); firm(r, '가생명').claims.auto = firm(r, '다&화재㈜').claims.auto;
  assert.match(errs(r), /가생명/);
});

test('summarize: tables by sector, 가나다 order, no-claims insurers blanked', () => {
  const s = B.summarize(mini());
  assert.deepStrictEqual(names(s.views.life), ['가생명', '나연금보험']);
  const pension = s.views.life[1];
  assert.equal(pension.noClaims, true);
  assert.equal(pension.unpaid, null);
  assert.equal(pension.late, null);
  assert.equal(s.medians.life.unpaid, 0.9);
  assert.deepStrictEqual(names(s.views.long), ['다&화재㈜', '라손보']);
  assert.deepStrictEqual(names(s.views.auto), ['다&화재㈜']);
  assert.equal(s.views.auto[0].unpaid, 0.8);
  const ra = s.views.long[1];
  assert.equal(ra.complaintsN, 3);
  assert.equal(ra.complaints, 3.3);
  assert.equal(s.views.life[0].solvency, 210.5);
  assert.equal(s.views.life[0].missale, 0.03);
});

test('render runs in a page and carries the three tables', () => {
  const ctx = { self: {} };
  vm.runInNewContext(B.render(B.summarize(mini()), 'insurers-mini.json'), ctx);
  assert.equal(ctx.self.RORInsurerData.views.long.length, 2);
  assert.ok(!/built/.test(B.render(B.summarize(mini()), 'x.json')));
});

const latest = B.latestRawFile();
test('the published data file matches the latest raw figures', { skip: latest ? false : 'no raw figures yet' }, () => {
  const raw = JSON.parse(fs.readFileSync(latest, 'utf8'));
  assert.deepStrictEqual(B.validate(raw), []);
  const want = B.render(B.summarize(raw), path.basename(latest));
  assert.equal(fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'insurers-data.js'), 'utf8'), want);
});
