/* Second-stage statistics → the ratios the engine reads (calib-data.js `stage2`).
   Input: tools/data/calib/stage2.json, figures copied from the publishing bodies with where each was read.
   Output keeps only what the engine and the result screen need: ratios, the share s, the year and the agency name.
   Evidence (links, raw counts, caveats) stays in the json file and is not shipped. */
'use strict';

const r3 = v => Math.round(v * 1000) / 1000;
function nums(list, where) {
  if (!Array.isArray(list) || !list.length) throw new Error(where + ': no figures');
  list.forEach(v => { if (typeof v !== 'number' || !isFinite(v) || v < 0) throw new Error(where + ': not a number'); });
  return list;
}
function positive(v, where) { if (typeof v !== 'number' || !isFinite(v) || v <= 0) throw new Error(where + ': not a positive number'); return v; }

/* each group's mean ÷ the share-weighted mean of the band */
function chronicBand(b, where) {
  const mean = nums(b && b.mean, where), share = nums(b && b.share, where);
  if (mean.length !== share.length) throw new Error(where + ': means and shares differ in length');
  const total = positive(share.reduce((s, v) => s + v, 0), where);
  const avg = positive(mean.reduce((s, v, i) => s + v * share[i], 0) / total, where);
  return mean.map(v => r3(v / avg));
}
function chronic(c) {
  return { young: chronicBand(c.young, 'chronic.young'), old: chronicBand(c.old, 'chronic.old'), split: c.split, minAge: c.minAge, s: c.s, year: c.year, org: c.org };
}
function credit(c) {
  const overall = positive(c.overall, 'credit.overall');
  const bands = c.bands.map(b => { nums(b, 'credit.bands'); return [b[0], r3(b[1] / overall)]; }).sort((a, b) => b[0] - a[0]);
  return { bands: bands, s: c.s, assumed: c.sChecked === 'assumption', year: c.year, org: c.org };
}
function jobYears(j) {
  const rate = (g, where) => { nums([g.stay, g.move, g.gone], where); return g.gone / positive(g.stay + g.move + g.gone, where); };
  const all = positive(rate(j.all, 'jobYears.all'), 'jobYears.all');
  const bands = j.bands.map(b => [b.from, r3(rate(b, 'jobYears.bands') / all)]).sort((a, b) => a[0] - b[0]);
  return { bands: bands, s: j.s, assumed: j.sChecked === 'assumption', approx: true, year: j.year, org: j.org };
}
function carYears(c) {
  const overall = positive(c.overall, 'carYears.overall');
  return { rr: nums(c.rate, 'carYears.rate').map(v => r3(v / overall)), s: c.s, assumed: c.sChecked === 'assumption', approx: true, year: c.year, org: c.org };
}
/* SNS (spec §6): not a public statistic but the change in a person's own record (operator decision 2026-12-21), so only
   the limits are shipped. The absolute level of daily use rests on papers and press figures together (operator decision
   2026-12-22), so it is refused without both; the night share stays null until a source gives one. */
function levelSources(L, where) {
  const list = Array.isArray(L.sources) ? L.sources : [];
  list.forEach(s => { if (!s || !/^https:\/\//.test(s.url || '') || !s.org || !s.year || !s.what) throw new Error(where + ': a source needs org, year, url and what'); });
  ['paper', 'press'].forEach(kind => { if (!list.some(s => s.kind === kind)) throw new Error(where + ': no ' + kind + ' source'); });
}
function sns(c) {
  const where = 'sns', num = (v, name) => { if (typeof v !== 'number' || !isFinite(v)) throw new Error(where + '.' + name + ': not a number'); return v; };
  if (!c || typeof c !== 'object') throw new Error(where + ': missing');
  positive(c.c, where + '.c');
  if (num(c.itemMin, 'itemMin') > 0 || num(c.itemMax, 'itemMax') < 0) throw new Error(where + ': item limits must hold 0');
  if (num(c.totalMin, 'totalMin') > 0 || num(c.totalMax, 'totalMax') < 0) throw new Error(where + ': total limits must hold 0');
  const L = c.level;
  if (!L || typeof L !== 'object') throw new Error(where + '.level: missing');
  const level = v => v === null ? null : positive(v, where + '.level');
  if (L.useMin !== null) levelSources(L, where + '.level');
  if (L.nightShare !== null) throw new Error(where + '.level.nightShare: no source gives one yet');
  return { c: c.c, itemMin: c.itemMin, itemMax: c.itemMax, totalMin: c.totalMin, totalMax: c.totalMax,
    level: { useMin: level(L.useMin), nightShare: level(L.nightShare), year: L.year == null ? null : L.year, org: L.org } };
}
function build(manual) {
  return { chronic: chronic(manual.chronic), credit: credit(manual.credit), jobYears: jobYears(manual.jobYears), carYears: carYears(manual.carYears), sns: sns(manual.sns) };
}

module.exports = { build };

/* node tools/stage2-calib.js : write `stage2` into api/calib-data.js without rebuilding the rest of the calibration */
if (require.main === module) {
  const fs = require('fs'), path = require('path');
  const file = path.join(__dirname, '../api/calib-data.js');
  const manual = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/calib/stage2.json'), 'utf8'));
  const text = fs.readFileSync(file, 'utf8');
  const MARK = '?self:this,', at = text.indexOf(MARK), end = text.lastIndexOf(');');
  if (at < 0 || end < 0) throw new Error('calib-data.js is not in the expected shape');
  const head = text.slice(0, at + MARK.length), data = JSON.parse(text.slice(at + MARK.length, end));
  data.stage2 = build(manual);
  fs.writeFileSync(file, head + JSON.stringify(data) + ');\n');
  process.stdout.write('stage2 written: ' + JSON.stringify(data.stage2) + '\n');
}
