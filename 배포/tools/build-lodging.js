/* Build the lodging safety files used by "이 건물 확인" and the lodging alerts (in the browser and the app's geofences).
   Usage: node tools/build-lodging.js      (data.go.kr key: DATA_GO_KR_KEY env or HIRA_API_KEY in tools/.env)
   Sources: 소방청 특정소방대상물정보서비스 (숙박시설: 좌표·사용승인·대형화재 취약대상·화재보험 기록) and
            소방청 특정소방대상물소방시설정보서비스 (스프링클러), joined on 건축물일련번호 (bildSn).
   Writes site/assets/lodging/<sido code>.json, one row per lodging with coordinates:
     [lat, lon, name, approvalYear, sprinkler(1/0/null), fireVulnerable(1/0/null), insuranceEnd(YYYYMMDD|null), 시군구, 읍면동]
   and site/assets/lodging/index.json {built, codes:{code:sido}, counts, flagged}. A lodging is "flagged" when it has
   no sprinkler of any kind or is a designated large-fire vulnerable building. Insurance records are shown, never
   alerted on: most of them are not updated after renewal. */
'use strict';
const fs = require('fs');
const path = require('path');

function goKey() {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY;
  const m = fs.readFileSync(path.join(__dirname, '.env'), 'utf8').match(/^(?:DATA_GO_KR_KEY|HIRA_API_KEY)=(.*)$/m);
  return m ? m[1].trim() : null;
}
const KEY = goKey();
if (!KEY) { console.error('missing data.go.kr key'); process.exit(1); }

/* engine 시·도 → [file code, names the service uses] */
const SIDO = [['서울특별시', '11', ['서울특별시']], ['부산광역시', '21', ['부산광역시']], ['대구광역시', '22', ['대구광역시']], ['인천광역시', '23', ['인천광역시']],
  ['광주광역시', '24', ['광주광역시']], ['대전광역시', '25', ['대전광역시']], ['울산광역시', '26', ['울산광역시']], ['세종특별자치시', '29', ['세종특별자치시']],
  ['경기도', '31', ['경기도']], ['강원특별자치도', '32', ['강원특별자치도', '강원도']], ['충청북도', '33', ['충청북도']], ['충청남도', '34', ['충청남도']],
  ['전북특별자치도', '35', ['전북특별자치도', '전라북도']], ['전라남도', '36', ['전라남도']], ['경상북도', '37', ['경상북도']], ['경상남도', '38', ['경상남도']],
  ['제주특별자치도', '39', ['제주특별자치도']]];

/* EPSG:5181 (Korea 2000 / Central Belt, GRS80, lat0 38, lon0 127, FE 200000, FN 500000) → WGS84 */
function tm2ll(x, y) {
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), ep2 = e2 / (1 - e2), lat0 = 38 * Math.PI / 180, lon0 = 127 * Math.PI / 180;
  const M = p => a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) +
    (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const m = M(lat0) + (y - 500000), mu = m / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256)), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) +
    (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const C = ep2 * Math.cos(p1) ** 2, T = Math.tan(p1) ** 2, N = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2), R = a * (1 - e2) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = (x - 200000) / N;
  const lat = p1 - (N * Math.tan(p1) / R) * (D * D / 2 - (5 + 3 * T + 10 * C - 4 * C * C - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T + 298 * C + 45 * T * T - 252 * ep2 - 3 * C * C) * D ** 6 / 720);
  const lon = lon0 + (D - (1 + 2 * T + C) * D ** 3 / 6 + (5 - 2 * C + 28 * T - 3 * C * C + 8 * ep2 + 24 * T * T) * D ** 5 / 120) / Math.cos(p1);
  return [+(lat * 180 / Math.PI).toFixed(5), +(lon * 180 / Math.PI).toFixed(5)];
}

async function all(svc, op, sido) {
  let out = [];
  for (let p = 1; ; p++) {
    const u = 'https://apis.data.go.kr/1661000/' + svc + '/' + op + '?' + new URLSearchParams({ serviceKey: KEY, pageNo: p, numOfRows: 1000, resultType: 'json', ctpvNm: sido });
    let j;
    for (let t = 0; t < 3; t++) { try { j = JSON.parse(await (await fetch(u)).text()); if (j.header.resultCode !== '00') throw new Error(j.header.resultMsg); break; } catch (e) { if (t === 2) throw e; await new Promise(r => setTimeout(r, 1500)); } }
    const items = (j.body && j.body.items) || [];
    out = out.concat(items);
    if (!items.length || out.length >= j.totalCount) break;
  }
  return out;
}
const yn = v => v === 'Y' ? 1 : v === 'N' ? 0 : null;

(async () => {
  const dir = path.join(__dirname, '../site/assets/lodging');
  fs.mkdirSync(dir, { recursive: true });
  const index = { built: new Date().toISOString().slice(0, 10), codes: {}, counts: {}, flagged: {}, withCoords: {},
    source: '소방청 특정소방대상물정보서비스·특정소방대상물소방시설정보서비스 (공공데이터포털, 숙박시설)' };
  for (const [sido, code, names] of SIDO) {
    let objs = [], sys = [];
    for (const n of names) { objs = objs.concat(await all('SpecificFireObjectInfoService', 'getAccomList', n)); sys = sys.concat(await all('SpecificFireObjectFirefightingSysInfoService', 'getAccomFirefightingSysList', n)); }
    const S = {}; sys.forEach(s => { S[s.bildSn] = s; });
    const rows = [];
    for (const o of objs) {
      if (o.useYn === 'N') continue;
      const x = parseFloat(o.xCrdntVal), y = parseFloat(o.yCrdntVal);
      if (!(x > 0 && y > 0)) continue;
      const ll = tm2ll(x, y), s = S[o.bildSn];
      const spr = s ? ([s.sprklHYn, s.sprklAvYn, s.spskHYn, s.spskAvYn, s.frspnSprklHYn, s.frspnSprklAvYn].some(v => v === 'Y') ? 1 : 0) : null;
      const yr = /^\d{8}$/.test(o.useAprvYmd || '') ? +o.useAprvYmd.slice(0, 4) : null;
      rows.push([ll[0], ll[1], String(o.bldgNm || o.objNm || '').trim(), yr, spr, yn(o.lgzFireFrgltyTrgtYn), o.fireInsrncEndYmd || null, o.sggNm || '', o.dongNm || '']);
    }
    fs.writeFileSync(path.join(dir, code + '.json'), JSON.stringify(rows));
    index.codes[code] = sido; index.counts[code] = objs.length; index.withCoords[code] = rows.length;
    index.flagged[code] = rows.filter(r => r[4] === 0 || r[5] === 1).length;
    console.log(sido, 'lodgings', objs.length, 'with coords', rows.length, 'flagged', index.flagged[code]);
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index));
  /* every flagged lodging with coordinates in one file: the in-page proximity check and the app's geofences use it */
  const alerts = [];
  for (const code in index.codes) JSON.parse(fs.readFileSync(path.join(dir, code + '.json'), 'utf8')).forEach(r => {
    if (r[4] === 0 || r[5] === 1) alerts.push([r[0], r[1], r[2], r[3], r[4], r[5], code]);
  });
  fs.writeFileSync(path.join(dir, 'alerts.json'), JSON.stringify({ built: index.built, rows: alerts }));
  console.log('alerts.json', alerts.length);
  const t = k => Object.values(index[k]).reduce((a, b) => a + b, 0);
  console.log('total', t('counts'), 'with coords', t('withCoords'), 'flagged', t('flagged'));
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });