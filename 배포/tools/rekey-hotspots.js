'use strict';
/* 2026-07-01: 인천 중구·동구·서구 were split into 제물포·영종·서해·검단구. The MOLIT hotspot table is keyed by the old names,
   so each hotspot goes to the new 구 that holds its coordinates. The old keys stay (old saved places still read them); a new
   key has no last-year count (the old 구 did not map one to one), and the page then leaves that sentence out.
   Normal path: node tools/build-hotspots.js (it calls rekeyIncheon itself).
   Usage: node tools/rekey-hotspots.js is only for an already-built hotspot-data.js: it first drops every new-구 key and re-derives
   them from the old keys, so rows a newer source carried natively under 서해구·검단구 would be lost. Rebuild with build-hotspots.js instead. */
const fs = require('fs');
const path = require('path');

const SIDO = '인천광역시';
const OLD = ['중구', '동구', '서구'];
const NEW = ['제물포구', '영종구', '서해구', '검단구'];
const TOP = 5;                                     /* the same cap as build-hotspots.js */
const FILE = path.join(__dirname, '..', 'site', 'assets', 'hotspot-data.js');

/* d: the hotspot data object; find(lat, lon) → {sido, sgg}|null. Returns a new object; d is left as it is. */
function rekeyIncheon(d, find) {
  const out = Object.assign({}, d, { d: Object.assign({}, d.d) });
  const made = {};
  NEW.forEach(g => { made[g] = { n: 0, ocrn: 0, dth: 0, top: [] }; });
  OLD.forEach(g => {
    const o = d.d[SIDO + '|' + g];
    if (!o) return;
    if ((o.n || 0) > (o.top || []).length) throw new Error(SIDO + ' ' + g + ' has ' + o.n + ' hotspots but only ' + (o.top || []).length + ' places in top; the split would undercount');
    (o.top || []).forEach(p => {
      const at = find(p[4], p[5]);
      const t = at && at.sido === SIDO ? made[at.sgg] : null;
      if (!t) return;
      t.n++; t.ocrn += p[1]; t.dth += p[2]; t.top.push(p);
    });
  });
  NEW.forEach(g => {
    const have = d.d[SIDO + '|' + g], k = SIDO + '|' + g;       /* a source that already names the new 구: add to it, do not overwrite */
    out.d[k] = !have ? made[g] : Object.assign({}, have, {
      n: (have.n || 0) + made[g].n, ocrn: (have.ocrn || 0) + made[g].ocrn, dth: (have.dth || 0) + made[g].dth,
      top: (have.top || []).concat(made[g].top).sort((a, b) => b[3] - a[3] || b[1] - a[1]).slice(0, TOP)
    });
  });
  return out;
}

/* the table as the builder had it before any split: the new 구 keys of an already split file were made by this script, so drop them */
function withoutSplit(d) {
  const out = Object.assign({}, d, { d: Object.assign({}, d.d) });
  NEW.forEach(g => { delete out.d[SIDO + '|' + g]; });
  return out;
}

module.exports = { rekeyIncheon, withoutSplit };

if (require.main === module) {
  const find = require('../site/assets/kr-districts.js').find;
  const src = fs.readFileSync(FILE, 'utf8');
  const m = src.match(/^([\s\S]*?\(typeof self!=="undefined"\?self:this,)(\{[\s\S]*\})(\);\s*)$/);
  if (!m) { console.error('unexpected hotspot-data.js shape'); process.exit(1); }
  const next = rekeyIncheon(withoutSplit(JSON.parse(m[2])), find)   /* safe to run twice */;
  fs.writeFileSync(FILE, m[1] + JSON.stringify(next) + m[3]);
  NEW.forEach(g => { const o = next.d[SIDO + '|' + g]; console.log(g, o.n, o.ocrn, o.dth); });
}
