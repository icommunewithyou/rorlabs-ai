/* Build the district accident-hotspot table shown in the 교통 detail sheet (information only — no score change:
   the district casualty rate in region-data.js already counts these accidents).
   Usage: node tools/fetch-hotspots.js && node tools/build-hotspots.js
   Reads tools/data/molit/cmpnt-<year>.json (국토교통부 사고누적지점) and, when the service has rows,
   scale-<year>.json (대형/중대사고다발지점). Writes site/assets/hotspot-data.js: window.RORHotspot =
   {meta, d: {"시도|시군구": {n, ocrn, dth, prev, top: [[name, accidents, deaths, index, lat, lon], …]}}, sido: {시도: {n, districts}}}. */
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../api/engine.js');

const DIR = path.join(__dirname, 'data', 'molit');
const SIDO = { 서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시', 울산: '울산광역시', 세종: '세종특별자치시',
  경기: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도', 전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도' };
const RENAMED = { '인천광역시|남구': '미추홀구' };     /* 2018 rename; the service still uses the old name */
const TOP = 5;

/* EPSG:5181 (Korea 2000 / Central Belt: TM, GRS80, lat0 38°, lon0 127°, k 1, false E 200000, false N 500000) → WGS84 */
function tm2ll(x, y) {
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 1, lat0 = 38 * Math.PI / 180, lon0 = 127 * Math.PI / 180;
  const M = p => a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) +
    (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const m = M(lat0) + (y - 500000) / k0, mu = m / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256)), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) +
    (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const C = ep2 * Math.cos(p1) ** 2, T = Math.tan(p1) ** 2, N = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2), R = a * (1 - e2) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = (x - 200000) / (N * k0);
  const lat = p1 - (N * Math.tan(p1) / R) * (D * D / 2 - (5 + 3 * T + 10 * C - 4 * C * C - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T + 298 * C + 45 * T * T - 252 * ep2 - 3 * C * C) * D ** 6 / 720);
  const lon = lon0 + (D - (1 + 2 * T + C) * D ** 3 / 6 + (5 - 2 * C + 28 * T - 3 * C * C + 8 * ep2 + 24 * T * T) * D ** 5 / 120) / Math.cos(p1);
  return [+(lat * 180 / Math.PI).toFixed(5), +(lon * 180 / Math.PI).toFixed(5)];
}

function place(r) {
  const sido = SIDO[r.mtrpl_lcgv_nm]; if (!sido) throw new Error('unknown 시도 ' + r.mtrpl_lcgv_nm);
  let sgg = sido === '세종특별자치시' ? null : RENAMED[sido + '|' + r.basic_lcgv_nm] || r.basic_lcgv_nm;
  if (sgg && !E.regionList(sido).some(x => x.name === sgg)) {
    const head = sgg.split(' ')[0];                     /* "수원시 장안구" → "수원시" */
    if (!E.regionList(sido).some(x => x.name === head)) throw new Error('unknown 시군구 ' + sido + ' ' + sgg);
    sgg = head;
  }
  return sido + '|' + (sgg || '');
}

const years = fs.readdirSync(DIR).map(f => (f.match(/^cmpnt-(\d{4})\.json$/) || [])[1]).filter(Boolean).map(Number).sort((a, b) => b - a);
if (!years.length) { console.error('no tools/data/molit/cmpnt-*.json — run tools/fetch-hotspots.js first'); process.exit(1); }
const load = y => JSON.parse(fs.readFileSync(path.join(DIR, 'cmpnt-' + y + '.json'), 'utf8'));
const cur = load(years[0]), prev = years[1] ? load(years[1]) : [];

const d = {}, sido = {};
for (const r of cur) {
  const k = place(r), o = d[k] = d[k] || { n: 0, ocrn: 0, dth: 0, prev: 0, pts: [] };
  o.n++; o.ocrn += r.ocrn_nocs; o.dth += r.dth_nocs;
  o.pts.push([r.plc_nm.trim(), r.ocrn_nocs, r.dth_nocs, r.cnsld_index].concat(tm2ll(r.acdnt_pnt_x, r.acdnt_pnt_y)));
}
for (const r of prev) { const k = place(r); (d[k] = d[k] || { n: 0, ocrn: 0, dth: 0, prev: 0, pts: [] }).prev++; }
for (const k in d) {
  const o = d[k]; o.top = o.pts.sort((a, b) => b[3] - a[3] || b[1] - a[1]).slice(0, TOP); delete o.pts;
  const s = k.split('|')[0], t = sido[s] = sido[s] || { n: 0, districts: 0 };
  t.n += o.n; if (o.n) t.districts++;
}

/* 대형/중대사고다발지점, when the service has published rows */
const scaleFile = fs.readdirSync(DIR).filter(f => /^scale-\d{4}\.json$/.test(f)).sort().pop();
let scale = null;
if (scaleFile) {
  scale = { year: +scaleFile.slice(6, 10) };
  for (const r of JSON.parse(fs.readFileSync(path.join(DIR, scaleFile), 'utf8'))) {
    const k = place(r), o = d[k] = d[k] || { n: 0, ocrn: 0, dth: 0, prev: 0, top: [] };
    (o.scale = o.scale || []).push([String(r.plc_nm).trim(), r.ocrn_nocs, r.dth_nocs, String(r.brnch_se_nm || '')].concat(tm2ll(r.acdnt_pnt_x, r.acdnt_pnt_y)));
  }
}

const out = {
  meta: {
    built: new Date().toISOString().slice(0, 10), year: years[0], prevYear: years[1] || null, span: (years[0] - 2) + '~' + years[0],
    total: cur.length, totalPrev: prev.length, scale: scale,
    source: '국토교통부 사고누적지점 조회 서비스 (교통사고원인조사, 공공데이터포털) · 기준 ' + years[0] + '년',
    scaleSource: '국토교통부 대형/중대사고다발지점 조회 서비스 (공공데이터포털)'
  },
  d: d, sido: sido
};
const js = '/* ROR Labs — district accident hotspots. Generated by tools/build-hotspots.js on ' + out.meta.built + '. Do not edit by hand. */\n' +
  '(function(root,data){if(typeof module==="object"&&module.exports){module.exports=data;}else{root.RORHotspot=data;}})(typeof self!=="undefined"?self:this,' + JSON.stringify(out) + ');\n';
fs.writeFileSync(path.join(__dirname, '../site/assets/hotspot-data.js'), js);
console.log('year', years[0], 'points', cur.length, '(prev', prev.length + ')', 'districts', Object.keys(d).length, 'scale', scale ? scale.year : 'none', 'bytes', js.length);
const g = d['서울특별시|종로구']; console.log('종로구', g.n, g.top[0]);
