/* Run: node --test tools/test — the app picture on the first page matches what the server keeps */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const ko = read('ko/index.html');
const en = read('index.html');

test('the app picture does not say the server keeps 12 months of the index', () => {
  assert.ok(!ko.includes('<span class="num">12개월</span>'));
  assert.ok(ko.includes('<div class="row"><b>지수 + 오차 범위</b><span class="num">최신</span></div>'));
  assert.ok(!en.includes('<span class="num">12 mo</span>'));
  assert.ok(en.includes('<div class="row"><b>Index + range</b><span class="num">latest</span></div>'));
});

test('the app picture says "상세 주소" / "street address", since district names can be stored', () => {
  assert.ok(!ko.includes('<b>소득 · 건강 · 주소</b>'));
  assert.ok(ko.includes('<b>소득 · 건강 · 상세 주소</b>'));
  assert.ok(!en.includes('<b>Income · health · address</b>'));
  assert.ok(en.includes('<b>Income · health · street address</b>'));
});
