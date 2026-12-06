'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '../../site');
const read = f => fs.readFileSync(path.join(SITE, f), 'utf8');
const ko = read('ko/index.html');
const en = read('index.html');
const risk = read('assets/ror-risk.js');

test('the stage-2 button says what stage 2 does, without promising a more exact number', () => {
  assert.ok(!ko.includes('정밀하게'));
  assert.ok(ko.includes('data-stage2><span class="t">내 정보를 더해서 보기</span>'));
  assert.ok(!/sharper/i.test(en));
  assert.ok(en.includes('data-stage2><span class="t">Add my own records to the number</span>'));
});

test('the stage-2 link in the area view does not promise a more exact number either', () => {
  assert.ok(!risk.includes('더 정확하게') && !/Sharpen/.test(risk));
  assert.ok(risk.includes("s2:'2단계에서 내 정보 더하기'"));
  assert.ok(risk.includes("s2:'Add my records in stage 2'"));
});
