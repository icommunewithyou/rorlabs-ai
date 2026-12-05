/* Features on the Korean page that are not built yet carry a "곧 개발 예정" mark (2026-12-05). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const read = f => fs.readFileSync(path.join(__dirname, '..', '..', 'site', f), 'utf8').replace(/\r\n/g, '\n');
const page = read('ko/index.html'), onboard = read('assets/ror-onboard.js'), css = read('assets/ror-site.css');
function tile(cls) {
  const i = page.indexOf('class="tile ' + cls);
  assert.ok(i >= 0, cls);
  const next = page.indexOf('<div class="tile', i + 10);
  return page.slice(i, next > 0 ? next : page.indexOf('</section>', i));
}

test('each unbuilt feature is marked', () => {
  for (const cls of ['t-story', 't-pulse', 't-mind']) assert.match(tile(cls), /class="tag soon">[^<]*곧 개발 예정/, cls);
  assert.match(tile('t-score'), /class="tag soon">곧 개발 예정<\/span> 내 12개월 추이/);
  assert.match(page, /class="tag soon">모바일 앱 · 곧 출시 예정/);
  assert.match(page, /class="tag soon">읽을거리 · 곧 개발 예정/);
  assert.match(onboard, /stTitle:'예시 요약'/);
});

test('built features are not marked', () => {
  for (const cls of ['t-ask', 't-share', 't-future']) assert.ok(!/tag soon/.test(tile(cls)), cls);
});

test('the sample group trends no longer look live, and the sample article cannot be saved', () => {
  assert.ok(!/class="tag live">그룹 동향/.test(page));
  const art = page.slice(page.indexOf('읽을거리 · 곧 개발 예정'), page.indexOf('</article>', page.indexOf('읽을거리 · 곧 개발 예정')));
  assert.strictEqual((art.match(/<button type="button" disabled>/g) || []).length, 3);
});

test('the weekly recap tile and its story tell the same number', () => {
  assert.match(tile('t-story'), /1년에 ₩33,000/);
  assert.match(onboard, /t:'교통이 1년에 ₩33,000 더 나가요'/);
});

test('no claims about an app people cannot get yet, and no model version on the card', () => {
  assert.ok(!/웹과 앱 모두/.test(page));
  assert.ok(!/앱, 피드, 카드 어디서든/.test(page));
  assert.ok(!/카드에 들어가는 것:[^<]*모델 버전/.test(page));
});

test('"곧 개발 예정" has its own style', () => {
  assert.match(css, /\.tag\.soon\{/);
  assert.match(css, /\.app-copy ul\{grid-column:2;grid-row:1 \/ span 3;/);
});
