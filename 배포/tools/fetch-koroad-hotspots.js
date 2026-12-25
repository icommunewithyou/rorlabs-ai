/* Download 한국도로교통공단(KoROAD) 교통사고 다발지역 from its own portal into tools/data/koroad/.
   Usage: node tools/fetch-koroad-hotspots.js [kind …]   (key: KOROAD_KEY env or in tools/.env, one for all five services)
   보행어린이 · 보행노인 · 자전거 · 결빙 · 지자체별 (the three worst places of each 시·군·구), each a REST service that has to be
   applied for at https://opendata.koroad.or.kr/ (2,000 calls a day for each; one run makes about 270 for each).
   Saves tools/data/koroad/zones-<kind>-<year>.json, without the drawn outline (geom_json). build-hotspot-points.js reads them.
   One request at a time with a pause: the portal answers HTTP 400 to many at once. All five take about five minutes; each
   kind is saved when it is complete, so after a stop only the missing ones have to be asked for again.
   A new year: put its searchYearCd codes from the portal's code list into tools/data/koroad/codes.json.
   How the service answers (seen 2026-12-25): asked for one 구 of a city it sends the zones of the whole city, while totalCount
   counts that 구 alone, so the code can even be '03' (no data) with rows. Zones are therefore told apart by afos_fid. */
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../api/engine.js');
const { SIDO } = require('./hotspot-geo.js');
const CODES = require('./data/koroad/codes.json');

const BASE = 'https://opendata.koroad.or.kr/data/rest/frequentzone/';
const OUT = path.join(__dirname, 'data', 'koroad');
const ZONE_RADIUS = 150;                             /* metres; the outlines the service draws reach 134-185 m, 지자체별 94-145 m */
const PAGE_ROWS = 1000, PAUSE_MS = 120, TIMEOUT_MS = 30000;
const OK_CODE = '00', NO_DATA_CODE = '03', KEY_ERROR_CODES = ['20', '22', '30', '31', '32'];
const REQUIRED = ['afos_fid', 'bjd_cd', 'sido_sgg_nm', 'spot_nm', 'la_crd', 'lo_crd', 'occrrnc_cnt', 'dth_dnv_cnt'];
const PATHS = { child: 'child', old: 'oldman', bike: 'bicycle', ice: 'freezing', lg: 'lg' };
const ENDPOINTS = Object.keys(PATHS).map(kind => ({ kind, path: PATHS[kind], ...CODES.years[kind] }));
const DISTRICTS = Object.entries(CODES.districts).flatMap(([sido, d]) => Object.entries(d.guGun).map(([name, guGun]) => ({ sido, name, siDo: d.siDo, guGun })));

class KeyError extends Error {}

/* an answer (parsed JSON) → its rows; throws on an error code or when a field is missing */
function parseItems(json) {
  const code = json && json.resultCode;
  if (KEY_ERROR_CODES.includes(code)) throw new KeyError('KoROAD 오류 코드 ' + code + ' (' + json.resultMsg + ') — KOROAD_KEY와 opendata.koroad.or.kr의 승인 상태를 확인하세요');
  if (!code) throw new Error('예상하지 못한 응답이에요 (최상위 키: ' + Object.keys(json || {}).join(',') + ')');
  if (code !== OK_CODE && code !== NO_DATA_CODE) throw new Error('KoROAD 오류 코드 ' + code + ' (' + json.resultMsg + ')');
  const rows = [].concat((json.items && json.items.item) || []);
  for (const r of rows) for (const f of REQUIRED) {
    if (!(f in r)) throw new Error('응답에 필드 ' + f + ' 가 없어요 — 필드 이름을 다시 확인하세요: ' + Object.keys(r).join(','));
  }
  return rows;
}

/* "경기 화성시 동탄구1" → "경기도|화성시", under the 시·도 names the statistics use (광주·전남 before they merged) */
function zoneKey(row) {
  const [s, g] = String(row.sido_sgg_nm).trim().replace(/\d+$/, '').split(/\s+/);
  const sido = SIDO[s] || s;
  if (!E.regionList(sido).length) throw new Error('unknown 시도 ' + row.sido_sgg_nm);
  if (sido === '세종특별자치시') return sido + '|';
  if (!E.regionList(sido).some(x => x.name === g)) throw new Error('unknown 시군구 ' + row.sido_sgg_nm);
  return E.dataSido(sido, g) + '|' + g;
}

