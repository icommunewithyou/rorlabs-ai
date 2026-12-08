/* The story viewer's tap zones must not cover the buttons and links on a card (2026-12-08). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const assets = path.join(__dirname, '..', '..', 'site', 'assets');
const onboard = fs.readFileSync(path.join(assets, 'ror-onboard.js'), 'utf8');
const week = fs.readFileSync(path.join(assets, 'ror-week.js'), 'utf8');

test('button rows and source lines on a story card sit above the tap zones', () => {
  assert.ok(onboard.includes('.ob-stn{position:absolute;'), 'tap zones are still absolute overlays');
  /* .ob-std has opacity, which makes its own stacking context, so the lift goes on the line, not the link */
  assert.ok(onboard.includes('.ob-stb .ob-ft,.ob-stb .ob-stsrc{position:relative;z-index:1}'), 'button rows and source lines are lifted');
});

test('the goal card source line carries the lifted class', () => {
  assert.ok(week.includes("I.el('div','ob-std ob-stsrc',I.esc(P.source))"), 'source line has ob-src');
});
