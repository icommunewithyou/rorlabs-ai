/* Download 도로교통공단(KoROAD) 다발지역 lists from 공공데이터포털 into tools/data/koroad/.
   Usage: node tools/fetch-koroad-hotspots.js     (key: DATA_GO_KR_KEY or HIRA_API_KEY in tools/.env)
   Five services (어린이·노인·자전거·결빙·법규위반 보호구역 다발지역), each needs its own 활용신청 on data.go.kr.
   Saves tools/data/koroad/zones-<kind>-<year>.json (newest searchYearCd that answers). Fields used downstream:
   spot_nm, la_crd, lo_crd, occrrnc_cnt, dth_dnv_cnt, sido_sgg_nm. build-hotspot-points.js appends them to the points file.
   UNCONFIRMED until the first live run: the siDo / guGun code scheme and the field names. Seoul's guGun codes are listed
   below; for every other 시·도 the whole 시·도 is requested without guGun. Every result set is checked against totalCount
   (a short set throws), so a wrong scheme fails loudly rather than saving a partial file. */
'use strict';
const fs = require('fs');
const path = require('path');

const BASE = 'https://apis.data.go.kr/B552061/';
const OUT = path.join(__dirname, 'data', 'koroad');
const ZONE_RADIUS = 150;
const PAGE_ROWS = 1000;
const SIDO_CODES = ['11', '26', '27', '28', '29', '30', '31', '36', '41', '43', '44', '46', '47', '48', '50', '51', '52'];
/* KoROAD guGun codes by siDo; a siDo missing here is requested whole (guGun omitted). Seoul: 법정동 시·군·구 codes. */
const GUGUN = { 11: ['110', '140', '170', '200', '215', '230', '260', '290', '305', '320', '350', '380', '410', '440', '470', '500', '530', '545', '560', '590', '620', '650', '680', '710', '740'] };
const KEY_ERROR_CODES = ['20', '22', '30', '31', '32'];
const NO_DATA_CODE = '03';
const ENDPOINTS = [
  { kind: 'child', svc: 'frequentzoneChild', op: 'getRestFrequentzoneChild' },
  { kind: 'old', svc: 'frequentzoneOldman', op: 'getRestFrequentzoneOldman' },
  { kind: 'bike', svc: 'frequentzoneBicycle', op: 'getRestFrequentzoneBicycle' },
  { kind: 'ice', svc: 'frequentzoneFreezing', op: 'getRestFrequentzoneFreezing' },
  { kind: 'lg', svc: 'frequentzoneLg', op: 'getRestFrequentzoneLg' }
];
const REQUIRED = ['spot_nm', 'la_crd', 'lo_crd', 'occrrnc_cnt', 'dth_dnv_cnt'];

class KeyError extends Error {}

/* A response body (parsed JSON) → raw rows. Throws on a service/key error or when the expected fields are missing. */
function parseItems(json) {
  const hdr = json && json.cmmMsgHeader;
  if (hdr && hdr.returnReasonCode && hdr.returnReasonCode !== '00' && hdr.returnReasonCode !== NO_DATA_CODE) {
    throw new (KEY_ERROR_CODES.includes(String(hdr.returnReasonCode)) ? KeyError : Error)('KoROAD 오류 returnReasonCode ' + hdr.returnReasonCode + (hdr.errMsg ? ' (' + hdr.errMsg + ')' : '') +
      ' — data.go.kr에서 이 API의 활용신청(등록)이 필요해요');
  }
  const code = json && (json.resultCode || json.returnReasonCode);
  if (code === NO_DATA_CODE || (hdr && hdr.returnReasonCode === NO_DATA_CODE)) return [];
  if (code && code !== '00') throw new (KEY_ERROR_CODES.includes(String(code)) ? KeyError : Error)('KoROAD 오류 코드 ' + code + (json.resultMsg ? ' (' + json.resultMsg + ')' : '') + ' — data.go.kr 활용신청을 확인하세요');
  if (!json || !('items' in json || 'totalCount' in json)) {
    throw new Error('예상하지 못한 응답이에요 (최상위 키: ' + Object.keys(json || {}).join(',') + ')');
  }
  const it = json.items && json.items.item;
  const rows = Array.isArray(it) ? it : it ? [it] : [];
  for (const r of rows) for (const f of REQUIRED) {
    if (!(f in r)) throw new Error('응답에 필드 ' + f + ' 가 없어요 — 필드 이름을 다시 확인하세요: ' + Object.keys(r).join(','));
  }
  return rows;
}

