/* Unit tests for the hero tunnel geometry in site/assets/ror-hero.js. Run: npm run test:hero */
'use strict';
const assert = require('node:assert/strict');
const H = require('../site/assets/ror-hero.js');

// heroFit(width, height) -> {mob, R, D, pp, cw, ch, vy}
assert.deepEqual(H.heroFit(1440, 900), { mob: false, R: 1512, D: 91, pp: 333, cw: 512, ch: 1024, vy: '50%' });
assert.deepEqual(H.heroFit(375, 812), { mob: true, R: 488, D: 29, pp: 107, cw: 165, ch: 330, vy: '43%' });
assert.equal(H.heroFit(2560, 1440).R, 2016); // width capped at 1920

// cardAngle(i, n, step, spin) -> degrees in [-n*step/2, n*step/2)
assert.equal(H.cardAngle(4, 9, 20, 0), 0);
assert.equal(H.cardAngle(0, 9, 20, 0), -80);
assert.equal(H.cardAngle(0, 9, 20, -20), 80); // wraps
for (let s = -400; s < 400; s += 7.3) for (let i = 0; i < 9; i++) {
  const t = H.cardAngle(i, 9, 20, s); assert.ok(t >= -90 && t < 90, t);
}

// cardOpacity(theta) -> 0..1, fully visible to 78 degrees, gone at 84
assert.equal(H.cardOpacity(0), 1); assert.equal(H.cardOpacity(78), 1);
assert.equal(H.cardOpacity(-81), 0.5); assert.equal(H.cardOpacity(84), 0); assert.equal(H.cardOpacity(90), 0);

console.log('test-hero: ok');
