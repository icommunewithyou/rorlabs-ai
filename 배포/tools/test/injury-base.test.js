'use strict';
/* The accident area by sex and age: hospital admissions for accidents, without road crashes (transport area) and without
   work injuries (they come from the job). tools/injury-base.js, engine.js injuryEffect/workEffect. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { injuryTable, BANDS } = require('../injury-base.js');
const RAW = require('../data/kdca/injury-2024.json');
const WORK = require('../../api/work-data.js');
const E = require('../../api/engine.js');

const copy = o => JSON.parse(JSON.stringify(o));
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, what + ': ' + a + ' vs ' + b);
const steps = s => E.stage1(Object.assign({ country: 'KR', income: 363 }, s)).trace.M2;
const factor = list => Math.pow(2, -list.filter(x => x.f !== 'base').reduce((a, x) => a + x.v, 0) / 100);

test('the table in work-data.js is what the public counts give', () => {
  assert.deepEqual(WORK.injury, injuryTable(RAW));
  assert.equal(WORK.meta.s, WORK.injury.s);
});
test('the average adult is 1', () => {
  let n = 0, pop = 0;
  BANDS.forEach(([b], i) => { for (const [k, name] of [['m', '남자'], ['f', '여자']]) { const p = RAW.injured[name][b] / RAW.rate[name][b]; n += p * WORK.injury.bands[i][k]; pop += p; } });
  near(n / pop, 1, .002, 'mean');
});
test('road crashes are not in it: more of them changes nothing', () => {
  const more = copy(RAW);
  for (const name of ['남자', '여자']) for (const [b] of BANDS) {
    const pop = more.injured[name][b] / more.rate[name][b];
    more.injured[name][b] += 5000; more.road[name][b] += 5000; more.rate[name][b] = more.injured[name][b] / pop;
  }
  assert.deepEqual(injuryTable(more), injuryTable(RAW));
});
test('work injuries are taken out, for men most of all', () => {
  const none = copy(RAW); for (const k in none.activity) none.activity[k]['업무중'] = 0;
  const without = injuryTable(none).bands[2], now = injuryTable(RAW).bands[2];
  assert.ok(now.m / now.f < without.m / without.f);
});
test('work illnesses do not count as work accidents: more of them changes nothing', () => {
  const more = copy(RAW); for (const t of [more.work, more.illness]) t['60세 이상'] += 9000;
  assert.deepEqual(injuryTable(more), injuryTable(RAW));
});
test('only what the engine reads goes out: no rates or counts', () => {
  assert.deepEqual(Object.keys(WORK.injury), ['year', 's', 'bands']);
  for (const b of WORK.injury.bands) assert.deepEqual(Object.keys(b), ['from', 'm', 'f', 'all']);
});
test('Korea: sex and age move the accident area by the table, and the old hand-set steps are gone', () => {
  const { s, bands } = WORK.injury;
  for (const [age, i] of [[19, 0], [24, 0], [25, 1], [40, 2], [54, 3], [60, 4], [74, 5], [75, 6], [93, 6]]) for (const sex of ['m', 'f']) {
    const list = steps({ age, sex, occ: 0 });
    assert.deepEqual(list.map(x => x.f), ['base', 'injury', 'occInj'], age + sex);
    near(list[1].v, Math.max(-200, -100 * Math.log2((1 - s) * bands[i][sex] + s)), .06, age + sex);   /* no data step moves an area more than 200 points */
  }
});
test('Korea: the job then moves only the work part, whatever the age', () => {
  const { s, bands } = WORK.injury;
  for (let occ = 0; occ < WORK.occ.length; occ++) for (const [age, i] of [[30, 1], [60, 4], [70, 5]]) {
    const o = WORK.occ[occ], want = (1 - s) * bands[i].f + s * (o.work ? o.ratio : 0);
    near(factor(steps({ age, sex: 'f', occ })), want, want * .002, o.key + ' ' + age);
  }
});
test('without an answer to sex, both sexes together', () => {
  const { s, bands } = WORK.injury;
  near(steps({ age: 40, occ: 0 })[1].v, -100 * Math.log2((1 - s) * bands[2].all + s), .06, 'all');
});
test('the U.S. page keeps its own steps', () => {
  const m2 = q => E.stage1(Object.assign({ country: 'US', income: 4500, fx: 1 }, q)).trace.M2.map(x => [x.f, x.v]);
  assert.deepEqual(m2({ age: 60, sex: 'm', occ: 6 }), [['base', 500], ['age', -15], ['sex', -8], ['occ', -40]]);
});
