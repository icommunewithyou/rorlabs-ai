'use strict';
/* The words on the Korean home page that say "these are not your numbers": gone once the numbers are the visitor's own.
   And the boxes of 미래의 나 on a narrow phone. */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./real-page.js');

const PAGE = 'ko/index.html', AT = '2026-12-24T03:00:00Z';
const ME = { sido: '부산광역시', sgg: '해운대구', age: 58, sex: 'm', occ: 0, hours: 2, house: 1, income: 363, health: 1, housing: 0, country: 'KR', assets: { dep: 1000 } };
const SCRIPTS = ['ror-law.js', 'ror-onboard.js', 'ror-future.js'];
const LINK = '#today .sec-head [data-onboard]';
const css = fs.readFileSync(path.join(__dirname, '../../site/assets/ror-site.css'), 'utf8').replace(/\r\n/g, '\n');

test('nobody has answered: the page says that it shows a sample', async () => {
  const p = await P.open({ page: PAGE, at: AT, scripts: SCRIPTS });
  assert.equal(p.text(LINK), '샘플 화면 · 내 숫자로 바꾸기');
  assert.equal(p.doc.getElementById('fSample').hidden, false);
});

test('with a result of one\'s own the link above the cards no longer says sample', async () => {
  const p = await P.open({ page: PAGE, at: AT, scripts: SCRIPTS, store: { 'ror-s1': ME } });
  assert.equal(p.text(LINK), '내 숫자 · 답 고치기');
  assert.equal(p.doc.getElementById('fSample').hidden, true);
});

test('the link changes at the moment the first result is there, without loading the page again', async () => {
  const p = await P.open({ page: PAGE, at: AT, scripts: SCRIPTS }), I = p.win.RORLabs._;
  I.applyToPage({ ...I.cur(), stage: 1 });
  assert.equal(p.text(LINK), '내 숫자 · 답 고치기');
});

test('a hidden label is not drawn: .tag sets display, which beats the hidden attribute', () => {
  assert.match(css, /^\.tag\[hidden\]\{display:none\}/m);
});

test('the wide box of 미래의 나 does not add a second column where there is one', () => {
  assert.match(css, /\.fut-out\{grid-template-columns:1fr\}/, 'one column on a phone');
  const wide = [...css.matchAll(/\.fut-out \.full\{([^}]*)\}/g)].map((m) => m[1]).join(';');
  assert.match(wide, /grid-column:1\/-1/);
  assert.doesNotMatch(wide, /span/);
});
