'use strict';
/* The site manual quotes the calculation's own numbers; a rebuild that forgets the manual fails here. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const manual = read('docs/rorlabs-site-manual.html');
const { L, meta } = require('../../api/calib-data.js');

test('the manual’s total per adult is the sum of the nine areas', () => {
  const each = Object.keys(L).filter(k => /^M\d$/.test(k)).map(k => L[k].perAdult);
  assert.equal(each.length, 9);
  const sum = each.reduce((a, b) => a + b, 0);
  const said = manual.match(/합계는 한 사람당 약 (\d+)만 원으로, 평균 임금\([^)]*\)의 ([\d.]+)%예요/);
  assert.equal(+said[1], Math.round(sum / 10000));
  /* the share of income is the one the engine starts from */
  const share = (meta.F * 100).toFixed(2) + '%';
  assert.equal(said[2] + '%', share);
  for (const place of [/평균적인 어른의 지수<\/td><td>[^<]*<\/td><td>약 \d+ \(연소득의 ([\d.]+%)/, /평균적인 사람은 ([\d.]+%)\)/, /손해\(연소득의 ([\d.]+%), 지수/]) assert.equal(manual.match(place)[1], share);
});
test('the manual’s safety rank lines are the ones on the page', () => {
  const table = JSON.parse(read('site/assets/ror-onboard.js').match(/RANK_Q=KO\?(\[[^\]]+\])/)[1]);
  const at = p => Math.round(table[Math.round((table.length - 1) * p)]);
  const lines = [at(.25), at(.5), at(.75)];
  assert.deepEqual(manual.match(/<td>안전 순위 표<\/td><td>.*?<\/td><td>약 (\d+) 상위 25%, (\d+) 가운데, (\d+) 하위 25%/).slice(1).map(Number), lines);
  assert.deepEqual(manual.match(/지수 약 (\d+)[이가] 상위 25%, 약 (\d+)[이가] 가운데, 약 (\d+)[이가] 하위 25%/).slice(1).map(Number), lines);
});
