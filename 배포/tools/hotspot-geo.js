/* Shared geography helpers for the hotspot builders: EPSG:5181 → WGS84 and the 시도|시군구 key of a 국토교통부 row. */
'use strict';
const E = require('../api/engine.js');

const SIDO = { 서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시', 울산: '울산광역시', 세종: '세종특별자치시',
  경기: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도', 전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도' };
const RENAMED = { '인천광역시|남구': '미추홀구' };     /* 2018 rename; the service still uses the old name */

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
  const names = E.dataRegionList(sido).map(x => x.name).concat(E.retiredDistricts(sido));   /* 인천 중구·동구·서구 stay known: rekey-hotspots splits them */
  if (sgg && !names.includes(sgg)) {
    const head = sgg.split(' ')[0];                     /* "수원시 장안구" → "수원시" */
    if (!names.includes(head)) throw new Error('unknown 시군구 ' + sido + ' ' + sgg);
    sgg = head;
  }
  return sido + '|' + (sgg || '');
}

module.exports = { SIDO, RENAMED, tm2ll, place };
