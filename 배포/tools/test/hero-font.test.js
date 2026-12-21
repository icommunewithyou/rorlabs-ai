/* The first screen is drawn in a small preloaded copy of Pretendard (2026-12-21), so a phone does not redraw it when the
   full font arrives from the CDN. If the first-screen text changes, a new character would be drawn in the phone's own
   font and jump again: these tests fail until tools/hero-font.js is run again. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const site = path.join(__dirname, '..', '..', 'site');
const font = require(path.join(__dirname, '..', 'hero-font.js'));
const read = (...p) => fs.readFileSync(path.join(site, ...p), 'utf8').replace(/\r\n/g, '\n');
const css = read('assets', 'ror-site.css');
const page = read('ko', 'index.html');
const woff2 = fs.readFileSync(path.join(site, 'assets', 'fonts', 'ror-hero-kr.woff2'));
const URL = '/assets/fonts/ror-hero-kr.woff2';
const face = (css.match(/@font-face\{font-family:"ROR Hero KR";[^}]*\}/) || [''])[0];

test('the font holds every character the first screen shows', () => {
  const cps = font.heroCodePoints(page);
  assert.ok(cps.length > 50, 'chips, heading, score, lead and buttons were found: ' + cps.length);
  const has = font.woff2CodePoints(woff2);
  const missing = cps.filter(c => !has.has(c)).map(c => String.fromCodePoint(c));
  assert.deepStrictEqual(missing, [], 'run node tools/hero-font.js <PretendardVariable.woff2>');
  for (let c = 0x30; c <= 0x39; c++) assert.ok(has.has(c), 'digits of the lead and the score');
});

test('its unicode-range is the one built from the page', () => {
  assert.ok(face, '@font-face for ROR Hero KR in ror-site.css');
  assert.ok(face.includes('unicode-range:' + font.unicodeRange(font.heroCodePoints(page)) + '}'), 'run node tools/hero-font.js again');
  assert.ok(face.includes('src:url(' + URL + ') format("woff2")'));
  assert.ok(face.includes('font-weight:400 800'), 'lead 400 to heading 800');
  assert.ok(face.includes('font-display:swap'), 'never invisible text if the file is slow');
});

test('the page preloads the same file the stylesheet asks for', () => {
  assert.ok(page.includes('<link rel="preload" href="' + URL + '" as="font" type="font/woff2" crossorigin>'), 'crossorigin: fonts are fetched that way, or the preload is wasted');
  assert.ok(page.indexOf('rel="preload" href="' + URL) < page.indexOf('/assets/fonts/pretendard/pretendard.css'), 'asked for before the Pretendard stylesheet');
  assert.ok(woff2.length < 40 * 1024, 'small enough not to slow the first paint: ' + woff2.length + ' bytes');
});

test('the first-screen parts use it, and the rest of the page does not', () => {
  assert.ok(css.includes('.hero .chips,.hero-foot .lead,.hero .cta,.tunnel .orb{font-family:"ROR Hero KR",var(--kr)}'));
  assert.ok(css.includes('.hero h1{font-family:"ROR Hero KR",var(--kr);'));
  assert.strictEqual(css.split('"ROR Hero KR"').length - 1, 3, 'the face and the two rules only');
});

test('the cut-down copy does not carry the reserved name, and the license goes with it', () => {
  const names = font.woff2Names(woff2);
  [1, 3, 4, 6, 16, 17].forEach(id => assert.ok(!/Pretendard/.test(names[id] || ''), 'name ' + id + ': ' + names[id]));
  Object.keys(names).filter(id => id >= 256).forEach(id => assert.ok(!/Pretendard/.test(names[id]), 'instance name ' + id + ': ' + names[id]));
  assert.strictEqual(names[1], 'ROR Hero KR');
  assert.match(names[0], /Kil Hyung-jin/, 'the copyright line is kept');
  assert.match(read('assets', 'fonts', 'OFL.txt'), /SIL OPEN FONT LICENSE Version 1\.1[\s\S]*Reserved Font Name Pretendard|Reserved Font Name Pretendard[\s\S]*SIL OPEN FONT LICENSE Version 1\.1/);
});

/* 2026-12-21: with the site compressed the first paint came before Chrome had started using the preloaded font, so a slow
   phone drew the heading and chips in a wider font for one frame and the sign-up box jumped. ror-hero-wait.js keeps the
   first screen laid out but unseen until the font can be used, at most 3s. */
const wait = read('assets', 'ror-hero-wait.js');
test('the first screen waits for its font: a plain script right after the stylesheets, before the body', () => {
  const tag = page.match(/<script src="\/assets\/ror-hero-wait\.js\?v=[0-9a-z]+"><\/script>/);
  assert.ok(tag, 'loaded as a plain script: async or defer would run after the first paint');
  const at = page.indexOf(tag[0]);
  assert.ok(at > page.lastIndexOf('<link rel="stylesheet"') && at < page.indexOf('</head>'), 'after every stylesheet, so the font face exists');
});

test('the wait hides only the first screen, and never for long', () => {
  assert.ok(css.includes('html.hero-wait .hero>*{visibility:hidden}'), 'laid out but not shown: a hidden box that moves is not a layout shift');
  assert.ok(!/hero-wait[^{]*\{[^}]*display:\s*none/.test(css), 'display:none would skip the layout the wait is for');
  assert.match(wait, /LONGEST_WAIT_MS = 3000;/);
  assert.ok(wait.indexOf('setTimeout(show, LONGEST_WAIT_MS)') < wait.indexOf("classList.add('hero-wait')"), 'the way out is set before the page is hidden');
  assert.match(wait, /fonts\.load\('800 34px "ROR Hero KR"'/);
  assert.match(wait, /fonts\.load\('400 16px "ROR Hero KR"'/);
  assert.match(wait, /\.then\(show, show\)/, 'a failed load shows the page too');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(wait), 'sends nothing');
});
