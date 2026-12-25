/* Run: node --test tools/test — Korean second-stage screens ask only for what a public statistic backs */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../../api/engine.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '../../site/assets', f), 'utf8');
const between = (s, a, b) => { const i = s.indexOf(a); assert.ok(i > -1, a); const j = s.indexOf(b, i); assert.ok(j > -1, b); return s.slice(i, j); };
const GONE = ['jobType', 'employmentInsured', 'monthlyRepay', 'loanBalance', 'visits', 'healthIns', 'carIns', 'accidents', 'pensionMonthly',
  'drivingScore', 'steps', 'screenHours', 'propertyOwned'];
const FIELDS = ['credit', 'annualIncome', 'tenure', 'deposits', 'invest', 'derivCoin', 'chronicN', 'carYears'];

const onboard = read('ror-onboard.js');
const koForm = between(onboard, 's2Groups:[', 's2Keep:');

/* the floating loan (floatLoan) is asked too. It only sharpens the won amount of a step that is always there, so the engine
   does not count it among the fields that make the result more complete */
test('the Korean form asks for the eight counted fields and the floating loan', () => {
  const names = [...koForm.matchAll(/\['([A-Za-z0-9]+)','[^']*','(?:num|sel)'/g)].map(m => m[1]);
  assert.deepEqual(names.slice().sort(), FIELDS.concat('floatLoan').sort());
  assert.equal(E.stage2({ age: 40, sex: 'm', occ: 0, house: 1, income: 400, health: 1, housing: 1, country: 'KR', assets: {} }, {}).s2Fields, FIELDS.length);
});
test('the Korean form names the bureau, and offers the bands the statistics have', () => {
  assert.ok(koForm.includes('KCB(올크레딧) 신용점수'));
  assert.ok(koForm.includes("['없음','1개','2개','3개 이상']"));
  assert.ok(koForm.includes("['1년 미만','1~2년','2~3년','3년 이상','운전 안 함']"));
});
test('the Korean source list no longer lists insurance, pension or life records', () => {
  const src = between(onboard, 's2Sources:[', 's2Files:');
  for (const w of ['내보험다보여', '통합연금포털', '걸음 수', '스크린타임', '티맵', 'NICE']) assert.ok(!src.includes(w), w);
});
test('only the fields on the form are kept when the Korean form is computed', () => {
  assert.ok(/function s2Clean\(/.test(onboard), 'one place decides what is kept');
  assert.ok(!/s2\.healthIns=s2\.healthIns===1[^;]*;s2\.carIns=[^;]*;state\.s2=s2/.test(onboard), 'no unconditional insurance flags');
});
test('the result lists each statistic used, its publisher and year, and says what is approximate or assumed', () => {
  const ko = between(onboard, 's2UsedT:', 's2Edit:');
  for (const f of ['krChronic', 'krCredit', 'krJobYears', 'krCarYears']) assert.ok(ko.includes(f + ':'), f);
  for (const why of ['under19', 'notWorking', 'noDrive']) assert.ok(ko.includes(why + ':'), why);
  assert.ok(ko.includes('근사치') && ko.includes('가정'));
  assert.ok(/skipped2/.test(onboard) && /s2UsedBlock\(/.test(onboard));
});

test('the area window names the four Korean statistic steps', () => {
  const risk = read('ror-risk.js'), ko = risk.slice(0, risk.indexOf('jobType:function(x){return \'Employment'));
  for (const f of ['krChronic', 'krCredit', 'krJobYears', 'krCarYears']) assert.ok(new RegExp(f + ':function').test(ko), f);
  assert.ok(/krChronic:'[^']*만성질환/.test(ko), 'a note that it replaces the stage-1 health answer');
});

test('Korean file sources fill only fields that still exist', () => {
  /* the Korean catalogue lives in ror-read.js, next to the rules that fill it */
  const R = require('../../site/assets/ror-read.js'), filled = new Set([].concat(...R.sources.map(s => s.fills)));
  assert.ok(filled.size >= 6);
  for (const g of GONE.concat('chronic')) { assert.ok(!filled.has(g), g); assert.ok(!(g in R.fields), g); }
});

test('the browser wrapper lets the screen see the answer, publisher and year of each step, never the ratio', () => {
  const core = fs.readFileSync(path.join(__dirname, '../../web-src/ror-core.js'), 'utf8');
  const show = between(core, 'var SHOW={', '};');
  for (const f of ['krChronic', 'krCredit', 'krJobYears', 'krCarYears']) {
    const at = show.indexOf(f + ':['), m = at < 0 ? null : [0, show.slice(at, show.indexOf(']', at))]; assert.ok(m, f);
    assert.ok(m[1].includes("'org'") && m[1].includes("'year'"), f + ' publisher and year');
    assert.ok(!/'rr'|'raw'|'s'/.test(m[1]), f + ' no coefficients');
  }
  const keep = between(core, 'var KEEP=[', '];');
  for (const k of ['skipped2', 's2Filled', 's2Fields']) assert.ok(keep.includes("'" + k + "'"), k);
  const words = between(onboard, 's2Step:{', 's2Why:');
  assert.ok(!/x\.rr|x\.s\b/.test(words), 'the wording does not need a ratio');
});

test('the tenure step tells the screen its share is an assumption', () => {
  const core = fs.readFileSync(path.join(__dirname, '../../web-src/ror-core.js'), 'utf8');
  assert.ok(/krJobYears:\['years','org','year','approx','assumed'\]/.test(core));
  assert.ok(/krJobYears:'[^']*가정/.test(read('ror-risk.js')));
});

test('the years-insured step tells the screen its share is an assumption', () => {
  const core = fs.readFileSync(path.join(__dirname, '../../web-src/ror-core.js'), 'utf8');
  assert.ok(/krCarYears:\['i','org','year','approx','assumed'\]/.test(core));
  assert.ok(/krCarYears:'[^']*가정/.test(read('ror-risk.js')));
});
