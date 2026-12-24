'use strict';
/* The 보험금 점검 page: insurer disclosures side by side, no ranking, no tracking, only the associations' and FSS links. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', '..', 'site');
const read = rel => fs.readFileSync(path.join(SITE, rel), 'utf8');
const page = () => read('insurance.html');
const script = () => read('assets/ror-insurance.js');

const NOTICE = '생명보험협회·손해보험협회·금융감독원에 공시된 숫자를 같은 기준으로 옮겨 놓은 것이에요. 어느 회사가 낫다고 말하지 않고, 가입을 권하지 않아요. 과거 숫자는 앞으로를 보장하지 않아요.';
const CAVEATS = [
  '협회 보험금 지급 비교공시에 실린 회사를 모두 실었어요.',
  '청구 건수가 적은 회사는 몇 건만으로도 비율이 크게 움직여요.',
  '지급여력비율은 보험금을 줄 능력을 보여 주는 비율로, 높을수록 그 능력이 커요. 경과조치 적용 후 값이에요.',
];
const BANNED = ['추천', '1위', '최고', '가장 안정', '베스트', '순위', '보험료 비교'];
const HOSTS = ['pub.insure.or.kr', 'consumer.insure.or.kr', 'kpub.knia.or.kr', 'consumer.knia.or.kr', 'fine.fss.or.kr', 'www.fss.or.kr'];

test('page is Korean and carries the notice and the three caveats word for word', () => {
  const h = page();
  assert.match(h, /<html lang="ko"/);
  assert.ok(h.includes(NOTICE), 'notice');
  CAVEATS.forEach(c => assert.ok(h.includes(c), c));
});

test('no ranking or price-comparison words in the page or its script', () => {
  const text = page() + script();
  BANNED.forEach(w => assert.ok(!text.includes(w), w));
});

test('outside links go only to the associations and the FSS', () => {
  const urls = page().match(/https?:\/\/[^"'\s<>)]+/g) || [];
  assert.ok(urls.length >= 2, 'noscript links');
  urls.filter(u => new URL(u).hostname !== 'rorlabs.ai')
    .forEach(u => assert.ok(HOSTS.includes(new URL(u).hostname), u));
});

test('no offers script, and a noscript fallback with both associations', () => {
  const h = page();
  assert.ok(!h.includes('ror-offers.js'));
  const ns = (h.match(/<noscript>([\s\S]*?)<\/noscript>/) || [])[1] || '';
  assert.ok(ns.includes('이 표는 JavaScript가 필요해요'));
  assert.ok(ns.includes('https://pub.insure.or.kr/'));
  assert.ok(ns.includes('https://kpub.knia.or.kr/'));
});

test('the scripts load in order, deferred and versioned', () => {
  const srcs = [...page().matchAll(/<script src="([^"]+)"([^>]*)><\/script>/g)];
  assert.deepStrictEqual(srcs.map(m => m[1].replace(/\?v=.*/, '')),
    ['/assets/insurers-data.js', '/assets/ror-brokers.js', '/assets/ror-insurers.js', '/assets/ror-insurance.js', '/assets/ror-back.js']);
  srcs.forEach(m => { assert.match(m[1], /\?v=\d{8}[a-z]$/); assert.match(m[2], /\bdefer\b/); });
});

test('the only inline script is the theme line, the same as check.html', () => {
  const inline = h => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.deepStrictEqual(inline(page()), inline(read('check.html')));
  assert.strictEqual(inline(page()).length, 1);
});

test('page has the three table choices, the three situations and the table', () => {
  const h = page();
  ['life', 'long', 'auto'].forEach(v => assert.ok(h.includes(`data-view="${v}"`), v));
  ['claim', 'agent', 'longterm'].forEach(v => assert.ok(h.includes(`name="situation" value="${v}"`), v));
  assert.match(h, /<table id="inTable"/);
  assert.ok(h.includes('<option value="" hidden>열 이름으로 고른 순서</option>'));
});

test('script sends nothing, stores nothing and never parses data as HTML', () => {
  const s = script();
  ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage.setItem', 'innerHTML', 'insertAdjacentHTML', 'outerHTML'].forEach(w => assert.ok(!s.includes(w), w));
});

test('#auto opens the car-insurance table first, #nonlife the long-term one', () => {
  const s = script();
  assert.match(s, /location\.hash === '#auto'/);
  assert.match(s, /location\.hash === '#nonlife'/);
});

test('an insurer whose claim figures are all zero reads "모두 0으로 공시", never 0%', () => {
  assert.ok(script().includes("'모두 0으로 공시'"));
});

test('the legal minimum solvency ratio is quoted with its source', () => {
  assert.ok(page().includes('보험업법 시행령 제65조 제2항 제1호'));
  assert.ok(page().includes('100%'));
});

test('a solvency cell for an insurer without transitional relief and no figure names why it is empty', () => {
  assert.ok(script().includes("'경과조치 미적용'"));
});

test('the car table says its complaints and solvency figures are firm-wide', () => {
  assert.ok(page().includes('자동차보험 표의 민원과 지급여력비율은 회사 전체 숫자예요.'));
});

test('a row filled from FISIS links to FISIS and says why', () => {
  const s = script();
  assert.match(s, /f\.noRelief \? data\.sources\.solvencyNoRelief/);
  assert.ok(page().includes('경과조치를 쓰지 않는 회사의 지급여력비율은 금융감독원 금융통계정보시스템에서 옮겼어요.'));
});

test('a non-life row links to the non-life solvency screen when the source has one', () => {
  assert.match(script(), /f\.sector === 'nonlife' && s\.urlNonlife/);
});
