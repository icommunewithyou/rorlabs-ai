'use strict';
/* Incheon's new districts (2026-07-01) borrow the former district's statistics; the old names keep scoring as before. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const E = require('../../api/engine.js');
const RORDistricts = require('../../site/assets/kr-districts.js');
const wrn = require('../../api/wrn.js');
const GROUPS = require('../../api/visit-groups.js');
const { rekeyIncheon, withoutSplit } = require('../rekey-hotspots.js');
const { place } = require('../hotspot-geo.js');

const SIDO = '인천광역시';
const PAIRS = [['제물포구', '동구'], ['영종구', '중구'], ['서해구', '서구'], ['검단구', '서구']];
const BASE = { age: 40, sex: 'f' };
const stripSgg = (r) => JSON.parse(JSON.stringify(r, (k, v) => (k === 'sgg' ? undefined : v)));

test('the alias table is exact', () => {
  assert.deepStrictEqual(E.KR_ALIAS, {
    '인천광역시|제물포구': '동구', '인천광역시|영종구': '중구', '인천광역시|서해구': '서구', '인천광역시|검단구': '서구'
  });
  assert.strictEqual(E.districtKey(SIDO, '제물포구'), SIDO + '|동구');
  assert.strictEqual(E.districtKey(SIDO, '연수구'), SIDO + '|연수구');
  assert.strictEqual(E.districtKey(SIDO, ''), null);
  assert.strictEqual(E.districtKey(SIDO, null), null);
});

test("new Incheon districts borrow the former district's statistics", () => {
  for (const [neu, old] of PAIRS) {
    const a = E.stage1(Object.assign({ sido: SIDO, sgg: neu }, BASE)), b = E.stage1(Object.assign({ sido: SIDO, sgg: old }, BASE));
    assert.deepStrictEqual(stripSgg(a), stripSgg(b), neu + ' = ' + old);
    assert.strictEqual(E.districtEffect(SIDO, neu).level, 'district', neu);
    assert.strictEqual(E.healthEffect(SIDO, neu).level, 'district', neu);
    assert.strictEqual(E.hazardEffect(SIDO, neu).level, 'district', neu);
  }
});

test('old Incheon names still score as before', () => {
  const RD = require('../../api/region-data.js'), HD = require('../../api/health-data.js'), FD = require('../../api/fire-data.js');
  for (const g of ['중구', '동구', '서구']) {
    assert.strictEqual(E.districtKey(SIDO, g), SIDO + '|' + g);
    assert.ok(RD.d[SIDO + '|' + g], 'region ' + g);
    assert.ok(HD.d[SIDO + '|' + g], 'health ' + g);
    assert.ok(FD.d[SIDO + '|' + g], 'fire ' + g);
    assert.strictEqual(E.districtEffect(SIDO, g).level, 'district', g);
    assert.strictEqual(E.healthEffect(SIDO, g).level, 'district', g);
    assert.strictEqual(E.hazardEffect(SIDO, g).level, 'district', g);
    assert.strictEqual(E.districtEffect(SIDO, g).src, RD.d[SIDO + '|' + g]);
  }
});

/* the table as the builder makes it, before the split (the file on disk is already split) */
const hotspot = () => withoutSplit(JSON.parse(JSON.stringify(require('../../site/assets/hotspot-data.js'))));

test('the hotspot table is split by place', () => {
  const src = hotspot(), before = JSON.stringify(src.d[SIDO + '|서구']);
  const d = rekeyIncheon(src, RORDistricts.find);
  assert.strictEqual(JSON.stringify(src.d[SIDO + '|서구']), before, 'input not mutated');
  assert.strictEqual(JSON.stringify(d.d[SIDO + '|서구']), before, 'old key unchanged');
  for (const g of ['서해구', '검단구']) {
    for (const p of d.d[SIDO + '|' + g].top) assert.strictEqual(RORDistricts.find(p[4], p[5]).sgg, g, p[0]);
  }
  assert.strictEqual(d.d[SIDO + '|서해구'].n + d.d[SIDO + '|검단구'].n, d.d[SIDO + '|서구'].n);
  for (const g of ['제물포구', '영종구']) assert.deepStrictEqual(d.d[SIDO + '|' + g], { n: 0, ocrn: 0, dth: 0, top: [] }, g);
  for (const g of ['서해구', '검단구']) assert.ok(!('prev' in d.d[SIDO + '|' + g]), g + ' has no prev');
  assert.ok(d.d[SIDO + '|중구'] && d.d[SIDO + '|동구']);
});

