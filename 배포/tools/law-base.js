/* M9 base = civil suits (tools/build-calibration.js) + traffic fines (tools/data/law/changes.json base.fines).
   The other eight areas keep their loss per adult: each old F×W stays and only M9's is replaced (calib-file.js).
   The fines are Korean: what F, W and M9 were before them is kept for other countries (meta.us, L.M9.us).
   node tools/law-base.js --write : apply it to api/calib-data.js without rebuilding the rest of the calibration */
'use strict';
const { shareOut, rewrite } = require('./calib-file.js');

const CIVIL_REL = 0.8;                                           /* the civil part is an assumption (build-calibration REL) */
const PART = 'trafficFines', CITE = ' + 경찰청 교통 과태료·범칙금 · ';
const r3 = v => Math.round(v * 1000) / 1000;
const r4 = v => Math.round(v * 10000) / 10000;

/* a new calibration with the fines in; applying it again replaces them */
function withFines(cal, fines) {
  if (!(fines && fines.won > 0 && fines.rel > 0 && fines.year)) throw new Error('law-base: fines need won, year and rel');
  const out = JSON.parse(JSON.stringify(cal));
  const old = out.L.M9, was = old.parts.find(p => p.k === PART);
  const civil = old.won - (was ? was.won : 0), won = civil + fines.won, c = r4(civil / won);
  const perAdult = Math.round(won / out.meta.adults), f = perAdult / out.meta.Yref;
  out.L.M9 = Object.assign({}, old, { won: won, perAdult: perAdult, f: f, rel: r3(Math.hypot(c * CIVIL_REL, (1 - c) * fines.rel)),
    parts: old.parts.filter(p => p.k !== PART).concat({ k: PART, won: fines.won, year: fines.year }),
    source: old.source.split(CITE)[0] + CITE + fines.year });
  if (!was) { out.meta.us = { F: cal.meta.F, W: Object.assign({}, cal.W) }; out.L.M9.us = { f: old.f, rel: old.rel }; }   /* with fines in, these are gone */
  out.court.c = c;
  return shareOut(out, 'M9', f);
}

module.exports = { withFines };

if (require.main === module) {
  if (process.argv[2] !== '--write') { console.error('usage: node tools/law-base.js --write'); process.exit(1); }
  const data = rewrite(cal => withFines(cal, require('./data/law/changes.json').base.fines));
  process.stdout.write('M9 perAdult ' + data.L.M9.perAdult + ', civil share ' + data.court.c + ', F ' + data.meta.F + '\n');
}
