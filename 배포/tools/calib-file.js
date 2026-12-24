/* What law-base.js and crime-base.js share: one area of the calibration is replaced, the other eight keep their loss. */
'use strict';
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '../api/calib-data.js'), MARK = '?self:this,';
const SAME = 1e-9;                                               /* 12 digits are kept: closer than this is unchanged */
const sig = v => +v.toPrecision(12);

/* F and W again after area `key` took the loss rate f. Rounding W to 3 decimals as the full build does would move the
   others by up to 1.6%, so 12 digits are kept. A new calibration; cal is not changed */
function shareOut(cal, key, f) {
  if (Math.abs(cal.meta.F * cal.W[key] - f) <= f * SAME) return cal;   /* else rounding again would move the last digit */
  const loss = {}, W = {};
  for (const k in cal.W) loss[k] = k === key ? f : cal.meta.F * cal.W[k];
  const F = Object.keys(loss).reduce((s, k) => s + loss[k], 0);
  for (const k in loss) W[k] = sig(loss[k] / F);
  return Object.assign({}, cal, { meta: Object.assign({}, cal.meta, { F: sig(F) }), W: W });
}
/* api/calib-data.js with `change` applied to its data */
function rewrite(change) {
  const text = fs.readFileSync(FILE, 'utf8'), at = text.indexOf(MARK), end = text.lastIndexOf(');');
  if (at < 0 || end < 0) throw new Error('calib-data.js is not in the expected shape');
  const data = change(JSON.parse(text.slice(at + MARK.length, end)));
  fs.writeFileSync(FILE, text.slice(0, at + MARK.length) + JSON.stringify(data) + text.slice(end));
  return data;
}

module.exports = { shareOut, rewrite };
