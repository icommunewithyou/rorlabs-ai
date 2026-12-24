/* Run: node --test tools/test — the answers about homes, sale plans, cars and year-end tax stay on the device
   (docs/superpowers/specs/2026-12-23-법제도-지수-design.md §9). A jump in the legal area, or in the overall index, would give
   a plan to sell a home away: whatever leaves the device is what it was before any of them was answered. */
'use strict';
require('./law-pin.js').install();   /* the table the expected numbers were written for */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../api/engine.js');
const { FIELDS } = require('../../api/law-calc.js');
const { groupOf } = require('../../site/assets/ror-visits.js');
const { snapOf } = require('../../site/assets/ror-family.js');
const { profileOf } = require('../../site/assets/ror-offers.js');

const TOKEN = '3b6f5c8e-1d2a-4c3b-9e8f-7a6b5c4d3e2f';
const S1 = { country: 'KR', age: 40, sex: 'm', occ: 0, house: 1, income: 400, health: 1, housing: 1, deposit: 2, hours: 3,
  sido: '서울특별시', sgg: '중구', asOf: '2027-01', assets: { dep: 1000, stock: 2000, deriv: 300, coin: 300 } };
const SALE = { homesHouse: 2, homesMine: 2, joint: 0, gongMine: 200000, gongLive: 120000, holdYears: 10, liveYears: 0, sellYm: 202704, sellPrice: 120000, sellGain: 30000, sellShare: 100, sellGong: 80000, sellAdj: 0, sellKind: 0 };
/* one usable value for every new answer */
const ALL = { ...SALE, tollYear: 60, carKind: 1, carYm: 202705, carPrice: 9000, rentMonth: 110, cardYear: 3000, transitYear: 120, pensionKind: 1 };
const off = { change: null, enough: false };
const SNS = { use: { change: 1.2, enough: true, level: null }, night: { change: 1.2, enough: true, level: null }, harsh: { change: 0.6, enough: true }, burden: off, care: off, width: off };
/* what the visitor had before: nothing, second-stage answers, SNS, or both */
const BEFORE = { nothing: {}, 'old answers': { credit: 700, annualIncome: 6000, tenure: 3, deposits: 500, chronicN: 1, carYears: 2 }, 'no driving': { carYears: 4 },
  SNS: { sns: SNS }, 'SNS and old answers': { credit: 700, annualIncome: 6000, carYears: 4, sns: SNS } };

const state = (r) => ({ synced: { t: 1 }, s1: S1, r2: r });
const sent = (r) => ({ score: E.serverPayload(TOKEN, S1, r), group: groupOf({ RORLabs: { _: { state: state(r) } } }), family: snapOf(state(r)), offers: profileOf(S1, r) });
const total = (r) => ({ idx: r.idx, idxLo: r.idxLo, idxHi: r.idxHi });

test('the example answers every new question', () => assert.deepEqual(Object.keys(ALL).sort(), FIELDS.slice().sort()));

for (const name in BEFORE) {
  test('nothing that leaves the device changes with a new answer: ' + name, () => {
    const old = BEFORE[name], was = sent(E.stage2(S1, old));
    const tries = FIELDS.map((f) => ({ [f]: ALL[f] })).concat([SALE, ALL, { homesHouse: 0 }, { sellYm: 0 }, { sellYm: 202612 }, { carKind: 0 }, { pensionKind: 3 }]);
    for (const a of tries) {
      const now = sent(E.stage2(S1, { ...old, ...a }));
      assert.deepEqual(now, was, JSON.stringify(a));
      for (const f of FIELDS) assert.ok(!JSON.stringify(now).includes(f), f);
    }
  });
}
test('the device itself shows the result with them', () => {
  for (const name in BEFORE) {
    const plain = E.stage2(S1, BEFORE[name]), r = E.stage2(S1, { ...BEFORE[name], ...SALE });
    assert.ok(r.idx > plain.idx + 30, name); assert.ok(r.mi.M9 > plain.mi.M9 + 30, name); assert.ok(r.top.includes('M9'), name);
  }
});
test('the shared result: areas without the new answers and without SNS, the total to send without the new answers only', () => {
  const plain = E.stage2(S1, {}), sns = E.stage2(S1, { sns: SNS }), both = E.stage2(S1, { sns: SNS, ...SALE }), only = E.stage2(S1, SALE);
  const shared = { mi: plain.mi, top: plain.top, shares: plain.shares, ...total(plain) };
  assert.deepEqual(only.shared, { ...shared, out: total(plain) });
  assert.deepEqual(both.shared, { ...shared, out: total(sns) });
  assert.notEqual(sns.idx, plain.idx);
  assert.deepEqual(sns.shared, shared, 'with SNS alone there is no total of its own: the device\'s goes out, as before');
});
test('a blank answer is no answer', () => {
  for (const v of [undefined, null, '']) assert.equal(E.stage2(S1, { homesHouse: v, sellYm: v }).shared, undefined);
});
test('a first-stage result is sent as it is', () => {
  const r = E.stage1(S1); assert.ok(r.law.sum > 0); assert.equal(r.shared, undefined); assert.equal(E.serverPayload(TOKEN, S1, r).index_total, r.idx);
});

/* the page holds the result after the browser wrapper's filter (web-src/ror-core.js clean), cut out as in sns-stays-home.test.js */
test('through the browser wrapper what is sent is still the same', () => {
  const vm = require('node:vm'), core = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../web-src/ror-core.js'), 'utf8');
  const box = {}; vm.runInNewContext(core.slice(core.indexOf('var SHOW={'), core.indexOf('function facade(')) + '\nthis.clean = clean;', box);
  /* the errors of the steps and the first stage's score before the rule changes are the engine's own */
  for (const r of [E.stage1(S1), E.stage2(S1, { ...ALL, carYears: 4 })]) assert.doesNotMatch(JSON.stringify([box.clean(r), E.serverPayload(TOKEN, S1, r)]), /"(err|m9|lawV)"/);
  for (const name in BEFORE) assert.deepEqual(sent(box.clean(E.stage2(S1, { ...BEFORE[name], ...ALL }))), sent(box.clean(E.stage2(S1, BEFORE[name]))), name);
});
test('from the first stage straight to new answers only the stage is new, not one number', () => {
  const a = sent(E.stage1(S1)), b = sent(E.stage2(S1, SALE));
  assert.deepEqual([b.group, b.family, b.offers], [a.group, a.family, a.offers]);
  assert.deepEqual({ ...b.score, stage: 1, source_mode: 'local' }, a.score);
});
