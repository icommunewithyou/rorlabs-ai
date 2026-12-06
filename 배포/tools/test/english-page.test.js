'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '../../site');
const en = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const ko = fs.readFileSync(path.join(SITE, 'ko/index.html'), 'utf8');
const offers = require('../../site/assets/ror-offers.js');
const suggest = require('../../site/assets/ror-suggest.js');

const HANGUL = /[가-힣]/;
function keysOf(o) { return Object.keys(o).sort(); }

test('the English page has the sign-up card in the hero', () => {
  const hero = en.indexOf('class="hero-foot"');
  const card = en.indexOf('id="signup"');
  assert.ok(card > hero, 'the card is inside the foot of the hero');
  assert.strictEqual(en.split('id="signup"').length - 1, 1);
});

test('the English page has the tips section before the privacy section, with the same form fields as the Korean page', () => {
  const ideas = en.indexOf('<section class="block" id="ideas">');
  assert.ok(ideas > 0 && ideas < en.indexOf('<section class="block" id="privacy">'));
  for (const hook of ['id="ideaKind"', 'id="ideaArea"', 'id="ideaText"', 'id="ideaBack"', 'data-area-box', 'data-text-label', 'data-left', 'data-note', 'data-list', 'data-back', 'data-back-words', 'data-inbox']) {
    assert.ok(ko.includes(hook), 'Korean page has ' + hook);
    assert.ok(en.includes(hook), 'English page has ' + hook);
  }
  const section = en.slice(ideas, en.indexOf('</section>', ideas));
  assert.ok(!HANGUL.test(section), 'the section is written in English');
});

test('the English page has the box of offers at the very bottom, marked as advertising', () => {
  const box = en.indexOf('id="offers"');
  assert.ok(box > en.lastIndexOf('<section class="block"'), 'no section comes after it');
  assert.ok(box < en.indexOf('<footer>'), 'it is above the footer');
  assert.strictEqual(en.split('id="offers"').length - 1, 1);
  assert.match(en, /id="offers" aria-label="[^"]*\(광고\)[^"]*" hidden/, 'hidden until there is something to show, and labelled as advertising');
});

test('the English page loads the offers and tips scripts and links the policy, terms and business pages', () => {
  assert.match(en, /data-load="[^"]*\/assets\/ror-account\.js\?v=\w+\|\/assets\/ror-link\.js\?v=\w+\|\/assets\/ror-offers\.js\?v=\w+/, 'offers load after the account and link scripts');
  assert.match(en, /<script src="\/assets\/ror-suggest\.js\?v=\w+" defer><\/script>/);
  for (const href of ['/privacy.html', '/terms.html', '/business.html']) assert.ok(en.includes('href="' + href + '"'), href);
  assert.ok(en.includes('href="#ideas"'), 'the section menu reaches the tips');
});

test('offers: English and Korean wording carry the same parts, and both keep the legally required (광고) mark, the sender and how to stop', () => {
  const k = offers.textFor('ko'), e = offers.textFor('en');
  assert.deepStrictEqual(keysOf(e), keysOf(k));
  for (const t of [k, e]) {
    assert.ok(t.mark.includes('(광고)'), 'the mark before the company name');
    assert.ok(t.note.includes('ROR Labs') && t.note.includes('rorlabs@naver.com'), 'who sends it');
  }
  assert.match(e.note, /turn off/i, 'how to stop, in English');
  assert.ok(!HANGUL.test(e.head + e.go + e.note), 'English wording apart from the mark');
  assert.strictEqual(offers.textFor('fr'), e, 'any other language reads English');
});

test('tips: English and Korean wording carry the same parts', () => {
  const k = suggest.wordsFor('ko'), e = suggest.wordsFor('en');
  assert.deepStrictEqual(keysOf(e.areas), keysOf(k.areas));
  assert.deepStrictEqual(keysOf(e.kinds), keysOf(k.kinds));
  assert.deepStrictEqual(keysOf(e.said), keysOf(k.said));
  for (const kind of Object.keys(k.kinds)) assert.deepStrictEqual(keysOf(e.kinds[kind]), keysOf(k.kinds[kind]));
  assert.ok(!HANGUL.test(JSON.stringify(e)), 'no Korean left in the English wording');
  assert.strictEqual(e.when('2026-12'), 'December 2026');
  assert.strictEqual(k.when('2026-12'), '2026년 12월');
  assert.strictEqual(e.when('nonsense'), '');
});
