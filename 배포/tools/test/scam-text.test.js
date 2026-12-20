/* "이 문자 괜찮아?" (check.html, a pilot): the rules that find scam signals in a pasted text, on this device. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const S = require('../../site/assets/ror-scamtext.js');
const ids = text => S.check(text).signals.map(s => s.id);

test('every rule says where it comes from and when', () => {
  assert.ok(S.RULES.length >= 10);
  for (const r of S.RULES) {
    assert.match(r.id, /^[a-z-]+$/, r.id);
    assert.ok(r.title && r.why, r.id);
    assert.ok(['high', 'mid'].includes(r.level), r.id);
    assert.match(r.source.url, /^https:\/\//, r.id);
    assert.match(r.source.date, /^20\d\d-\d\d(-\d\d)?$/, r.id);
    assert.ok(r.source.name, r.id);
  }
  assert.strictEqual(new Set(S.RULES.map(r => r.id)).size, S.RULES.length, 'ids are unique');
});

test('a fake fine notice with a short link', () => {
  const r = S.check('[Web발신]\n[교통민원24] 귀하의 교통법규 위반 범칙금 고지서가 발송되었습니다. 확인 bit.ly/3xYz9');
  assert.deepStrictEqual(r.links, ['bit.ly/3xYz9']);
  assert.deepStrictEqual(r.signals.map(s => s.id), ['short-link', 'public-agency', 'link'], 'strong signals first, then the rest in rule order');
});

test('a parcel notice, an app install, remote control', () => {
  assert.ok(ids('고객님 택배가 주소 불일치로 보관중입니다. 주소지 확인 https://cj-deliv.top/a').includes('parcel'));
  assert.ok(ids('보안 업데이트 앱을 설치해 주세요 http://x.kr/update.apk').includes('app-install'));
  assert.ok(ids('상담원 안내에 따라 팀뷰어 퀵서포트를 설치하세요').includes('remote-app'));
  assert.ok(ids('애니데스크 설치 후 접속번호를 알려주세요').includes('remote-app'));
});

test('card delivery and a call-back number', () => {
  const t = '신청하신 카드가 발급되어 오늘 배송 예정입니다. 본인이 신청하지 않으셨다면 02-1234-5678로 연락주세요';
  const got = ids(t);
  assert.ok(got.includes('card-delivery'), got);
  assert.ok(got.includes('call-back'), got);
});

test('a child asking a parent for gift cards', () => {
  const got = ids('엄마 나 폰 액정 깨져서 수리 맡겼어 이 번호로 문자해 급하게 문화상품권 사서 사진 찍어 보내줘');
  for (const id of ['family-new-phone', 'gift-card']) assert.ok(got.includes(id), id + ' in ' + got);
});

test('asking for an ID card, a PIN or money', () => {
  assert.ok(ids('민생지원금 신청을 위해 신분증 사진과 계좌 비밀번호를 입력하세요').includes('personal-info'));
  assert.ok(ids('민생지원금 신청을 위해 신분증 사진을 보내주세요').includes('public-agency'));
  assert.ok(ids('수사 중이니 안전계좌로 이체하세요').includes('money-transfer'));
});

test('an account takeover notice with a link', () => {
  assert.ok(ids('[알림] 회원님의 계정에서 비정상 로그인 시도가 감지되었습니다. 비밀번호 변경 https://login-check.xyz').includes('account'));
  assert.ok(!ids('로그인 시도가 감지되었습니다').includes('account'), 'without a link it is not this signal');
});

test('a government outage notice with a link is a known fake', () => {
  assert.ok(ids('[보호나라] 정부 시스템 장애로 보안 점검이 필요합니다 http://kisa-safe.com').includes('gov-outage-link'));
});

test('words split by a picture reader still match', () => {
  assert.ok(ids('범 칙 금  고 지 서  확 인  bit.ly/a').includes('public-agency'));
  assert.ok(ids('문 화 상 품 권 사 서 보 내 줘').includes('gift-card'));
});

test('an ordinary text has no signals, and the answer never says it is safe', () => {
  const r = S.check('오늘 저녁 7시에 식당에서 봬요. 늦으면 연락할게요');
  assert.strictEqual(r.count, 0);
  assert.deepStrictEqual(r.links, []);
  assert.ok(!/안전(해요|합니다)|괜찮아요|정상/.test(S.summary(r)), S.summary(r));
  assert.match(S.summary(r), /찾지 못했/);
  assert.match(S.summary(S.check('범칙금 bit.ly/1')), /신호/);
});

test('empty and odd input', () => {
  for (const v of ['', '   ', null, undefined, 42]) assert.strictEqual(S.check(v).count, 0);
  const long = 'a'.repeat(200000) + ' 범칙금';
  assert.strictEqual(S.check(long).count, 0, 'only the first part of a very long text is read');
});

test('strong signals come first', () => {
  const r = S.check('엄마 나 폰 고장났어 오늘까지 문화상품권 사서 보내줘 bit.ly/x');
  assert.deepStrictEqual(r.signals.map(s => s.id), ['family-new-phone', 'gift-card', 'short-link', 'link']);
});

test('ordinary messages give no strong signal', () => {
  const quiet = [
    '[삼성카드] 12,000원 결제완료. 문의 1588-8700',
    '엄마 택배 왔어?',
    '내일 신분증 가져오는 거 잊지 마세요',
    '메일은 user@naver.com 으로 보내 주세요',
    'hotpot 먹으러 갈래?',
    'It is fine.So go',
    '주문번호 20250101123456 확인했습니다',
    '건강검진 결과 괜찮대요. 걱정 마',
    '택배기사님이 문 앞에 두고 가셨대'
  ];
  for (const t of quiet) {
    const r = S.check(t);
    assert.deepStrictEqual(r.signals.filter(s => s.level === 'high').map(s => s.id), [], t);
  }
  assert.strictEqual(S.check('엄마 택배 왔어?').count, 0);
  assert.strictEqual(S.check('메일은 user@naver.com 으로 보내 주세요').links.length, 0);
  assert.strictEqual(S.check('It is fine.So go').links.length, 0);
});

test('a Korean word right after a link is not part of it', () => {
  const r = S.check('http://bit.ly/abc에서 확인하세요');
  assert.deepStrictEqual(r.links, ['http://bit.ly/abc']);
  assert.ok(r.signals.some(s => s.id === 'short-link'));
  assert.ok(ids('https://bit.ly에서 확인').includes('short-link'));
});

test('a hidden host, a port or a login part do not hide a short link', () => {
  assert.ok(ids('확인 http://naver.me@bit.ly/x').includes('short-link'));
  assert.ok(ids('확인 http://bit.ly:443/x').includes('short-link'));
});

test('wide letters and invisible spaces do not hide a signal', () => {
  assert.ok(ids('확인 ｂｉｔ.ｌｙ/abc').includes('short-link'));
  assert.ok(ids('범\u200b칙\u200b금 고지서 bit.ly/a').includes('public-agency'));
  assert.ok(ids('문\u200d화\u200d상\u200d품\u200d권 사서 보내줘').includes('gift-card'));
});

test('a long number is not a phone number', () => {
  assert.ok(!ids('본인이 아니면 주문번호 20250101123456 참고').includes('call-back'));
  assert.ok(ids('본인이 아니면 010-1234-5678로 전화 주세요').includes('call-back'));
});

test('even the worst long input is read quickly', () => {
  for (const t of ['a'.repeat(30000), 'a.'.repeat(15000), 'a-'.repeat(15000), '1'.repeat(30000), 'a1.b-'.repeat(6000)]) {
    const t0 = Date.now();
    S.check(t);
    assert.ok(Date.now() - t0 < 300, 'took ' + (Date.now() - t0) + ' ms');
  }
});

test('the rules file touches no page, storage or network', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'ror-scamtext.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage|document\.|innerHTML|sendBeacon/.test(src));
});

test('the page script sends nothing and writes no HTML', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'assets', 'ror-check.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|innerHTML|outerHTML|insertAdjacentHTML|location\.|history\./.test(src));
});

test('the page is hidden from search and has no inline handlers', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'check.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.ok(!/\son[a-z]+=/i.test(html), 'no inline event handlers');
  const inline = html.match(/<script>[\s\S]*?<\/script>/g) || [];
  assert.strictEqual(inline.length, 1, 'only the shared theme snippet is inline');
  assert.match(inline[0], /ror-theme/);
  const sitemap = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'sitemap.xml'), 'utf8');
  assert.ok(!sitemap.includes('check.html'), 'not in the sitemap while it is a pilot');
});