/* rows → [name, lat, lon, accidents, deaths, "시도|시군구", kind, radius] (id is assigned by the builder) */
function toPoints(rows, kind) {
  return rows.map(r => [String(r.spot_nm).trim(), +(+r.la_crd).toFixed(5), +(+r.lo_crd).toFixed(5), +r.occrrnc_cnt, +r.dth_dnv_cnt, zoneKey(r), kind, ZONE_RADIUS]);
}

function key() {
  if (process.env.KOROAD_KEY) return process.env.KOROAD_KEY.trim();
  const m = fs.readFileSync(path.join(__dirname, '.env'), 'utf8').match(/^KOROAD_KEY=(.+)$/m);
  if (!m || !m[1].trim()) throw new Error('no KOROAD_KEY in tools/.env');
  return m[1].trim();
}

const httpGet = async url => { await new Promise(go => setTimeout(go, PAUSE_MS)); const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }); return { status: res.status, text: await res.text() }; };

/* the portal hands the key out already URL-encoded */
function pageUrl(apiKey, ep, siDo, guGun, pageNo) {
  return BASE + ep.path + '?authKey=' + (apiKey.includes('%') ? apiKey : encodeURIComponent(apiKey)) + '&' +
    new URLSearchParams({ searchYearCd: ep.code, siDo, guGun, type: 'json', numOfRows: PAGE_ROWS, pageNo });
}

/* every row the service sends for one district; throws when they are fewer than it counts */
async function districtRows(http, apiKey, ep, siDo, guGun) {
  const where = ep.kind + ' ' + ep.year + ' siDo ' + siDo + ' guGun ' + guGun;
  let rows = [], total = 0;
  for (let pageNo = 1; ; pageNo++) {
    const res = await http(pageUrl(apiKey, ep, siDo, guGun, pageNo));
    if (res.status !== 200) throw new Error('HTTP ' + res.status + ' ' + where);
    let json;
    try { json = JSON.parse(res.text); } catch (e) { throw new Error('응답을 읽을 수 없어요: ' + where); }
    const got = parseItems(json);
    total = Math.max(total, +json.totalCount || 0); rows = rows.concat(got);
    if (got.length < PAGE_ROWS) break;
  }
  if (rows.length < total) throw new Error(where + ': ' + rows.length + '행만 받았어요 (totalCount ' + total + ')');
  return rows;
}

/* every zone of one kind in the country, once each, in the order of its number */
async function kindRows(http, apiKey, ep) {
  const zones = new Map(), asked = new Set(DISTRICTS.map(d => d.siDo + d.guGun));
  for (const d of DISTRICTS) for (const { geom_json, ...row } of await districtRows(http, apiKey, ep, d.siDo, d.guGun)) zones.set(row.afos_fid, row);
  const rows = [...zones.values()].sort((a, b) => a.afos_fid - b.afos_fid);
  if (!rows.length) throw new Error(ep.kind + ' ' + ep.year + ': 받은 구역이 없어요 — codes.json의 연도 코드를 확인하세요');
  const unknown = rows.filter(r => !asked.has(String(r.bjd_cd).slice(0, 5)));
  if (unknown.length) throw new Error('codes.json에 없는 시군구가 있어요: ' + [...new Set(unknown.map(r => String(r.bjd_cd).slice(0, 5) + ' ' + r.sido_sgg_nm))].join(', '));
  return rows;
}

async function main(kinds) {
  const apiKey = key(), wrong = kinds.filter(k => !PATHS[k]);
  if (wrong.length) throw new Error('unknown kind ' + wrong.join(', ') + ' (' + Object.keys(PATHS).join(', ') + ')');
  for (const ep of ENDPOINTS.filter(e => !kinds.length || kinds.includes(e.kind))) {
    const rows = await kindRows(httpGet, apiKey, ep);
    fs.writeFileSync(path.join(OUT, 'zones-' + ep.kind + '-' + ep.year + '.json'), '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
    console.log(ep.kind, ep.year, rows.length);
  }
}

module.exports = { ENDPOINTS, DISTRICTS, ZONE_RADIUS, KeyError, parseItems, zoneKey, toPoints, pageUrl, districtRows, kindRows };
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e instanceof KeyError ? '[KoROAD 키 오류] ' + e.message : e.message); process.exit(1); });