/* "서울특별시 종로구 …" → "서울특별시|종로구" */
function zoneKey(row) {
  const [sido, sgg] = String(row.sido_sgg_nm || row.spot_nm || '').trim().split(/\s+/);
  return (sido || '') + '|' + (sgg || '');
}

/* rows → [name, lat, lon, accidents, deaths, "시도|시군구", kind, radius] (id is assigned by the builder) */
function toPoints(rows, kind) {
  return rows.map(r => [String(r.spot_nm).trim(), +r.la_crd, +r.lo_crd, +r.occrrnc_cnt, +r.dth_dnv_cnt, zoneKey(r), kind, ZONE_RADIUS]);
}

function key() {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY;
  const env = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  const m = env.match(/^(?:DATA_GO_KR_KEY|HIRA_API_KEY)=(.*)$/m); if (!m) throw new Error('no data.go.kr key in tools/.env');
  return m[1].trim();
}

const httpGet = async url => { const res = await fetch(url); return { status: res.status, text: await res.text() }; };

function pageUrl(apiKey, ep, year, siDo, guGun, pageNo) {
  const q = { searchYearCd: year, siDo, type: 'json', numOfRows: PAGE_ROWS, pageNo };
  if (guGun) q.guGun = guGun;
  return BASE + ep.svc + '/' + ep.op + '?serviceKey=' + encodeURIComponent(apiKey) + '&' + new URLSearchParams(q);
}

async function page(http, apiKey, ep, year, siDo, guGun, pageNo) {
  const res = await http(pageUrl(apiKey, ep, year, siDo, guGun, pageNo));
  if (res.status === 401 || res.status === 403) throw new KeyError('HTTP ' + res.status + ' — 서비스 키가 이 API에 등록되지 않았어요 (data.go.kr 활용신청 필요: ' + ep.svc + ')');
  if (res.status < 200 || res.status >= 300) throw new Error('HTTP ' + res.status + ' ' + ep.svc);
  let json;
  try { json = JSON.parse(res.text); } catch (e) {
    if (/SERVICE.?KEY|<returnReasonCode>30/i.test(res.text)) throw new KeyError('서비스 키가 이 API에 등록되지 않았어요 (data.go.kr 활용신청 필요: ' + ep.svc + ')');
    throw new Error('HTTP ' + res.status + ' ' + ep.svc + ': 응답을 읽을 수 없어요');
  }
  return { rows: parseItems(json), total: +json.totalCount || 0 };
}

/* every page of one (year, siDo, guGun); throws when the rows do not add up to totalCount */
async function allRows(http, apiKey, ep, year, siDo, guGun) {
  const first = await page(http, apiKey, ep, year, siDo, guGun, 1); let rows = first.rows;
  for (let p = 2; rows.length < first.total; p++) { const n = await page(http, apiKey, ep, year, siDo, guGun, p); if (!n.rows.length) break; rows = rows.concat(n.rows); }
  if (rows.length !== first.total) throw new Error(ep.svc + ' ' + year + ' siDo ' + siDo + (guGun ? ' guGun ' + guGun : '') + ': ' + rows.length + '행만 받았어요 (totalCount ' + first.total + ') — 코드 체계를 확인하세요');
  return rows;
}

/* all rows of one year: every siDo, and every guGun where the table has them */
async function yearRows(http, apiKey, ep, year) {
  const rows = [];
  for (const s of SIDO_CODES) for (const g of GUGUN[s] || [null]) rows.push(...await allRows(http, apiKey, ep, year, s, g));
  return rows;
}

async function main() {
  const apiKey = key(), thisYear = new Date().getFullYear();
  fs.mkdirSync(OUT, { recursive: true });
  for (const ep of ENDPOINTS) {
    let saved = false;
    for (let y = thisYear; y >= thisYear - 6 && !saved; y--) {
      const rows = await yearRows(httpGet, apiKey, ep, y);
      if (!rows.length) continue;
      fs.writeFileSync(path.join(OUT, 'zones-' + ep.kind + '-' + y + '.json'), JSON.stringify(rows));
      console.log(ep.kind, y, rows.length); saved = true;
    }
    if (!saved) console.log(ep.kind, '— 응답한 연도가 없어요');
  }
  console.log('done');
}

module.exports = { GUGUN, SIDO_CODES, ENDPOINTS, allRows, yearRows, pageUrl, ZONE_RADIUS, KeyError, parseItems, toPoints, zoneKey };
if (require.main === module) main().catch(e => { console.error(e instanceof KeyError ? '[KoROAD 키 오류] ' + e.message : e.message); process.exit(1); });
