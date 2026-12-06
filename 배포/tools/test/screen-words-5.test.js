/* Run: node --test tools/test — the receipt card speaks about the index record, and names the address lookup that passes through the server */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SITE = path.join(__dirname, '../../site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const ko = read('ko/index.html');
const en = read('index.html');

test('the Korean receipt card says what the index record leaves out, not that nothing typed ever leaves', () => {
  assert.ok(!ko.includes('나가지 않은 것:'));
  assert.ok(ko.includes('지수 기록에 담기지 않는 것: 소득, 건강 관련 답변, 상세 주소, 그 밖에 내가 답한 모든 것.'));
  assert.ok(ko.includes('"이 건물 확인"에서 찾는 주소는 공공데이터를 찾으려고 서버를 거치지만 저장하지 않아요.'));
});

test('the English receipt card matches', () => {
  assert.ok(!en.includes('Never left:'));
  assert.ok(en.includes('Not in the index record: your income, your health answers, your street address, everything else you answered.'));
  assert.ok(en.includes('An address you look up in "Check this building" passes through the server to reach public data and is not stored.'));
});
