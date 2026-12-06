'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const script = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'ror-places.js'), 'utf8');
const policy = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'privacy.html'), 'utf8');

test('the code that carries places to a PC is called the place link code, on the screen and in the policy alike', () => {
  assert.ok(script.includes("pairBtn:'장소 연결 코드 만들기'"), 'the button');
  assert.ok(script.includes("pairCode:'장소 연결 코드'"), 'the label over the code');
  assert.ok(policy.includes('6자리 장소 연결 코드'), 'the policy');
  assert.ok(policy.includes('계정 연결 코드'), 'the other code keeps its own name');
});

test('the English screen calls it the place link code too', () => {
  assert.ok(script.includes("pairBtn:'Make a place link code'"), 'the button');
  assert.ok(script.includes("pairCode:'Place link code'"), 'the label over the code');
});
