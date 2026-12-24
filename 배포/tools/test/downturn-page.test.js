'use strict';
/* The 하락장 점검 page: KOFIA numbers side by side, no ranking, no tracking, nothing but the association's links. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', '..', 'site');
const read = rel => fs.readFileSync(path.join(SITE, rel), 'utf8');
const page = () => read('downturn.html');
const script = () => read('assets/ror-downturn.js');

const NOTICE = '협회에 공시된 숫자를 같은 기준으로 옮겨 놓은 것이에요. 어느 회사가 낫다고 말하지 않고, 가입을 권하지 않아요. 과거 숫자는 앞으로를 보장하지 않아요.';
const CAVEATS = [
  '이자율은 공시된 기간별 대표 이자율이에요. 고객 등급과 계좌 개설 방식에 따라 다를 수 있어요.',
  '60일 이자는 1,000만 원을 빌렸을 때의 예시예요. 실제 이자는 고객 등급과 회사 기준에 따라 달라요.',
  '민원은 활동계좌 10만 개당 건수예요. 계좌가 적은 회사는 몇 건만으로도 숫자가 크게 움직여요.',
];
const BANNED = ['추천', '1위', '최고', '가장 안정', '베스트', '순위'];
const HOSTS = ['kofia.or.kr', 'dis.kofia.or.kr'];

test('page is Korean and carries the notice and the three caveats word for word', () => {
  const h = page();
  assert.match(h, /<html lang="ko"/);
  assert.ok(h.includes(NOTICE), 'notice');
  CAVEATS.forEach(c => assert.ok(h.includes(c), c));
});

test('no ranking words in the page or its script', () => {
  const text = page() + script();
  BANNED.forEach(w => assert.ok(!text.includes(w), w));
});

test('outside links go only to the association', () => {
  const urls = page().match(/https?:\/\/[^"'\s<>)]+/g) || [];
  assert.ok(urls.length >= 2, 'noscript links');
  urls.filter(u => new URL(u).hostname !== 'rorlabs.ai')   /* the canonical address is the page itself */
    .forEach(u => assert.ok(HOSTS.includes(new URL(u).hostname), u));
});

test('no offers script, and a noscript fallback with the association links', () => {
  const h = page();
  assert.ok(!h.includes('ror-offers.js'));
  const ns = (h.match(/<noscript>([\s\S]*?)<\/noscript>/) || [])[1] || '';
  assert.ok(ns.includes('이 표는 JavaScript가 필요해요'));
  assert.ok(ns.includes('https://kofia.or.kr/'));
  assert.ok(ns.includes('https://dis.kofia.or.kr/'));
});

test('the scripts load in order, deferred and versioned', () => {
  const srcs = [...page().matchAll(/<script src="([^"]+)"([^>]*)><\/script>/g)];
  assert.deepStrictEqual(srcs.map(m => m[1].replace(/\?v=.*/, '')),
    ['/assets/brokers-data.js', '/assets/ror-brokers.js', '/assets/ror-downturn.js', '/assets/ror-back.js']);
  srcs.forEach(m => { assert.match(m[1], /\?v=\d{8}[a-z]$/); assert.match(m[2], /\bdefer\b/); });
});

test('the only inline script is the theme line, the same as check.html', () => {
  const inline = h => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.deepStrictEqual(inline(page()), inline(read('check.html')));
  assert.strictEqual(inline(page()).length, 1);
});

test('page has the situation boxes and the sortable table', () => {
  const h = page();
  ['credit', 'app', 'report'].forEach(v => assert.ok(h.includes(`name="situation" value="${v}"`), v));
  assert.match(h, /<table id="dtTable"/);
});

test('script sends nothing, stores nothing and never parses data as HTML', () => {
  const s = script();
  ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage.setItem', 'innerHTML', 'insertAdjacentHTML', 'outerHTML'].forEach(w => assert.ok(!s.includes(w), w));
});

test('the rate column is named by its period (61~90일), not "61일 이상"', () => {
  const h = page();
  assert.ok(!h.includes('61일 이상') && !h.includes('61일 넘게'));
  assert.ok(h.includes('61~90일'));
});

test('the expand marker is drawn on the firm-name cell, which is a th', () => {
  assert.match(page(), /tr\.firm th:first-child::before/);
});

test('the page says which firms are listed, so no one reads a gap as a choice', () => {
  assert.ok(page().includes('신용거래융자 이자율을 공시한 증권사를 모두 실었어요'));
});

test('the sort menu falls back to a neutral label when the order came from a column header', () => {
  assert.ok(page().includes('<option value="" hidden>열 이름으로 고른 순서</option>'));
  assert.match(script(), /sel\.value = listed && dir === 'asc' \? key : ''/);
});

test('the rating ratios say what they count: stocks, latest call, own grades folded into three', () => {
  assert.ok(page().includes('<li>리포트 매수·중립·매도는 최근 1년 동안 리포트를 낸 종목 수에 대한 비율이에요. 리포트 건수가 아니고, 한 종목의 의견이 바뀌었으면 가장 최근 것만 세요. 비중축소처럼 회사마다 다른 등급은 각 회사가 이 셋 중 하나로 나눠 공시해요.</li>'));
  assert.ok(script().includes("'종목 수 기준이에요(리포트 건수 아님). 종목마다 가장 최근 의견만 세고, 비중축소 같은 회사 등급은 셋 중 하나로 나눠 공시해요.'"));
});

const RATINGS_URL = 'https://dis.kofia.or.kr/websquare/index.jsp?w2xPath=/wq/fundMgr/DISFundMgrInvestRatingStut.xml&amp;divisionId=MDIS03003001000000&amp;serviceId=SDIS03003001000';

test('the page says the rating ratios change at quarter-ends and links to the association to check them', () => {
  assert.ok(page().includes('<li>협회는 리포트 투자등급 비율을 분기 말(3·6·9·12월 말) 기준으로 내요. 협회 화면의 기준일자 칸은 오늘 날짜로 시작하지만, 어떤 날을 넣어도 그 앞 분기 말 숫자가 나와요. <a href="' + RATINGS_URL + '" rel="noopener">협회에서 직접 보기</a></li>'));
});

test('the badge and the opened row name the rating base date and how to look it up', () => {
  const s = script();
  assert.match(s, /' · 리포트 등급 ' \+ dateLabel\(data\.sources\.ratings\.asOf\)/);
  assert.match(s, /'리포트 투자등급 비율\(' \+ dateLabel\(r\.asOf\) \+ ' 기준, 그 전 1년\)'/);
  assert.ok(s.includes("'협회에서 직접 보기'"));
  assert.match(s, /'협회 화면의 기준일자 칸에 ' \+ r\.asOf \+ ' 날짜를 넣고 검색하면 같은 숫자가 나와요\.'/);
});
