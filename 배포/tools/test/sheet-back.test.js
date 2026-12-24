'use strict';
/* From the overall screen into an area and from area to area: "← 이전" and the phone's own back lead to the screen before,
   at the place it was left (site/assets/ror-total.js, ror-risk.js, ror-onboard.js). Real page, real scripts (real-page.js). */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./real-page.js');

const SITE = path.join(__dirname, '..', '..', 'site'), read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const SCRIPTS = ['ror-law.js', 'ror-onboard.js', 'ror-risk.js', 'ror-total.js', 'ror-hero.js'];
const visit = (more) => P.open({ page: 'ko/index.html', at: '2026-12-25T03:00:00Z', scripts: SCRIPTS, ...more });
const sheet = (p) => p.doc.querySelector('.ob-m');
const title = (p) => sheet(p).querySelector('h3').textContent;
const button = (p, words) => sheet(p).querySelectorAll('button').find((b) => b.textContent.trim() === words);
const top = (p) => sheet(p).querySelector('.ob-bk');
const row = (p, name) => sheet(p).querySelectorAll('.tt-row').find((b) => b.textContent.startsWith(name));
const chip = (p, name) => sheet(p).querySelectorAll('.rk-chips button').find((b) => b.textContent.startsWith(name));

/* the history of a tab: back() fires popstate later, as in a browser */
function historyOf(p) {
  const list = [null]; let at = 0;
  const h = {
    get state() { return list[at]; }, get length() { return list.length; }, get depth() { return at; },
    pushState(s) { list.length = at + 1; list.push(s); at++; }, replaceState(s) { list[at] = s; },
    back() { setTimeout(() => { if (at > 0) { at--; p.fire('popstate', { state: list[at] }); } }, 0); },
  };
  p.win.history = h;
  return h;
}
const settle = () => new Promise((r) => setTimeout(r, 10));

test('an area opened from the overall screen has a way back at the top and at the bottom, to the place it was left', async () => {
  for (const where of ['top', 'bottom']) {
    const p = await visit(); p.win.RORLabs.openTotal();
    sheet(p).scrollTop = 640; row(p, '건강').onclick();
    assert.ok(title(p).startsWith('건강 · ')); assert.equal(sheet(p).scrollTop, 0);
    assert.equal(top(p).textContent, '← 이전'); assert.equal(top(p).getAttribute('aria-label'), '이전 화면으로 돌아가기');
    (where === 'top' ? top(p) : button(p, '이전으로')).onclick();
    assert.ok(sheet(p).textContent.includes('종합 안내')); assert.equal(sheet(p).scrollTop, 640);
    assert.equal(top(p), null, 'the overall screen is the first one');
  }
});
test('from area to area it goes back one at a time, then to the overall screen', async () => {
  const p = await visit(); p.win.RORLabs.openTotal(); row(p, '돈').onclick();
  sheet(p).scrollTop = 900; chip(p, '교통').onclick(); chip(p, '건강').onclick();
  assert.ok(title(p).startsWith('건강 · ')); assert.ok(button(p, '9개 영역 한눈에'), 'the overall screen is not the one before');
  top(p).onclick(); assert.ok(title(p).startsWith('교통 · '));
  top(p).onclick(); assert.ok(title(p).startsWith('돈 · ')); assert.equal(sheet(p).scrollTop, 900);
  assert.equal(button(p, '9개 영역 한눈에'), undefined, 'one button for one place');
  top(p).onclick(); assert.ok(sheet(p).textContent.includes('종합 안내'));
});
test('an area opened from its card has nothing before it, until another area is chosen', async () => {
  const p = await visit(); p.win.RORLabs.openRisk('M6');
  assert.equal(top(p), null); assert.equal(button(p, '이전으로'), undefined); assert.ok(button(p, '9개 영역 한눈에'));
  chip(p, '범죄·보안').onclick(); assert.equal(top(p), null, 'the area that is already open is no step');
  chip(p, '교통').onclick(); top(p).onclick();
  assert.ok(title(p).startsWith('범죄·보안 · ')); assert.equal(top(p), null);
});
test("the phone's back goes the same way, and closes only the first screen, leaving no entry behind", async () => {
  const p = await visit(), h = historyOf(p);
  p.win.RORLabs.openTotal(); row(p, '돈').onclick(); await settle(); chip(p, '교통').onclick();
  h.back(); await settle(); assert.ok(title(p).startsWith('돈 · '));
  h.back(); await settle(); assert.ok(sheet(p).textContent.includes('종합 안내')); assert.equal(h.depth, 1);
  h.back(); await settle(); assert.equal(sheet(p), null); assert.equal(h.depth, 0);
});
test('나가기 and 닫기 close at once from any depth', async () => {
  for (const words of ['닫기', 'x']) {
    const p = await visit(), h = historyOf(p);
    p.win.RORLabs.openTotal(); row(p, '돈').onclick(); await settle(); chip(p, '교통').onclick();
    (words === 'x' ? sheet(p).querySelector('.ob-x') : button(p, words)).onclick(); await settle();
    assert.equal(sheet(p), null); assert.equal(h.depth, 0);
  }
});
test('a page opened from an area leads back to it, and from there to the overall screen it was opened from', async () => {
  const p = await visit(), h = historyOf(p);
  p.win.RORLabs.openTotal(); row(p, '돈').onclick(); await settle();
  sheet(p).querySelector('.rk-go').onclick();
  const state = JSON.parse(JSON.stringify(h.state)); assert.equal(state.risk, 'M4');
  const again = await visit({ state }); await settle();
  assert.ok(title(again).startsWith('돈 · ')); top(again).onclick(); assert.ok(sheet(again).textContent.includes('종합 안내'));
  const card = await visit({ state: { ror: 1, risk: 'M4' } }); await settle(); assert.equal(top(card), null);
});
test('the names of the two screens are large; other windows and the English page are as they were', async () => {
  const css = read('assets/ror-onboard.js'), size = +css.match(/\.ob-eb\.lg\{font-size:(\d+)px/)[1];
  assert.ok(size >= 17 && size < 24, 'larger than the text, smaller than the title'); assert.match(css, /'\.ob-eb\{font-size:12px/);
  const p = await visit(); p.win.RORLabs.openTotal();
  assert.ok(sheet(p).querySelector('.ob-eb').classList.contains('lg')); row(p, '돈').onclick(); assert.ok(sheet(p).querySelector('.ob-eb').classList.contains('lg'));
  p.win.RORLabs.openWhy(); assert.ok(!sheet(p).querySelector('.ob-eb').classList.contains('lg'));
  const en = await P.open({ page: 'index.html', at: '2026-12-25T03:00:00Z', scripts: ['ror-onboard.js', 'ror-risk.js'] });
  en.win.RORLabs.openRisk('M1'); sheet(en).querySelectorAll('.rk-chips button')[2].onclick();
  assert.equal(top(en), null); assert.ok(!sheet(en).querySelector('.ob-eb').classList.contains('lg')); assert.ok(button(en, 'All 9 areas'));
});
