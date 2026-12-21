/* Run: node --test tools/test — SNS measures move the mind area (M8) a little (spec §6, 2026-12-21).
   The one exception to "every second-stage step is a public statistic": these steps are the change in a person's own
   record, so each item is held to −12…+5 points and all of them together to −40…+15 (module base 500). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../../api/engine.js');
const CAL = require('../../api/calib-data.js');
const S2 = require('../stage2-calib.js');

const KR = { age: 40, sex: 'm', occ: 0, house: 1, income: 400, health: 1, housing: 1, deposit: 2, hours: 3, country: 'KR',
  assets: { dep: 1000, stock: 2000, deriv: 300, coin: 300 } };
const FIX = { c: 10, itemMin: -12, itemMax: 5, totalMin: -40, totalMax: 15, level: { useMin: null, nightShare: null } };
const KEYS = ['use', 'night', 'harsh', 'burden', 'care', 'width'];
const m = (change, extra) => Object.assign({ change: change, enough: true }, extra || {});
const sns = (o) => { const out = {}; KEYS.forEach(k => { out[k] = (o && o[k]) || { change: null, enough: false }; }); return out; };
const snsSteps = (r) => ((r.trace2 && r.trace2.M8) || []).filter(s => /^sns/.test(s.f));
const sum = (list) => Math.round(list.reduce((a, s) => a + s.v, 0) * 10) / 10;
const freeze = (o) => { Object.freeze(o); Object.values(o).forEach(v => { if (v && typeof v === 'object') freeze(v); }); return o; };

test('the shipped calibration carries the SNS limits, the 3-hour use level, and no night level (no sound source)', () => {
  const s = CAL.stage2.sns;
  assert.deepEqual([s.c, s.itemMin, s.itemMax, s.totalMin, s.totalMax], [10, -12, 5, -40, 15]);
  assert.equal(s.level.useMin, 180); assert.equal(s.level.nightShare, null);
  assert.equal(s.level.sources, undefined, 'the source list stays in the data file');
});

test('the use level rests on papers and press figures, each with its link, and sits above the average Korean day', () => {
  const L = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/calib/stage2.json'), 'utf8')).sns.level;
  const of = (kind) => L.sources.filter(s => s.kind === kind);
  assert.ok(of('paper').length >= 2 && of('press').length >= 2);
  L.sources.forEach(s => { assert.match(s.url, /^https:\/\//); assert.ok(s.what && s.org && s.year); });
  const a = L.average, sum = a.apps.reduce((t, x) => t + x.minMonth / x.days / a.phoneUsers, 0);
  assert.equal(Math.round(sum), a.minDay, 'the stated average is what the app figures add up to');
  assert.ok(a.minDay < L.useMin, 'an average day costs nothing');
});

test('with the shipped level: nothing up to 3 hours a day, the item limit from about 6 hours 36 minutes', () => {
  const at = (level) => E.snsSteps(CAL.stage2.sns, sns({ use: m(0, { level }) }));
  assert.deepEqual(at(122), []); assert.deepEqual(at(180), []);
  assert.equal(at(240)[0].v, -3.3);
  assert.equal(at(396)[0].v, -12); assert.equal(at(900)[0].v, -12);
});

test('a step says when the level counted, so the screen can name it', () => {
  const x = (level) => E.snsSteps(CAL.stage2.sns, sns({ use: m(0.2, { level }) }))[0].x;
  assert.deepEqual(x(240), { change: 0.2, own: true, over: true });
  assert.deepEqual(x(120), { change: 0.2, own: true });
});

test('item points: −10 × the change in the bad direction, held to −12…+5', () => {
  const at = (key, change) => E.snsSteps(FIX, sns({ [key]: m(change) }));
  assert.deepEqual(at('use', 0.5), [{ f: 'snsUse', v: -5, x: { change: 0.5, own: true } }]);
  assert.equal(at('night', -0.3)[0].v, 3);
  assert.equal(at('harsh', 2)[0].v, -12, 'held at the item floor');
  assert.equal(at('burden', -1)[0].v, 5, 'held at the item ceiling');
  assert.equal(at('care', -0.3)[0].v, -3, 'less care is the bad direction');
  assert.equal(at('width', 0.2)[0].v, 2, 'a wider circle is the good direction');
  assert.equal(at('width', -4)[0].v, -12);
});

test('a measure that is not enough, or has no change, adds nothing', () => {
  assert.deepEqual(E.snsSteps(FIX, sns({ use: { change: 0.5, enough: false }, night: m(null), harsh: m(NaN) })), []);
  assert.deepEqual(E.snsSteps(FIX, sns({ care: m(0) })), [], 'no change is no step');
  assert.deepEqual(E.snsSteps(FIX, null), []);
  assert.deepEqual(E.snsSteps(null, sns({ use: m(1) })), []);
});

test('all SNS items together are held to −40…+15, and the trace adds up to what was applied', () => {
  const worst = E.snsSteps(FIX, sns({ use: m(3), night: m(3), harsh: m(3), burden: m(3), care: m(-3), width: m(-3) }));
  assert.equal(worst.length, 6); assert.equal(sum(worst), -40);
  worst.forEach(s => assert.ok(s.v < 0 && s.v >= -12, s.f + ' ' + s.v));
  const best = E.snsSteps(FIX, sns({ use: m(-1), night: m(-1), harsh: m(-1), burden: m(-1), care: m(1), width: m(1) }));
  assert.equal(sum(best), 15);
  const mixed = E.snsSteps(FIX, sns({ use: m(2), night: m(2), harsh: m(2), burden: m(2), care: m(0.4) }));
  assert.equal(sum(mixed), -40, '−44 is scaled to −40');
  const inside = E.snsSteps(FIX, sns({ use: m(1.2), night: m(1.2), harsh: m(0.6) }));
  assert.equal(sum(inside), -30, 'within the limits nothing is scaled');
});

test('the absolute level counts only when both the calibration and the screen time give one', () => {
  const cal = Object.assign({}, FIX, { level: { useMin: 100, nightShare: 0.2 } });
  assert.equal(E.snsSteps(cal, sns({ use: m(0, { level: 150 }) }))[0].v, -5, '50% over the national level is 50% more in the bad direction');
  assert.equal(E.snsSteps(cal, sns({ night: m(0.1, { level: 0.3 }) }))[0].v, -6);
  assert.equal(E.snsSteps(cal, sns({ use: m(0.1, { level: 50 }) }))[0].v, -1, 'below the level adds nothing');
  assert.equal(E.snsSteps(cal, sns({ use: m(0.1, { level: null }) }))[0].v, -1);
  assert.equal(E.snsSteps(FIX, sns({ use: m(0.1, { level: 500 }) }))[0].v, -1, 'no national level, no level term');
});

test('in the engine: steps go to M8 with their names, after every statistic step', () => {
  const r = E.stage2(KR, { credit: 700, sns: sns({ use: m(0.5), care: m(-0.2), width: m(0.1) }) });
  assert.deepEqual(snsSteps(r).map(s => s.f), ['snsUse', 'snsCare', 'snsWidth']);
  assert.deepEqual(snsSteps(r).map(s => s.v), [-5, -2, 1]);
  snsSteps(r).forEach(s => assert.deepEqual(Object.keys(s.x).sort(), ['change', 'own'].sort()));
  const plain = E.stage2(KR, { credit: 700 });
  assert.equal(r.m.M8, plain.m.M8 - 6);
});

test('without SNS, or with none enough, the result is what it was', () => {
  const a = E.stage2(KR, { credit: 700 }), b = E.stage2(KR, { credit: 700, sns: sns() });
  assert.deepEqual(b, a); assert.equal(a.shared, undefined);
  assert.deepEqual(E.stage2(KR, {}).trace2, {});
});

test('the inputs are not changed', () => {
  const s1 = freeze(JSON.parse(JSON.stringify(KR))), s2 = freeze({ sns: sns({ use: m(1), night: m(0.2, { level: 0.4 }) }) });
  assert.doesNotThrow(() => E.stage2(s1, s2));
});

test('r.shared is the result as if the SNS steps were absent; everything else keeps them', () => {
  const s2 = { credit: 700, sns: sns({ use: m(1.2), night: m(1.2), harsh: m(0.6) }) };
  const r = E.stage2(KR, s2), plain = E.stage2(KR, { credit: 700 });
  assert.equal(sum(snsSteps(r)), -30);
  assert.deepEqual(r.shared, { mi: plain.mi, top: plain.top, shares: plain.shares, idx: plain.idx, idxLo: plain.idxLo, idxHi: plain.idxHi });
  assert.ok(r.idx > plain.idx, 'the overall index on the device counts SNS');
  assert.ok(r.mi.M8 > plain.mi.M8);
});

test('calibration: the sns block is checked and only what the engine needs is shipped', () => {
  const manual = () => JSON.parse(fs.readFileSync(path.join(__dirname, '../data/calib/stage2.json'), 'utf8'));
  const b = S2.build(manual()).sns;
  assert.deepEqual(b, { c: 10, itemMin: -12, itemMax: 5, totalMin: -40, totalMax: 15,
    level: { useMin: 180, nightShare: null, year: manual().sns.level.year, org: manual().sns.level.org } });
  const bad = (f) => { const x = manual(); f(x.sns); return () => S2.build(x); };
  assert.throws(bad(s => { s.c = 0; }), /sns/);
  assert.throws(bad(s => { s.itemMin = 3; }), /sns/);
  assert.throws(bad(s => { s.totalMax = 'x'; }), /sns/);
  assert.throws(bad(s => { s.level.useMin = -5; }), /sns/);
  assert.throws(bad(s => { delete s.level; }), /sns/);
  assert.throws(bad(s => { s.level.sources = []; }), /source/, 'a level with no source is refused');
  assert.throws(bad(s => { s.level.sources = s.level.sources.filter(x => x.kind === 'paper'); }), /source/, 'papers alone are not enough');
  assert.throws(bad(s => { s.level.sources[0].url = ''; }), /source/);
  assert.throws(bad(s => { s.level.nightShare = 0.2; }), /nightShare/, 'no night level without a night source');
  const off = manual(); off.sns.level.useMin = null; off.sns.level.sources = [];
  assert.equal(S2.build(off).sns.level.useMin, null);
});
