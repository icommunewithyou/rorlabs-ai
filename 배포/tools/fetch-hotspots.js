/* Download 국토교통부 교통사고원인조사 hotspot lists from 공공데이터포털 into tools/data/molit/.
   Usage: node tools/fetch-hotspots.js            (key: DATA_GO_KR_KEY or HIRA_API_KEY in tools/.env)
   - 사고누적지점 (ACDNT_CMPNT / T_OD_ACDNT_CMPNT_BRN_INFO): intersections with ≥3 deaths or ≥10 serious-injury
     accidents within 150 m over the 3 years up to the base year.
   - 대형/중대사고다발지점 (ACDNT_SCALE / T_OD_ACDNT_SCALE_BRN_INFO): top 30 spots with ≥2 large/serious accidents.
   Writes one raw file per service and base year; build-hotspots.js turns them into the site table. */
'use strict';
const fs = require('fs');
const path = require('path');

function key() {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY;
  const env = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  const m = env.match(/^(?:DATA_GO_KR_KEY|HIRA_API_KEY)=(.*)$/m); if (!m) throw new Error('no data.go.kr key in tools/.env');
  return m[1].trim();
}
const KEY = key();
const SIDO = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const OUT = path.join(__dirname, 'data', 'molit');

async function page(svc, op, q, pageNo) {
  const u = 'https://apis.data.go.kr/1613000/' + svc + '/' + op + '?serviceKey=' + encodeURIComponent(KEY) +
    '&pageNo=' + pageNo + '&numOfRows=1000&resultType=json&' + new URLSearchParams(q);
  for (let t = 0; t < 3; t++) {
    try {
      const j = JSON.parse(await (await fetch(u)).text());
      if (j.response.header.resultCode !== '00') throw new Error(j.response.header.resultMsg);
      const b = j.response.body; const it = b.items && b.items.item;
      return { total: +b.totalCount || 0, items: Array.isArray(it) ? it : it ? [it] : [] };
    } catch (e) { if (t === 2) throw e; await new Promise(r => setTimeout(r, 1500)); }
  }
}
async function all(svc, op, q) {
  const first = await page(svc, op, q, 1); let items = first.items;
  for (let p = 2; items.length < first.total; p++) items = items.concat((await page(svc, op, q, p)).items);
  return items;
}

(async () => {
  const thisYear = new Date().getFullYear();
  /* 사고누적지점: newest base year that has data, plus the one before it (to show the trend) */
  const years = [];
  for (let y = thisYear; y >= thisYear - 6 && years.length < 2; y--) {
    const probe = await page('ACDNT_CMPNT', 'T_OD_ACDNT_CMPNT_BRN_INFO', { crtr_yr: y, mtrpl_lcgv_nm: '서울' }, 1);
    if (probe.total) years.push(y);
  }
  for (const y of years) {
    const rows = [];
    for (const s of SIDO) rows.push(...await all('ACDNT_CMPNT', 'T_OD_ACDNT_CMPNT_BRN_INFO', { crtr_yr: y, mtrpl_lcgv_nm: s }));
    fs.writeFileSync(path.join(OUT, 'cmpnt-' + y + '.json'), JSON.stringify(rows));
    console.log('사고누적지점', y, rows.length);
  }
  /* 대형/중대사고다발지점: saved only when the service returns rows */
  for (let y = thisYear; y >= thisYear - 6; y--) {
    const rows = [];
    for (const kind of ['대형사고', '중대사고']) for (const s of SIDO)
      rows.push(...await all('ACDNT_SCALE', 'T_OD_ACDNT_SCALE_BRN_INFO', { crtr_yr: y, brnch_se_nm: kind, mtrpl_lcgv_nm: s }));
    if (rows.length) { fs.writeFileSync(path.join(OUT, 'scale-' + y + '.json'), JSON.stringify(rows)); console.log('대형/중대', y, rows.length); break; }
  }
  console.log('done');
})().catch(e => { console.error(e.message); process.exit(1); });
