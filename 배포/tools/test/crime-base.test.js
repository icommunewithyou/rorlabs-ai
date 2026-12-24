'use strict';
/* the crime area counts what people lose: fraud against companies and the state is left out (tools/crime-base.js),
   and the other eight areas and the U.S. do not move */
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../crime-base.js');
const E = require('../../api/engine.js');
const CAL = require('../../api/calib-data.js');
const FD = require('../../api/fraud-data.js');

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, a + ' ≈ ' + b);
const VICTIMS = { year: 2024, all: 211051, none: 613, company: 17373, state: 2419 };

test('the share of fraud people bear: companies and the state out, cases without a victim not counted', () => {
  near(B.personalShare(VICTIMS), 1 - (17373 + 2419) / (211051 - 613), 1e-12);
  assert.equal(B.personalShare({ all: 10, none: 0, company: 0, state: 0 }), 1);
  for (const bad of [null, {}, { all: 5, none: 5, company: 0, state: 0 }, { all: 10, none: 0, company: 8, state: 3 }, { all: 10, none: 0, company: -1, state: 0 }, { all: 10, none: 0, company: NaN, state: 0 }])
    assert.throws(() => B.personalShare(bad), /crime-base/);
});
test('the table keeps the victims it was counted with, and only fraud is reduced', () => {
  const t = FD.meta.crimeByType;
  assert.deepEqual(t.사기.victims, VICTIMS);
  const net = Object.keys(t).reduce((s, k) => s + (t[k].lossEok - t[k].recoveredEok) * (k === '사기' ? B.personalShare(t.사기.victims) : 1), 0);
  near(FD.meta.crimeLossEok, net, 3);
  assert.equal(FD.meta.crimeLossEok, 175170);
  for (const k of Object.keys(t)) assert.equal('victims' in t[k], k === '사기', k);
});
test('voice phishing is all personal, so its share of the smaller loss is larger', () => {
  assert.equal(FD.meta.f, 0.049);
});
test('the crime base is 382,781 won per adult', () => {
  assert.equal(CAL.L.M6.won, 175170 * 1e8);
  assert.equal(CAL.L.M6.perAdult, 382781);
  assert.equal(CAL.L.M6.f, 382781 / CAL.meta.Yref);
  near(CAL.meta.F * CAL.W.M6, CAL.L.M6.f, 1e-12);
  assert.match(CAL.L.M6.source, /검찰청/); assert.match(CAL.L.M6.source, /경찰청/);
});
test('the other eight areas keep their loss, and the shares still add up to one', () => {
  const OLD = { F: 0.088377, W: { M1: .35, M2: .095, M3: .145, M4: .205, M5: .01, M7: .043, M8: .032 } };
  for (const k in OLD.W) near(CAL.meta.F * CAL.W[k] / (OLD.F * OLD.W[k]), 1, 1e-6);
  near(CAL.meta.F * CAL.W.M9, CAL.L.M9.f, 1e-12);
  near(Object.values(CAL.W).reduce((a, b) => a + b, 0), 1, 1e-9);
});
test('the U.S. keeps the voice-phishing share it had; a table without one has the same for both', () => {
  assert.equal(E.fraudEffect(23, null, null, 'US').f, 0.044);
  assert.equal(E.fraudEffect(23, null, null, 'KR').f, 0.049); assert.equal(E.fraudEffect(23).f, 0.049);
  const us = FD.meta.us; delete FD.meta.us;
  try { assert.equal(E.fraudEffect(23, null, null, 'US').f, 0.049); } finally { FD.meta.us = us; }
});
test('the U.S. keeps the crime weight it had', () => { assert.equal(E.weights('US').M6, 0.109); assert.equal(CAL.meta.us.F, 0.088377); });
test('applying it twice changes nothing, and the given calibration is left alone', () => {
  const before = JSON.stringify(CAL);
  assert.deepEqual(B.withCrime(CAL, FD.meta), CAL);
  const next = B.withCrime(CAL, Object.assign({}, FD.meta, { crimeLossEok: 200000 }));
  assert.equal(JSON.stringify(CAL), before);
  assert.equal(next.L.M6.won, 2e13);
  near(next.meta.F * next.W.M1, CAL.meta.F * CAL.W.M1, 1e-12);
  assert.throws(() => B.withCrime(CAL, {}), /crime-base/);
});
test('the counts of victims stay on the server', () => {
  const sent = require('../../api/model.js')._bundle().RORFraud.meta;
  for (const k of ['crimeByType', 'crimeLossEok', 'crimeMethod']) assert.equal(k in sent, false, k);
  assert.equal(sent.f, 0.049); assert.deepEqual(sent.us, { f: 0.044 });
});
test('a full rebuild: the U.S. values are taken before the companies\' share goes out, and Korea ends the same', () => {
  const { withFines } = require('../law-base.js'), base = JSON.parse(JSON.stringify(CAL)), m9 = base.L.M9, M6 = B.grossLoss(FD.meta);
  assert.equal(M6.won, 192905 * 1e8); assert.ok(!M6.source.includes('경찰청'));
  /* the calibration as build-calibration.js has it before the last two steps */
  Object.assign(base.meta, { F: CAL.meta.us.F }); base.W = Object.assign({}, CAL.meta.us.W); delete base.meta.us; delete base.court.c;
  Object.assign(base.L.M6, M6, { perAdult: 421536, f: 421536 / CAL.meta.Yref });
  const civil = m9.parts.filter(p => p.k === 'civil'), won = m9.won - m9.parts.find(p => p.k === 'trafficFines').won;
  base.L.M9 = { won: won, quality: m9.quality, parts: civil, source: m9.source.split(' + 경찰청')[0], perAdult: Math.round(won / CAL.meta.adults), f: m9.us.f, rel: m9.us.rel };
  const out = B.withCrime(withFines(base, require('../data/law/changes.json').base.fines), FD.meta);
  assert.deepEqual(out.meta.us, CAL.meta.us); assert.deepEqual(out.L.M9.us, CAL.L.M9.us);
  assert.deepEqual(out.L.M6, CAL.L.M6);
  for (const k in CAL.W) near(out.W[k], CAL.W[k], 1e-9);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'build-calibration.js'), 'utf8');
  assert.match(src, /require\('\.\/crime-base\.js'\)\.grossLoss\(fraud\.meta\)/);
  assert.match(src, /withCrime\(require\('\.\/law-base\.js'\)\.withFines\(base, [^)]*\)\.base\.fines\), fraud\.meta\)/);
});