function loadRisk(lang) {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'ror-risk.js'), 'utf8');
  const R = { _: { T: {}, el() {}, esc: (s) => s }, engine: {} };
  const win = { RORLabs: R };
  vm.runInNewContext(src, { window: win, document: { documentElement: { lang }, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }), head: { appendChild() {} }, getElementById: () => null, querySelector: () => null }, setTimeout });
  return R;
}

test('a re-keyed hotspot entry reads without a last-year figure', () => {
  const m = { span: '2022~2024', prevYear: 2023 }, st = { n: 70 };
  for (const lang of ['ko', 'en']) {
    const R = loadRisk(lang);
    assert.strictEqual(typeof R._hsP, 'function', lang);
    const t = R._hsP({ n: 2, ocrn: 20, dth: 3, top: [] }, m, st, '인천');
    assert.ok(!/undefined|NaN/.test(t), lang + ': ' + t);
    assert.ok(/2/.test(t));
    assert.ok(/\b1\b|1곳/.test(R._hsP({ n: 2, prev: 1, top: [] }, m, st, '인천')), lang + ' keeps prev when it is a number');
  }
});

test('Incheon warnings cover the new districts', () => {
  const all = { sido: SIDO, parts: null };
  for (const g of ['제물포구', '영종구', '서해구', '검단구', '서구']) assert.ok(wrn.covers(all, { sido: SIDO, sgg: g }), g);
  const ganghwa = { sido: SIDO, parts: ['강화'] };
  assert.strictEqual(wrn.covers(ganghwa, { sido: SIDO, sgg: '검단구' }), null);
  assert.ok(wrn.covers(ganghwa, { sido: SIDO, sgg: '강화군' }));
});

test('retired Incheon districts are still counted', () => {
  const k = GROUPS.koreaPlaces(E);
  assert.ok(k.districts['인천광역시 서구'], 'retired name stays known');
  assert.ok(k.districts['인천광역시 검단구'], 'new name known');
  assert.deepStrictEqual(k.districts['인천광역시 서구'], ['서구', SIDO, '인천광역시 서구']);
  assert.strictEqual(Object.keys(k.districts).length, 233, '230 current + 3 retired (중구·동구·서구)');
});

test('retired Incheon names are known to the engine and to the hotspot builders', () => {
  assert.deepStrictEqual(E.retiredDistricts(SIDO).slice().sort(), ['동구', '서구', '중구']);
  assert.deepStrictEqual(E.retiredDistricts('서울특별시'), []);
  for (const g of ['서구', '중구', '동구', '남구']) {
    const want = g === '남구' ? SIDO + '|미추홀구' : SIDO + '|' + g;
    assert.strictEqual(place({ mtrpl_lcgv_nm: '인천', basic_lcgv_nm: g }), want, g);
  }
  assert.throws(() => place({ mtrpl_lcgv_nm: '인천', basic_lcgv_nm: '없는구' }), /unknown 시군구/);
});

test('rekeyIncheon adds to a new key the source already has, and refuses to undercount', () => {
  const pt = (name, o, dth, idx, lat, lon) => [name, o, dth, idx, lat, lon];
  const src = hotspot();
  const g = '서해구', at = src.d[SIDO + '|서구'].top.find(p => RORDistricts.find(p[4], p[5]).sgg === g);
  src.d[SIDO + '|' + g] = { n: 1, ocrn: 5, dth: 0, prev: 0, top: [pt('직접', 5, 0, 99, 37.5, 126.6)] };
  const d = rekeyIncheon(src, RORDistricts.find);
  assert.strictEqual(d.d[SIDO + '|' + g].n, 1 + (at ? 1 : 0));
  assert.strictEqual(d.d[SIDO + '|' + g].top[0][0], '직접', 'sorted by index, capped');
  assert.strictEqual(d.d[SIDO + '|' + g].prev, 0, 'its own fields stay');
  const bad = hotspot(); bad.d[SIDO + '|서구'].n = 9;
  assert.throws(() => rekeyIncheon(bad, RORDistricts.find), /undercount/);
});

test('rekeying twice gives the same table', () => {
  const once = rekeyIncheon(hotspot(), RORDistricts.find);
  assert.deepStrictEqual(rekeyIncheon(withoutSplit(once), RORDistricts.find), once);
});
