'use strict';
/* Hotspot points file (accident-hotspot visit checks on the device). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const TOOLS = path.join(__dirname, '..');
const POINTS = require('../../site/assets/hotspot-points.js');
const DISTRICT = require('../../site/assets/hotspot-data.js');
const MOLIT_COUNT = 671;
const KINDS = ['child', 'old', 'bike', 'ice', 'lg'];
const KOROAD_DIR = path.join(TOOLS, 'data', 'koroad');
const zoneFiles = fs.existsSync(KOROAD_DIR) ? fs.readdirSync(KOROAD_DIR).filter(f => /^zones-.*\.json$/.test(f)) : [];

test('points file has every 2024 MOLIT point', () => {
  const molit = POINTS.p.filter(p => p[7] === 'molit');
  assert.strictEqual(molit.length, MOLIT_COUNT);
  assert.strictEqual(POINTS.meta.year, 2024);
  assert.strictEqual(POINTS.meta.radius, 100);
  assert.ok(POINTS.meta.source.includes('국토교통부'));
});

test('ids are unique and the first 671 are the MOLIT points', () => {
  const ids = new Set(POINTS.p.map(p => p[0]));
  assert.strictEqual(ids.size, POINTS.p.length);
  POINTS.p.forEach((p, i) => assert.strictEqual(p[0], i + 1));
  assert.ok(POINTS.p.slice(0, MOLIT_COUNT).every(p => p[7] === 'molit'));
  const sorted = POINTS.p.slice(0, MOLIT_COUNT).map(p => p[6] + '\u0000' + p[1]);
  assert.deepStrictEqual(sorted, sorted.slice().sort());
});

test('KoROAD zones, when present, carry a kind from the five and radius 150', t => {
  const koroad = POINTS.p.slice(MOLIT_COUNT);
  if (!zoneFiles.length) { t.skip('no tools/data/koroad/zones-*.json yet (KoROAD key not registered)'); assert.strictEqual(koroad.length, 0); return; }
  assert.ok(koroad.length > 0);
  for (const p of koroad) { assert.ok(KINDS.includes(p[7])); assert.strictEqual(p[8], 150); }
});

test('fetch-koroad-hotspots parses a fixture response into points', () => {
  const { parseItems, ENDPOINTS } = require('../fetch-koroad-hotspots.js');
  assert.deepStrictEqual(ENDPOINTS.map(e => e.kind), KINDS);
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'koroad-child-response.json'), 'utf8'));
  const rows = parseItems(fixture);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0].spot_nm, '서울특별시 종로구 청운동(청운초등학교 부근)');
  assert.strictEqual(rows[0].la_crd, 37.5846);
  assert.strictEqual(rows[0].lo_crd, 126.9701);
  assert.strictEqual(rows[0].occrrnc_cnt, 4);
  assert.strictEqual(rows[0].dth_dnv_cnt, 1);
});

test('fetch-koroad-hotspots turns rows into points and reports key errors', () => {
  const { toPoints, parseItems } = require('../fetch-koroad-hotspots.js');
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'koroad-child-response.json'), 'utf8'));
  const pts = toPoints(parseItems(fixture), 'child');
  assert.deepStrictEqual(pts[0], ['서울특별시 종로구 청운동(청운초등학교 부근)', 37.5846, 126.9701, 4, 1, '서울특별시|종로구', 'child', 150]);
  assert.strictEqual(pts[1][5], '부산광역시|사하구');
  assert.throws(() => parseItems({ cmmMsgHeader: { returnReasonCode: '30', errMsg: 'SERVICE KEY IS NOT REGISTERED ERROR.' } }), /등록|registered|30/);
  assert.throws(() => parseItems({ items: { item: [{ spot_nm: 'x' }] } }), /la_crd/);
});

test('coordinates are in Korea', () => {
  for (const p of POINTS.p) {
    assert.ok(p[2] >= 33 && p[2] <= 39, p[1] + ' lat ' + p[2]);
    assert.ok(p[3] >= 124 && p[3] <= 132, p[1] + ' lon ' + p[3]);
  }
});

test('the district top-5 file agrees', () => {
  const entry = DISTRICT.d['서울특별시|종로구'].top.find(t => t[0] === '원남동사거리');
  const pt = POINTS.p.find(p => p[6] === '서울특별시|종로구' && p[1] === '원남동사거리');
  assert.ok(entry && pt);
  assert.strictEqual(pt[4], 17);
  assert.strictEqual(pt[5], 1);
  assert.strictEqual(pt[2], entry[4]);
  assert.strictEqual(pt[3], entry[5]);
});

test('building the district file still gives the same data', () => {
  const { tm2ll } = require('../hotspot-geo.js');
  const top = DISTRICT.d['서울특별시|종로구'].top.find(t => t[0] === '광화문 앞 삼거리');
  assert.deepStrictEqual(tm2ll(197952, 452852), [top[4], top[5]]);
});

test('fetch-koroad-hotspots stops on error codes and unknown shapes', () => {
  const { parseItems } = require('../fetch-koroad-hotspots.js');
  assert.throws(() => parseItems({ resultCode: '30', resultMsg: 'SERVICE KEY IS NOT REGISTERED' }), /30/);
  assert.throws(() => parseItems({ foo: 1 }), /예상하지 못한/);
  assert.deepStrictEqual(parseItems({ totalCount: 0 }), []);
});
