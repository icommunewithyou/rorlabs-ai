'use strict';
/* 증시 하락장 점검 and 보험금 점검 are pages of their own, opened from the sheet of an area: the link looks like a way to another
   page, and the page has a button back to where the reader was (site/assets/ror-back.js). */
require('./law-pin.js').install();
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const P = require('./real-page.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'site', f), 'utf8');
const PAGES = ['downturn.html', 'insurance.html'];   /* play.html has the same bar: its own checks are in play-page.test.js and app-shell.test.js */

/* press the button: o = {referrer, length, event} */
function press(o) {
  const out = { back: 0, prevented: false }, on = {};
  const a = { addEventListener: (t, fn) => { on[t] = fn; } };
  vm.runInNewContext(read('assets/ror-back.js'), {
    URL, location: new URL(o.at || 'https://rorlabs.ai/downturn.html'), history: { length: o.length, back: () => { out.back += 1; } },
    document: { referrer: o.referrer, querySelectorAll: (s) => (s === '[data-back]' ? [a] : []) },
  });
  on.click({ preventDefault: () => { out.prevented = true; }, button: 0, ...o.event });
  return out;
}

test('both pages have the button at the top, always in sight, and again at the end', () => {
  for (const f of PAGES) {
    const h = read(f), nav = h.match(/<nav class="side-nav"[\s\S]*?<\/nav>/)[0], links = h.match(/<a class="side-back" href="\/" data-back>← 돌아가기<\/a>/g);
    assert.equal(links.length, 2, f); assert.ok(nav.includes(links[0]), f); assert.ok(h.indexOf('</main>') > h.lastIndexOf(links[0]), f);
    assert.match(h, /<script src="\/assets\/ror-back\.js\?v=\w+" defer><\/script>/);
  }
  const css = read('assets/ror-site.css');
  assert.match(css, /\.side-nav\{[^}]*position:sticky;top:0;/); assert.match(css, /\.side-back\{[^}]*min-height:var\(--btn-h\)/);
});
test('it goes back to the page the reader came from', () => {
  assert.deepEqual(press({ referrer: 'https://rorlabs.ai/', length: 3 }), { back: 1, prevented: true });
  /* the iPhone app: an address whose URL().origin is the text "null" */
  assert.deepEqual(press({ referrer: 'capacitor://localhost/ko/index.html', length: 3, at: 'capacitor://localhost/downturn.html' }), { back: 1, prevented: true });
});
test('from a search result, a new tab or an unknown place the link itself is followed, to the first screen', () => {
  for (const o of [{ referrer: 'https://www.google.com/', length: 5 }, { referrer: '', length: 2 }, { referrer: 'https://rorlabs.ai/', length: 1 }, { referrer: 'https://rorlabs.ai/', length: 3, event: { ctrlKey: true } }])
    assert.deepEqual(press(o), { back: 0, prevented: false }, JSON.stringify(o));
});
test('the links in the sheets stand out as ways to another page', () => {
  const src = read('assets/ror-risk.js'), rule = src.match(/\.rk-go\{[^}]*\}/)[0];
  for (const w of ['font-weight:800', 'color:var(--navy', 'background:var(--navy-soft', 'min-height:var(--btn-h']) assert.ok(rule.includes(w), w);
  for (const l of ['<a class="rk-go" href="/downturn.html">증시 하락장 점검 보기 →</a>', '<a class="rk-go" href="/insurance.html">보험금 점검 보기 →</a>', '<a class="rk-go" href="/insurance.html#auto">자동차보험 보험금 점검 보기 →</a>']) assert.ok(src.includes(l), l);
});
const SCRIPTS = ['ror-law.js', 'ror-sealed.js', 'ror-onboard.js', 'ror-risk.js'];
const settle = () => new Promise((r) => setTimeout(r, 30));
test('leaving by the link marks the sheet in the history entry, so that coming back opens it again', async () => {
  const p = await P.open({ page: 'ko/index.html', at: '2026-12-24T03:00:00Z', scripts: SCRIPTS, store: {} }), kept = [];
  p.win.history.replaceState = (s) => kept.push(s);
  p.win.RORLabs.openRisk('M4');
  const a = p.doc.querySelector('.ob-m .rk-go'); assert.equal(a.getAttribute('href'), '/downturn.html');
  a.onclick(); assert.equal(JSON.stringify(kept), '[{"ror":1,"risk":"M4"}]');
  /* over to another area by the chips at the end: that one is remembered */
  p.doc.querySelectorAll('.rk-chips button').find((b) => b.textContent.startsWith(p.win.RORLabs._.T.mods.M1)).onclick();
  p.doc.querySelector('.ob-m .rk-go').onclick(); assert.equal(JSON.stringify(kept[1]), '{"ror":1,"risk":"M1"}');
});
test('the first screen opens the marked sheet, and nothing without a mark', async () => {
  const open = async (state) => {
    const p = await P.open({ page: 'ko/index.html', at: '2026-12-24T03:00:00Z', scripts: SCRIPTS, store: {}, state }); await settle();
    const m = p.doc.querySelector('.ob-m'); return m && m.textContent;
  };
  assert.ok((await open({ ror: 1, risk: 'M4' })).includes('증시 하락장 점검'));
  for (const s of [null, { ror: 1 }, { ror: 1, risk: 'x' }]) assert.equal(await open(s), null, JSON.stringify(s));
});
test('the page is called 증시 하락장 점검 everywhere a visitor reads it', () => {
  for (const f of ['downturn.html', 'business.html', 'terms.html', 'assets/ror-risk.js']) {
    const text = read(f); assert.ok(text.includes('증시 하락장 점검'), f);
    assert.doesNotMatch(text.replace(/\/\*[\s\S]*?\*\//g, ''), /(?<!증시 )하락장 점검/, f);
  }
  assert.match(read('downturn.html'), /<h1>증시 하락장 점검<\/h1>/); assert.match(read('downturn.html'), /<title>증시 하락장 점검 · /);
});
test('the timed passphrase window waits for another visit when the reader is coming back to a sheet', () => {
  assert.match(read('assets/ror-onboard.js'), /if\(state\.needsMigration&&.*&&!\(history\.state&&history\.state\.risk\)\)\{setTimeout/);
});
test('the bar leaves room for the status bar of the app, and does not cover what is scrolled to', () => {
  assert.match(read('assets/ror-site.css'), /\.side-nav\{[^}]*padding-top:env\(safe-area-inset-top/);
  PAGES.forEach((f) => assert.ok(read(f).includes('html{scroll-padding-top:72px}'), f));
  const sync = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'scripts', 'sync.mjs'), 'utf8');
  PAGES.forEach((f) => assert.ok(sync.includes("'" + f + "'"), f));
});
