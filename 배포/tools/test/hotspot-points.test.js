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

test('KoROAD zones: all five kinds, radius 150, in every 시·도', () => {
  const koroad = POINTS.p.slice(MOLIT_COUNT);
  for (const p of koroad) { assert.ok(KINDS.includes(p[7])); assert.strictEqual(p[8], 150); }
  for (const k of KINDS) assert.ok(koroad.some(p => p[7] === k), k);
  const E = require('../../api/engine.js');
  assert.deepStrictEqual([...new Set(koroad.map(p => p[6].split('|')[0]))].sort(), E.dataSidos().slice().sort());
  assert.ok(POINTS.meta.source.includes('도로교통공단'));
});

test('the points file is built from the newest zone files, each zone once', () => {
  const rows = KINDS.map(k => {
    const files = fs.readdirSync(KOROAD_DIR).filter(f => new RegExp('^zones-' + k + '-\\d{4}\\.json$').test(f)).sort();
    return JSON.parse(fs.readFileSync(path.join(KOROAD_DIR, files[files.length - 1]), 'utf8'));
  });
  rows.forEach((r, i) => {
    assert.strictEqual(new Set(r.map(x => x.afos_fid)).size, r.length, KINDS[i]);
    const sorted = l => l.map(x => JSON.stringify(x)).sort();
    assert.deepStrictEqual(sorted(POINTS.p.filter(p => p[7] === KINDS[i]).map(p => p.slice(1))), sorted(F().toPoints(r, KINDS[i])), KINDS[i]);
  });
});

test('the switch names where the places come from, with a link to the data (the condition of 도로교통공단)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../site/assets/ror-places.js'), 'utf8');
  const said = [...src.matchAll(/visSrc:'([^']*)'/g)].map(m => m[1]);
  assert.strictEqual(said.length, 2);
  for (const s of said) assert.match(s, /<a href="https:\/\/opendata\.koroad\.or\.kr\/" target="_blank" rel="noopener" style="text-decoration:underline">[^<]*TAAS[^<]*<\/a>/);
  assert.ok(said[0].includes('한국도로교통공단') && said[0].includes('국토교통부'));
  assert.match(src, /el\('p','ob-h',T\.visSrc\)/);
});

const F = () => require('../fetch-koroad-hotspots.js');
const fixture = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'koroad-child-response.json'), 'utf8'));
const EP = { kind: 'child', path: 'child', year: 2025, code: '2026124' };
const ROW = (id, o) => ({ ...fixture().items.item[0], afos_fid: id, ...o });
const body = (rows, o) => ({ status: 200, text: JSON.stringify({ resultCode: '00', resultMsg: 'NORMAL_CODE', totalCount: rows.length, numOfRows: rows.length, pageNo: 1, items: { item: rows }, ...o }) });

test('a real answer becomes points: numbers, not text, and the place under the name the site uses', () => {
  const pts = F().toPoints(F().parseItems(fixture()), 'child');
  assert.deepStrictEqual(pts[0], ['서울 강남구 역삼동(한솔인유로온누리약국 부근)', 37.49927, 127.04861, 3, 0, '서울특별시|강남구', 'child', 150]);
  const key = n => F().zoneKey({ sido_sgg_nm: n });
  assert.strictEqual(key('경기 화성시 동탄구1'), '경기도|화성시');
  assert.strictEqual(key('충북 청주시 흥덕구12'), '충청북도|청주시');
  assert.strictEqual(key('인천 제물포구3'), '인천광역시|제물포구');
  assert.strictEqual(key('전남광주통합특별시 여수시1'), '전라남도|여수시');
  assert.strictEqual(key('전남광주통합특별시 광산구1'), '광주광역시|광산구');
  assert.strictEqual(key('세종1'), '세종특별자치시|');
  assert.throws(() => key('서울 없는구1'), /없는구/);
  assert.throws(() => key('어디 강남구1'), /어디/);
});

