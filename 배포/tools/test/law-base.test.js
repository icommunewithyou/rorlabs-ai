'use strict';
/* the M9 base = civil suits + traffic fines (tools/law-base.js); the other eight areas do not move */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const B = require('../law-base.js');
const E = require('../../api/engine.js');
const CAL = require('../../api/calib-data.js');
const FINES = require('../data/law/changes.json').base.fines;

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, a + ' ≈ ' + b);

test('the base is civil suits plus traffic fines: 72,946 won per adult', () => {
  assert.equal(CAL.L.M9.perAdult, 72946);
  assert.equal(CAL.L.M9.won, 2024595000000 + 1313600000000);
  assert.equal(CAL.L.M9.f, 72946 / CAL.meta.Yref);
  assert.equal(CAL.court.c, 0.6065);
  assert.equal(CAL.L.M9.rel, Math.round(Math.hypot(0.6065 * 0.8, 0.3935 * 0.4) * 1000) / 1000);
  assert.deepEqual(CAL.L.M9.parts.filter(p => p.k === 'trafficFines'), [{ k: 'trafficFines', won: 1313600000000, year: 2025 }]);
  assert.match(CAL.L.M9.source, /경찰청/);
});
/* M6 has changed since: tools/crime-base.js and its test */
test('the other areas keep their loss rates', () => {
  const OLD = { F: 0.088377, W: { M1: .35, M2: .095, M3: .145, M4: .205, M5: .01, M7: .043, M8: .032 } };
  for (const k in OLD.W) assert.ok(Math.abs(CAL.meta.F * CAL.W[k] / (OLD.F * OLD.W[k]) - 1) < 1e-6, k);
  assert.ok(Math.abs(Object.values(CAL.W).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  near(CAL.meta.F * CAL.W.M9, CAL.L.M9.f, 1e-12);
});
test('the values from before the fines are kept for other countries', () => {
  assert.deepEqual(CAL.meta.us, { F: 0.088377, W: { M1: .35, M2: .095, M3: .145, M4: .205, M5: .01, M6: .109, M7: .043, M8: .032, M9: .011 } });
  assert.deepEqual(Object.keys(CAL.L.M9.us), ['f', 'rel']); assert.equal(CAL.L.M9.us.rel, 0.8);
  assert.equal(CAL.L.M9.us.f, Math.round(2024595000000 / CAL.meta.adults) / CAL.meta.Yref);
  /* a calibration that already has fines is not a source for them: a new figure keeps the first ones */
  const next = B.withFines(CAL, Object.assign({}, FINES, { won: 2000000000000 }));
  assert.deepEqual(next.meta.us, CAL.meta.us); assert.deepEqual(next.L.M9.us, CAL.L.M9.us);
  const bare = JSON.parse(JSON.stringify(CAL)); delete bare.meta.us; delete bare.L.M9.us;
  assert.equal(B.withFines(bare, FINES).meta.us, undefined); assert.equal(B.withFines(bare, FINES).L.M9.us, undefined);
});
test('applying it twice changes nothing', () => { assert.deepEqual(B.withFines(CAL, FINES), CAL); });
test('a new fines figure replaces the old one and the given calibration is left alone', () => {
  const before = JSON.stringify(CAL);
  const next = B.withFines(CAL, Object.assign({}, FINES, { won: 2000000000000, year: 2026 }));
  assert.equal(JSON.stringify(CAL), before);
  assert.equal(next.L.M9.won, 2024595000000 + 2000000000000);
  assert.deepEqual(next.L.M9.parts.filter(p => p.k === 'trafficFines'), [{ k: 'trafficFines', won: 2000000000000, year: 2026 }]);
  assert.equal(next.L.M9.source.match(/과태료/g).length, 1);
  for (const k of ['M1', 'M5', 'M8']) near(next.meta.F * next.W[k], CAL.meta.F * CAL.W[k], 1e-12);
});
test('the court district moves only the civil part', () => {
  const rr = E.courtEffect('서울특별시').rr, c = CAL.court.c, s = CAL.court.s;
  assert.ok(Math.abs(E.courtEffect('서울특별시').v + 100 * Math.log2(c * (1 - s + s * rr) + 1 - c)) < 0.06);
});
test('who does not drive has no fines part; without an answer the person drives', () => {
  const rr = E.courtEffect('서울특별시').rr, c = CAL.court.c, s = CAL.court.s;
  near(E.courtEffect('서울특별시', null, false).v, -100 * Math.log2(c * (1 - s + s * rr)), 0.06);
  assert.deepEqual(E.courtEffect('서울특별시', null, true), E.courtEffect('서울특별시'));
});
test('an older model without the civil share moves the whole base', () => {
  const c = CAL.court.c, rr = E.courtEffect('서울특별시').rr, s = CAL.court.s;
  delete CAL.court.c;
  try { near(E.courtEffect('서울특별시').v, -100 * Math.log2(1 - s + s * rr), 0.06); } finally { CAL.court.c = c; }
});
test('a full rebuild adds the fines too', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'build-calibration.js'), 'utf8');
  assert.match(src, /require\('\.\/law-base\.js'\)\.withFines\(/);
});
