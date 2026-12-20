'use strict';
/* engine 3.2: fine dust and near-source industry/incinerators (api/air-data.js) take a share of the M7 area. */
const test = require('node:test');
const assert = require('node:assert');
const E = require('../../api/engine.js');
const AIR = require('../../api/air-data.js');
const FIRE = require('../../api/fire-data.js');
const CAL = require('../../api/calib-data.js');
const { place, RR10, CF } = require('../build-air.js');

test('air table has a row for every district the fire table has', () => {
  const miss = Object.keys(FIRE.d).filter(k => !AIR.d[k]);
  assert.deepStrictEqual(miss, []);
});

test('air rows are sane: PM2.5 in range, near-source addition capped, rr positive', () => {
  for (const k in AIR.d) {
    const o = AIR.d[k];
    assert.ok(o.pm > 3 && o.pm < 40, k + ' pm ' + o.pm);
    assert.ok(o.dpm >= 0 && o.dpm <= AIR.meta.capUg, k + ' dpm ' + o.dpm);
    assert.ok(o.rr > 0.1 && o.rr < 3, k + ' rr ' + o.rr);
  }
});

test('rr follows PAF = 1 − RR^(−(PM2.5 + Δ − CF)/10) against the national PAF', () => {
  const paf = pm => 1 - Math.pow(RR10, -Math.max(0, pm - CF) / 10);
  for (const k of ['서울특별시|서초구', '충청북도|단양군', '강원특별자치도|고성군']) {
    const o = AIR.d[k];
    assert.ok(Math.abs(paf(o.pm + o.dpm) / AIR.meta.pafNat - o.rr) < 0.02, k);
  }
});

test('industrial and cement districts rank above clean coastal ones', () => {
  assert.ok(AIR.d['인천광역시|동구'].rr > AIR.d['서울특별시|서초구'].rr);
  assert.ok(AIR.d['충청북도|단양군'].rr > 1);
  assert.ok(AIR.d['강원특별자치도|동해시'].dpm > AIR.d['강원특별자치도|고성군'].dpm);
  assert.ok(AIR.d['강원특별자치도|고성군'].rr < 0.6);
});

test('calibration moves the fine-dust share of health spending from M1 to M7', () => {
  const part = CAL.L.M7.parts.find(p => p.k === 'air'), out = CAL.L.M1.parts.find(p => p.k === 'airOut');
  assert.ok(part && out);
  assert.strictEqual(Math.round(part.won), Math.round(-out.won));
  assert.ok(Math.abs(CAL.disaster.air.s - part.won / CAL.L.M7.won) < 0.001);
  assert.ok(CAL.disaster.air.s + CAL.disaster.s <= 1);
  assert.ok(CAL.W.M7 > 0.03, 'M7 weight ' + CAL.W.M7);
});

test('hazard step mixes air, natural disaster and fire by their shares', () => {
  for (const [sido, sgg] of [['인천광역시', '동구'], ['강원특별자치도', '고성군'], ['서울특별시', '서초구']]) {
    const h = E.hazardEffect(sido, sgg);
    const want = h.sA * h.rrA + h.sD * h.rrD + (1 - h.sA - h.sD) * h.rrF;
    assert.ok(Math.abs(h.factor - want) < 0.002, sido + sgg);
    assert.strictEqual(h.air.level, 'district');
  }
  assert.ok(E.hazardEffect('인천광역시', '동구').v < E.hazardEffect('강원특별자치도', '고성군').v, 'dirtier air → lower M7 score');
});

test('merged 전남광주통합특별시 districts still find their air row', () => {
  const h = E.hazardEffect('전남광주통합특별시', '광양시');
  assert.strictEqual(h.air.level, 'district');
  assert.strictEqual(h.rrA, AIR.d['전라남도|광양시'].rr);
});

test('a 시·도 without a district falls back to the 시·도 air row', () => {
  const h = E.hazardEffect('경기도', null);
  assert.strictEqual(h.air.level, 'sido');
  assert.strictEqual(h.rrA, AIR.sido['경기도'].rr);
});

test('builder place() reads station and emission spellings', () => {
  assert.strictEqual(place('충청북도', '단양'), '충청북도|단양군');
  assert.strictEqual(place('경상북도', '군위'), '대구광역시|군위군');
  assert.strictEqual(place('세종특별자치시', '세종특별자치시'), '세종특별자치시|세종시');
  assert.strictEqual(place('경기도', '수원시장안구'), '경기도|수원시');
  assert.strictEqual(place('강원도', '영월군'), '강원특별자치도|영월군');
});

test('the U.S. stage 1 has no Korean hazard step', () => {
  const r = E.stage1({ age: 40, sex: 'm', occ: 0, house: 1, income: 4500, health: 1, housing: 1, country: 'US', fx: 1 });
  assert.ok(!(r.trace.M7 || []).some(s => s.f === 'hazard'));
});
