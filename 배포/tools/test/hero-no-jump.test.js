/* The first screen does not jump when its scripts run (2026-12-20). On a phone the sign-up box and the "내 기준" card
   were filled in about a second after the first paint, above the text and the buttons, and pushed them 766px down
   (layout shift 0.9 for every first visit). The page now keeps their room from the start. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const site = path.join(__dirname, '..', '..', 'site');
const hero = require(path.join(site, 'assets', 'ror-hero.js'));
const read = (...p) => fs.readFileSync(path.join(site, ...p), 'utf8').replace(/\r\n/g, '\n');
const css = read('assets', 'ror-site.css');
const page = read('ko', 'index.html');

test('the two boxes the scripts fill start empty and not hidden', () => {
  assert.match(page, /<div class="signup" id="signup" aria-label="가입하기"><\/div>/);
  assert.match(page, /<section class="mine" id="mine" aria-labelledby="mine-t"><\/section>/, 'no hidden: an empty box keeps its room');
});

test('empty boxes keep the room they will need, and are not seen while empty', () => {
  const rule = (sel, px) => assert.ok(css.includes(sel + '{min-height:' + px + 'px}'), sel + ' ' + px);
  /* .signup:empty{display:none} elsewhere: without display the min-height is never used (it was 0px live, 2026-12-20) */
  assert.ok(css.includes('.signup:empty{display:none}'), 'the rule this one has to beat');
  assert.ok(css.includes('.hero-foot .signup:empty:not(.drawn){display:grid;min-height:278px}'), 'shown, with its room, while empty and not yet drawn');
  rule('.hero-foot .mine:empty', 497);
  assert.match(css, /@media \(max-width:560px\)\{\.hero-foot \.mine:empty\{min-height:530px\}\}/);
  assert.match(css, /@media \(max-width:465px\)\{\.hero-foot \.signup:empty:not\(\.drawn\)\{min-height:298px\}\.hero-foot \.mine:empty\{min-height:568px\}\}/);
  assert.match(css, /@media \(max-width:351px\)\{\.hero-foot \.mine:empty\{min-height:606px\}\}/);
  assert.ok(css.includes('.hero-foot .signup:empty,.hero-foot .mine:empty{visibility:hidden}'));
});

test('once drawn, an empty sign-up box (locked data on this device) takes no room', () => {
  assert.match(read('assets', 'ror-account.js'), /box\.textContent='';box\.classList\.add\('drawn'\);/);
});

test('the band for the cards is there before the script measures it', () => {
  assert.ok(css.includes('.hero-foot{margin-top:min(56vw,350px)}'));
  /* on phones the guess is within 12px of what ror-hero.js asks for (sign-up box width = screen - 68px, orb 148px) */
  for (const [w, h] of [[320, 568], [360, 740], [375, 812], [390, 844], [414, 896], [430, 932]]) {
    const G = hero.heroFit(w, h);
    const band = 2 * (Math.max(hero.stageHalf(G, (w - 68) / 2), 148 / 2) + 12);
    const guess = Math.min(0.56 * w, 350);
    assert.ok(Math.abs(guess - band) <= 12, `${w}x${h}: guess ${guess} band ${band}`);
  }
  /* a phone held sideways (height 500px or less) gets its own cap, within 30px */
  assert.ok(css.includes('@media (max-height:500px){.hero-foot{margin-top:min(56vw,380px)}}'));
  for (const [w, h] of [[667, 375], [740, 360], [812, 375], [844, 390], [896, 414], [932, 430]]) {
    const G = hero.heroFit(w, h);
    const band = 2 * (Math.max(hero.stageHalf(G, Math.min(w - 68, 560) / 2), 148 / 2) + 12);
    const guess = Math.min(0.56 * w, 380);
    assert.ok(Math.abs(guess - band) <= 30, `${w}x${h}: guess ${guess} band ${band}`);
  }
});

test('the score in the middle shows only once the script has placed it', () => {
  assert.ok(css.includes('.tunnel:not(.placed) .score{visibility:hidden}'));
  assert.match(read('assets', 'ror-hero.js'), /classList\.add\('placed'\)/);
});
