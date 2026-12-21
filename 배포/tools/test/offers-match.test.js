'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { matches, profileOf } = require('../../site/assets/ror-offers.js');
const E = require('../../api/engine.js');

const ME = { idx: 97, areas: { M1: 13.5, M3: 24.5, M7: 7.8 }, sex: 'f', age: 41, income: 54000, sido: '서울특별시' };

test('an offer with no filter is for everyone who agreed', () => {
  assert.strictEqual(matches({}, ME), true);
  assert.strictEqual(matches(null, ME), true);
  assert.strictEqual(matches({}, profileOf(null, null)), true);
});

test('each part of a filter is checked against what is on the device, ends included', () => {
  assert.strictEqual(matches({ idx: [97, 120] }, ME), true);
  assert.strictEqual(matches({ idx: [98, 120] }, ME), false);
  assert.strictEqual(matches({ area: 'M3', areaIdx: [20, 24.5] }, ME), true);
  assert.strictEqual(matches({ area: 'M3', areaIdx: [25, 40] }, ME), false);
  assert.strictEqual(matches({ sex: 'f' }, ME), true);
  assert.strictEqual(matches({ sex: 'm' }, ME), false);
  assert.strictEqual(matches({ age: [30, 41] }, ME), true);
  assert.strictEqual(matches({ age: [42, 60] }, ME), false);
  assert.strictEqual(matches({ income: [50000, 60000] }, ME), true);
  assert.strictEqual(matches({ income: [0, 30000] }, ME), false);
  assert.strictEqual(matches({ sido: ['경기도', '서울특별시'] }, ME), true);
  assert.strictEqual(matches({ sido: ['부산광역시'] }, ME), false);
});

test('every part must hold', () => {
  assert.strictEqual(matches({ sex: 'f', age: [30, 49], sido: ['서울특별시'] }, ME), true);
  assert.strictEqual(matches({ sex: 'f', age: [30, 49], sido: ['부산광역시'] }, ME), false);
});

test('a filtered offer is not shown when the device does not have the value it asks about', () => {
  const locked = profileOf(null, null);
  for (const filter of [{ idx: [0, 1000] }, { area: 'M1', areaIdx: [0, 1000] }, { sex: 'f' }, { age: [18, 120] }, { income: [0, 10000000] }, { sido: ['서울특별시'] }]) {
    assert.strictEqual(matches(filter, locked), false, JSON.stringify(filter));
  }
  assert.strictEqual(matches({ area: 'M9', areaIdx: [0, 1000] }, ME), false, 'no index for that area');
});

test('a filter key this version does not know hides the offer rather than ignoring the condition', () => {
  assert.strictEqual(matches({ sex: 'f', shoeSize: [5, 9] }, ME), false);
});

test('the profile is read from the saved answers and the result: yearly income from the monthly answer, the province or city from the home answer', () => {
  const p = profileOf({ age: 41, sex: 'f', income: 4500, sido: '서울특별시' }, { idx: 97, mi: { M1: 13.5 } });
  assert.deepStrictEqual(p, { idx: 97, areas: { M1: 13.5 }, sex: 'f', age: 41, income: 54000, sido: '서울특별시', sidos: ['서울특별시'] });
  assert.deepStrictEqual(profileOf({ age: 41 }, null), { idx: null, areas: {}, sex: null, age: 41, income: null, sido: null, sidos: [] });
});

test('offer conditions read the mind area without the SNS steps, which stay on the device (spec §6)', () => {
  const r = { idx: 97, mi: { M1: 13.5, M8: 40 }, shared: { mi: { M1: 13.5, M8: 12 }, top: ['M1'], shares: {} } };
  assert.deepStrictEqual(profileOf({ age: 41 }, r).areas, { M1: 13.5, M8: 12 });
  assert.strictEqual(profileOf({ age: 41 }, r).idx, 97, 'the overall index is the device\'s own');
  assert.deepStrictEqual(profileOf({ age: 41 }, { idx: 97, mi: { M8: 40 }, shared: {} }).areas, { M8: 40 }, 'a shared part without indices falls back');
});

test('offer conditions on the overall index read the total without the SNS steps, so SNS never moves an offer in or out', () => {
  const KR = { age: 40, sex: 'm', occ: 0, house: 1, income: 400, health: 1, housing: 1, deposit: 2, hours: 3, country: 'KR',
    assets: { dep: 1000, stock: 2000, deriv: 300, coin: 300 } };
  const worse = { change: 1.2, enough: true }, none = { change: null, enough: false };
  const sns = { use: worse, night: worse, harsh: worse, burden: none, care: none, width: none };
  const plain = E.stage2(KR, { credit: 700 }), r = E.stage2(KR, { credit: 700, sns: sns });
  assert.ok(r.idx > plain.idx + 1, 'SNS moved the total on the device');
  const cut = Math.round((plain.idx + r.idx) / 2 * 10) / 10;
  const below = { idx: [0, cut] }, above = { idx: [cut + 0.1, 1000] };
  const without = profileOf({}, plain), withSns = profileOf({}, r);
  assert.deepStrictEqual([matches(below, without), matches(above, without)], [true, false]);
  assert.deepStrictEqual([matches(below, withSns), matches(above, withSns)], [true, false]);
  assert.strictEqual(withSns.idx, plain.idx);
});