test('the service codes are the ones of the official list: one per kind, a district code for every place of the site', () => {
  const { ENDPOINTS, DISTRICTS } = F(), E = require('../../api/engine.js');
  assert.deepStrictEqual(ENDPOINTS.map(e => e.kind), KINDS);
  for (const e of ENDPOINTS) assert.match(e.code, /^\d{7}$/);
  assert.strictEqual(new Set(DISTRICTS.map(d => d.siDo + d.guGun)).size, DISTRICTS.length);
  for (const sido of Object.keys(E.KR_REGIONS)) for (const { name } of E.regionList(sido)) {
    if (sido === '세종특별자치시') continue;
    assert.ok(DISTRICTS.some(d => d.sido === sido && d.name.startsWith(name)), sido + ' ' + name);
  }
  assert.deepStrictEqual(DISTRICTS.filter(d => /^화성시./.test(d.name)).map(d => d.guGun), ['591', '593', '595', '597']);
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

test('the key goes in as it was given, encoded once', () => {
  const q = k => F().pageUrl(k, EP, '11', '680', 1);
  assert.ok(q('ab%2Bc%3D').includes('authKey=ab%2Bc%3D&'));
  assert.ok(q('ab+c=').includes('authKey=ab%2Bc%3D&'));
  const u = new URL(q('k'));
  assert.strictEqual(u.origin + u.pathname, 'https://opendata.koroad.or.kr/data/rest/frequentzone/child');
  assert.deepStrictEqual(['searchYearCd', 'siDo', 'guGun', 'type', 'pageNo'].map(n => u.searchParams.get(n)), ['2026124', '11', '680', 'json', '1']);
});

test('errors stop the run; "no data" is no error, and rows sent along with it are kept', () => {
  const { parseItems, KeyError } = F();
  for (const c of ['20', '22', '30', '31', '32']) assert.throws(() => parseItems({ resultCode: c, resultMsg: 'X' }), KeyError);
  assert.throws(() => parseItems({ resultCode: '10', resultMsg: 'INVALID_REQUEST_PARAMETER_ERROR' }), e => /10/.test(e.message) && !(e instanceof KeyError));
  assert.throws(() => parseItems({ foo: 1 }), /예상하지 못한/);
  assert.throws(() => parseItems({ resultCode: '00', items: { item: [{ spot_nm: 'x' }] } }), /afos_fid/);
  assert.deepStrictEqual(parseItems({ resultCode: '03', totalCount: 0, items: { item: [] } }), []);
  assert.deepStrictEqual(parseItems({ resultCode: '03' }), []);
  assert.strictEqual(parseItems({ resultCode: '03', totalCount: 0, items: { item: [ROW(1)] } }).length, 1);
});

test('fewer rows than the service counts stop the run; more than it counts are all kept', async () => {
  const { districtRows } = F();
  await assert.rejects(districtRows(async () => body([ROW(1)], { totalCount: 3 }), 'k', EP, '11', '680'), /1.*3/);
  assert.strictEqual((await districtRows(async () => body([ROW(1), ROW(2), ROW(3)], { totalCount: 1 }), 'k', EP, '41', '194')).length, 3);
  const full = Array.from({ length: 1000 }, (_, i) => ROW(i)), pages = [];
  const http = async u => { const p = new URL(u).searchParams.get('pageNo'); pages.push(p); return p === '1' ? body(full, { totalCount: 1001 }) : body([ROW(1000)], { totalCount: 1001 }); };
  assert.strictEqual((await districtRows(http, 'k', EP, '11', '680')).length, 1001);
  assert.deepStrictEqual(pages, ['1', '2']);
});

test('the whole country: every district once, a zone sent for two districts counted once', async () => {
  const { kindRows, DISTRICTS } = F(), asked = [];
  const http = async u => {
    const q = new URL(u).searchParams; asked.push(q.get('siDo') + q.get('guGun'));
    if (q.get('siDo') === '41' && ['192', '194', '196'].includes(q.get('guGun'))) return body([ROW(9, { bjd_cd: '4119210100' }), ROW(5, { bjd_cd: '4119410200' })], { totalCount: 1 });
    return body([], { resultCode: '03' });
  };
  const rows = await kindRows(http, 'k', EP);
  assert.deepStrictEqual(asked.slice().sort(), DISTRICTS.map(d => d.siDo + d.guGun).sort());
  assert.deepStrictEqual(rows.map(r => r.afos_fid), [5, 9]);
  assert.ok(rows.every(r => !('geom_json' in r)));
});

test('a zone in a district we never asked for, or no zone at all, stops the run', async () => {
  const { kindRows } = F();
  await assert.rejects(kindRows(async () => body([ROW(1, { bjd_cd: '4199910100' })]), 'k', EP), /41999/);
  await assert.rejects(kindRows(async () => body([], { resultCode: '03' }), 'k', EP), /child/);
});
