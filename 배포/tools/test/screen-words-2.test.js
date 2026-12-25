'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '../../site');
const read = f => fs.readFileSync(path.join(SITE, f), 'utf8');
const ko = read('ko/index.html');
const en = read('index.html');
const onboard = read('assets/ror-onboard.js');

test('the receipt card names what really leaves the device: up to three risk factors, the range and the group label', () => {
  assert.ok(!ko.includes('위험 요인 2개'), 'no fixed count of two');
  assert.ok(ko.includes('구간으로만 뭉뚱그린 위험 요인 최대 3개'));
  assert.ok(ko.includes('지수 9개(종합 1개와 건강을 뺀 영역 8개), 오차 범위'));
  assert.ok(ko.includes('그룹 표시(나라·나이대·시·도·직업군)'));
  assert.ok(ko.includes('담기지 않는 것: 소득, 건강 관련 답변, 상세 주소'));
  assert.ok(!/two risk factors|2 risk factors/.test(en));
  assert.ok(en.includes('up to 3 risk factors as rough bands'));
});

test('the share card shows the month of the device, not a fixed month', () => {
  assert.ok(!ko.includes('2026년 9월'), 'no fixed month on the Korean page');
  assert.ok(!en.includes('Risk Index · Sep 2026'), 'no fixed month on the English card');
  assert.ok(!/month:'[^']*'/.test(onboard), 'no fixed month in the script');
  assert.match(onboard, /getMonth\(\)/, 'the month comes from the clock');
  for (const html of [ko, en]) assert.match(html, /<div class="top"><span data-card-top>[^<·]+<\/span><span>ROR Labs<\/span><\/div>/, 'the script fills in the month');
  assert.match(onboard, /\[data-card-top\]/);
});

test('the third tile of the share card is the safety rank, not a month that is never counted', () => {
  assert.ok(!ko.includes('집계 중') && !ko.includes('이번 달 변화'));
  assert.ok(!/no data yet|this month’s change/.test(en));
  assert.ok(!onboard.includes('thisMonth'));
  assert.match(ko, /<div>안전 순위<b data-my="rank">1,817위<\/b><\/div><\/div>/);
  assert.match(en, /<div>Safety rank<b data-my="rank">[\d,]+<\/b><\/div><\/div>/);
  assert.match(onboard, /rankTile:'안전 순위'/);
  assert.match(onboard, /rankTile:'Safety rank'/);
  /* that the tile follows the visitor's own rank is tested on the running page: home-numbers.test.js */
  assert.ok(ko.includes('카드에 들어가는 것: 지수, 등급, 영역 이름 두 개, 안전 순위(가상의 1만 명 중).'));
});

test('the first screen calls the area 교통, like everywhere else', () => {
  assert.ok(!ko.includes('<li>운전</li>'));
  assert.ok(ko.includes('<li>건강</li><li>돈</li><li>교통</li><li>집</li><li>마음</li>'));
  assert.ok(en.includes('<li>Health</li><li>Money</li><li>Transport</li><li>Home</li><li>Mind</li>'));
});
