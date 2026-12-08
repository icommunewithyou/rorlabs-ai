'use strict';
/* 2026-07-01: 인천 중구·동구·서구 were split into 제물포·영종·서해·검단구. The MOLIT hotspot table is keyed by the old names,
   so each hotspot goes to the new 구 that holds its coordinates. The old keys stay (old saved places still read them); a new
   key has no last-year count (the old 구 did not map one to one), and the page then leaves that sentence out.
   Usage: node tools/rekey-hotspots.js   (re-writes site/assets/hotspot-data.js)  ·  also called by tools/build-hotspots.js */
const fs = require('fs');
const path = require('path');

const SIDO = '인천광역시';
const OLD = ['중구', '동구', '서구'];
const NEW = ['제물포구', '영종구', '서해구', '검단구'];
const FILE = path.join(__dirname, '..', 'site', 'assets', 'hotspot-data.js');

/* d: the hotspot data object; find(lat, lon) → {sido, sgg}|null. Returns a new object; d is left as it is. */
function rekeyIncheon(d, find) {
  const out = Object.assign({}, d, { d: Object.assign({}, d.d) });
  const made = {};
  NEW.forEach(g => { made[g] = { n: 0, ocrn: 0, dth: 0, top: [] }; });
  OLD.forEach(g => {
    const o = d.d[SIDO + '|' + g];
    if (!o) return;
    (o.top || []).forEach(p => {
      const at = find(p[4], p[5]);
      const t = at && at.sido === SIDO ? made[at.sgg] : null;
      if (!t) return;
      t.n++; t.ocrn += p[1]; t.dth += p[2]; t.top.push(p);
    });
  });
  NEW.forEach(g => { out.d[SIDO + '|' + g] = made[g]; });
  return out;
}

module.exports = { rekeyIncheon };

if (require.main === module) {
  const find = require('../site/assets/kr-districts.js').find;
  const src = fs.readFileSync(FILE, 'utf8');
  const m = src.match(/^([\s\S]*?\(typeof self!=="undefined"\?self:this,)(\{[\s\S]*\})(\);\s*)$/);
  if (!m) { console.error('unexpected hotspot-data.js shape'); process.exit(1); }
  const next = rekeyIncheon(JSON.parse(m[2]), find);
  fs.writeFileSync(FILE, m[1] + JSON.stringify(next) + m[3]);
  NEW.forEach(g => { const o = next.d[SIDO + '|' + g]; console.log(g, o.n, o.ocrn, o.dth); });
}
