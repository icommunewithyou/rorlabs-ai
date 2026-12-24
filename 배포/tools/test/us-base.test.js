'use strict';
/* the traffic fines are Korean: the base with them (tools/law-base.js) must not move one U.S. number */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../api/engine.js');
const CAL = require('../../api/calib-data.js');
const PINS = require('./fixtures/us-before-fines.json');

/* through JSON as the fixture was: an undefined answer is a missing one */
const pick = (r, like) => JSON.parse(JSON.stringify(Object.fromEntries(Object.keys(like).map((k) => [k, r[k]]))));
PINS.people.forEach((p, i) => {
  test('U.S. person ' + (i + 1) + ' has the result from before the fines, in both stages', () => {
    assert.deepEqual(pick(E.stage1(p.s1), p.stage1), p.stage1);
    assert.deepEqual(pick(E.stage2(p.s1, p.s2), p.stage2), p.stage2);
  });
});
test('weights by country: the U.S. keeps its own, Korea is E.W, no country is Korea', () => {
  const us = E.weights('US');
  assert.deepEqual(E.weights('KR'), E.W); assert.deepEqual(E.weights(), E.W); assert.deepEqual(E.W, CAL.W);
  assert.deepEqual(us, CAL.meta.us.W); assert.equal(us.M9, 0.011); assert.notEqual(E.W.M9, us.M9);
});
test('burden and shares read the weights of the country they are given', () => {
  const us = PINS.people[0], r = E.stage1(us.s1);
  assert.ok(Math.abs(E.burden(r.m, 'US') / E.T * 100 - r.idx) < 0.06); assert.deepEqual(E.shares(r.m, 'US'), r.shares);
  assert.notEqual(E.burden(r.m), E.burden(r.m, 'US')); assert.deepEqual(E.burden(r.m), E.burden(r.m, 'KR'));
});
test('a model saved before the U.S. values were kept uses the one set it has', () => {
  const fs = require('node:fs'), path = require('node:path'), old = JSON.parse(JSON.stringify(CAL));
  delete old.meta.us; delete old.L.M9.us;
  const box = { __rorCore: 1 };
  new Function('module', 'self', fs.readFileSync(path.join(__dirname, '../../api/engine.js'), 'utf8'))(undefined, box);
  const O = box.__rorFactory((g, file) => (g === 'RORCalib' ? old : require('../../api/' + file)));
  assert.deepEqual(O.weights('US'), O.W); assert.ok(isFinite(O.stage1(PINS.people[0].s1).idx));
  assert.notEqual(O.stage1(PINS.people[0].s1).idx, PINS.people[0].stage1.idx, 'the shared base is what moved them');
});
test('the model sent to the device keeps the U.S. values', () => {
  const M = require('../../api/model.js')._bundle().RORCalib;
  assert.deepEqual(M.meta.us, CAL.meta.us); assert.deepEqual(M.L.M9.us, CAL.L.M9.us);
});
