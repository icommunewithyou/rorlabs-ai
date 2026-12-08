/* Download 도로교통공단(KoROAD) 다발지역 lists from 공공데이터포털 into tools/data/koroad/.
   Usage: node tools/fetch-koroad-hotspots.js     (key: DATA_GO_KR_KEY or HIRA_API_KEY in tools/.env)
   Five services (어린이·노인·자전거·결빙·법규위반 보호구역 다발지역), each needs its own 활용신청 on data.go.kr.
   Saves tools/data/koroad/zones-<kind>-<year>.json (newest searchYearCd that answers). Fields used downstream:
   spot_nm, la_crd, lo_crd, occrrnc_cnt, dth_dnv_cnt, sido_sgg_nm. build-hotspot-points.js appends them to the points file. */
'use strict';
const fs = require('fs');
const path = require('path');

const BASE = 'https://apis.data.go.kr/B552061/';
const OUT = path.join(__dirname, 'data', 'koroad');
const ZONE_RADIUS = 150;
const SIDO_CODES = ['11', '26', '27', '28', '29', '30', '31', '36110', '41', '43', '44', '46', '47', '48', '50', '51', '52'];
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
  if (hdr && hdr.returnReasonCode && hdr.returnReasonCode !== '00') {
    throw new KeyError('KoROAD 오류 returnReasonCode ' + hdr.returnReasonCode + (hdr.errMsg ? ' (' + hdr.errMsg + ')' : '') +
      ' — data.go.kr에서 이 API의 활용신청(등록)이 필요해요');
  }
  const code = json && (json.resultCode || json.returnReasonCode);
  if (code && code !== '00') throw new KeyError('KoROAD 오류 코드 ' + code + (json.resultMsg ? ' (' + json.resultMsg + ')' : '') + ' — data.go.kr 활용신청을 확인하세요');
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

async function page(apiKey, ep, year, siDo, pageNo) {
  const u = BASE + ep.svc + '/' + ep.op + '?serviceKey=' + encodeURIComponent(apiKey) +
    '&' + new URLSearchParams({ searchYearCd: year, siDo, type: 'json', numOfRows: 1000, pageNo });
  const res = await fetch(u), text = await res.text();
  if (res.status === 401 || res.status === 403) throw new KeyError('HTTP ' + res.status + ' — 서비스 키가 이 API에 등록되지 않았어요 (data.go.kr 활용신청 필요: ' + ep.svc + ')');
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + ep.svc);
  let json;
  try { json = JSON.parse(text); } catch (e) {
    if (/SERVICE.?KEY|<returnReasonCode>30/i.test(text)) throw new KeyError('서비스 키가 이 API에 등록되지 않았어요 (data.go.kr 활용신청 필요: ' + ep.svc + ')');
    throw new Error('HTTP ' + res.status + ' ' + ep.svc + ': 응답을 읽을 수 없어요');
  }
  return { rows: parseItems(json), total: +json.totalCount || 0 };
}

async function allRows(apiKey, ep, year, siDo) {
  const first = await page(apiKey, ep, year, siDo, 1); let rows = first.rows;
  for (let p = 2; rows.length < first.total; p++) { const n = await page(apiKey, ep, year, siDo, p); if (!n.rows.length) break; rows = rows.concat(n.rows); }
  return rows;
}

async function main() {
  const apiKey = key(), thisYear = new Date().getFullYear();
  fs.mkdirSync(OUT, { recursive: true });
  for (const ep of ENDPOINTS) {
    let saved = false;
    for (let y = thisYear; y >= thisYear - 6 && !saved; y--) {
      const probe = await page(apiKey, ep, y, SIDO_CODES[0], 1);
      if (!probe.total) continue;
      const rows = [];
      for (const s of SIDO_CODES) rows.push(...await allRows(apiKey, ep, y, s));
      fs.writeFileSync(path.join(OUT, 'zones-' + ep.kind + '-' + y + '.json'), JSON.stringify(rows));
      console.log(ep.kind, y, rows.length); saved = true;
    }
    if (!saved) console.log(ep.kind, '— 응답한 연도가 없어요');
  }
  console.log('done');
}

module.exports = { ENDPOINTS, ZONE_RADIUS, KeyError, parseItems, toPoints, zoneKey };
if (require.main === module) main().catch(e => { console.error(e instanceof KeyError ? '[KoROAD 키 오류] ' + e.message : e.message); process.exit(1); });
