/* Build the district → nearby-expressway-CCTV map for live road weather (기상청 CCTV 기반 도로날씨정보).
   Usage: node tools/build-roadwx.js
   Reads tools/data/kma/cctv.json (the CCTV list from the API guide's appendix: id, name, road — no coordinates)
   and writes api/roadwx-map.json: {"시도|시군": [{id, name, road}, … up to 3]}.
   Matching is by name: a CCTV whose name starts with a 시·군 stem (원주, 춘천영업소, 홍천강휴게소 …) is taken as
   being in or next to that 시·군. Stems shared by two places (광주, 고성 …) and 구 names are left out. */
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../api/engine.js');

const src = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'kma', 'cctv.json'), 'utf8'));
const byId = {};
src.cctv.filter(c => /고속도로|로$|대로|순환로|간선로|순환료/.test(c.road || '') && !/CCTV/.test(c.name)).forEach(c => { byId[c.id] = c; });
const list = Object.values(byId);

const stems = {};                                   /* stem → [sido|sgg] */
for (const sido of Object.keys(E.KR_REGIONS)) for (const r of E.regionList(sido)) {
  if (/구$/.test(r.name)) continue;
  const st = r.name.replace(/(시|군)$/, ''); if (st.length < 2) continue;
  (stems[st] = stems[st] || []).push(sido + '|' + r.name);
}
const EXCLUDE = ['광주'];
const SUFFIX = /^(|IC|JC.*|영업소.*|휴게소.*|분기점.*|나들목|졸음쉼터.*|쉼터.*|정류장|BS|\d?터널.*|\(.*\)|\d)$/;
const map = {};
for (const st in stems) {
  if (stems[st].length > 1 || EXCLUDE.includes(st)) continue;   /* ambiguous (고성군 in 강원·경남; 광주 = 광역시 too) */
  /* what follows the place name must be nothing or a facility word — so 남원주 ≠ 남원, 영동대교 ≠ 영동, 화천1교 ≠ 화천 */
  const hits = list.filter(c => c.name.indexOf(st) === 0 && SUFFIX.test(c.name.slice(st.length)));
  const seen = {}; const uniq = hits.filter(c => !seen[c.name] && (seen[c.name] = 1));   /* same name on two roads → keep the first */
  if (uniq.length) map[stems[st][0]] = uniq.slice(0, 3).map(c => ({ id: c.id, name: c.name, road: c.road }));
}
fs.writeFileSync(path.join(__dirname, '../api/roadwx-map.json'), JSON.stringify({ source: src.source, built: new Date().toISOString().slice(0, 10), map: map }));
console.log('cctv', list.length, 'districts matched', Object.keys(map).length);
console.log(Object.entries(map).map(([k, v]) => k.split('|')[1] + ':' + v.map(c => c.name).join('/')).join(' · '));
