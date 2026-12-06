/* Run: node --test tools/test — second-stage statistics: recorded numbers → the ratios the engine reads */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../stage2-calib.js');

const manual = () => JSON.parse(fs.readFileSync(path.join(__dirname, '../data/calib/stage2.json'), 'utf8'));
const near = (a, b, d) => assert.ok(Math.abs(a - b) <= (d || 0.0006), a + ' vs ' + b);

test('chronic conditions: spending of each group ÷ the share-weighted mean of its own age band', () => {
  const c = S.build(manual()).chronic;
  near(c.young[0], 0.698); near(c.young[1], 1.408); near(c.young[3], 2.237);
  near(c.old[0], 0.468); near(c.old[3], 1.252);
  assert.deepEqual([c.split, c.minAge, c.s, c.year], [65, 19, 1, 2023]);
});
test('credit score: default rate of the band ÷ the overall rate, highest band first, share marked as our assumption', () => {
  const c = S.build(manual()).credit;
  assert.deepEqual(c.bands.map(b => b[0]), [950, 900, 850, 800, 750, 700, 600, 300, 0]);
  near(c.bands[0][1], 0.047); near(c.bands[5][1], 2.255); near(c.bands[8][1], 62.899, 0.002);
  assert.equal(c.s, 0.25); assert.equal(c.assumed, true);
});
test('job years: share who left the register in a band ÷ the same share for everyone', () => {
  const j = S.build(manual()).jobYears;
  assert.deepEqual(j.bands.map(b => b[0]), [0, 1, 3, 5, 10]);
  near(j.bands[0][1], 1.921); near(j.bands[2][1], 0.683); near(j.bands[4][1], 0.313);
  assert.equal(j.approx, true); assert.equal(j.s, 0.25); assert.equal(j.assumed, true);
});
test('years insured as a driver: accident rate of the group ÷ the national rate', () => {
  const c = S.build(manual()).carYears;
  assert.deepEqual(c.rr, [1.86, 1.48, 1.34, 0.96]); assert.equal(c.approx, true); assert.equal(c.year, 2022);
});
test('what is built carries an agency name and a year for each step, and no raw evidence', () => {
  const b = S.build(manual());
  for (const k of ['chronic', 'credit', 'jobYears', 'carYears']) { assert.ok(b[k].org && b[k].year > 2000, k); assert.ok(!('url' in b[k]) && !('caveat' in b[k]) && !('headcount2025' in b[k]), k); }
});
test('a missing or non-numeric figure stops the build instead of producing a ratio', () => {
  const m = manual(); m.carYears.overall = 0; assert.throws(() => S.build(m), /carYears/);
  const m2 = manual(); m2.chronic.young.mean[2] = null; assert.throws(() => S.build(m2), /chronic/);
  const m3 = manual(); m3.jobYears.bands[1].gone = 'x'; assert.throws(() => S.build(m3), /jobYears/);
});
test('the calibration file the engine loads holds exactly these ratios', () => {
  const cal = require('../../api/calib-data.js');
  assert.deepEqual(cal.stage2, S.build(manual()));
});
