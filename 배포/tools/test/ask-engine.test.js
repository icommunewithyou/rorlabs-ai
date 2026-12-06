'use strict';
/* Ask against the real engine (api/engine.js), not a stand-in: the what-ifs must change answers the engine reads. */
const test = require('node:test');
const assert = require('node:assert');
const E = require('../../api/engine.js');
const A = require('../../site/assets/ror-ask.js');

const run = (s1, s2) => (s2 ? E.stage2(s1, s2) : E.stage1(s1));
const US = { age: 40, sex: 'm', occ: 0, house: 1, income: 5000, health: 1, housing: 0, country: 'US', fx: 1, regionCat: 2,
  assets: { dep: 3000, stock: 4000, deriv: 500, coin: 500 } };
const KR = { age: 40, sex: 'm', occ: 0, house: 1, income: 400, health: 1, housing: 1, deposit: 2, hours: 3, country: 'KR',
  assets: { dep: 1000, stock: 2000, deriv: 300, coin: 300 } };
const ids = (list) => list.map(w => w.id);
function sound(list, base) {
  for (const w of list) {
    assert.ok(w.saving >= base.el * 0.001, w.id + ' saves more than rounding');
    assert.ok(w.idx < w.from, w.id + ' lowers the index');
    assert.strictEqual(w.from, base.idx);
  }
}

test('U.S. first stage: moving risky money into savings lowers the real engine\'s cost', () => {
  const list = A.whatIfs(US, null, run);
  sound(list, run(US, null));
  assert.ok(ids(list).includes('risky'), ids(list).join());
  assert.ok(!ids(list).some(id => id === 'deposit' || id === 'hours'), 'no Korean-only what-ifs');
});

test('Korean answers through the same engine: every what-if offered is a real saving', () => {
  const list = A.whatIfs(KR, null, run);
  sound(list, run(KR, null));
  assert.ok(ids(list).includes('risky'), ids(list).join());
  const s2 = { healthIns: false, carIns: false };
  const two = A.whatIfs(KR, s2, run);
  sound(two, run(KR, s2));
  assert.ok(!ids(two).some(id => /Ins$/.test(id)), 'insurance has no public statistic behind it any more: ' + ids(two).join());
});
