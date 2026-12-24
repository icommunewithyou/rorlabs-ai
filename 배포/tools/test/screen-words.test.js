'use strict';
/* the words on the screen say what the code does (found while writing the site manual, 2026-12-06) */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', '..', 'site', p), 'utf8');
const onboard = read('assets/ror-onboard.js');
const files = read('assets/ror-files.js');
const policy = read('privacy.html');
const page = read('ko/index.html');

test('stage 2 runs on the device: nothing says its inputs went to a server and were deleted', () => {
  assert.ok(onboard.includes("['2단계 입력값','보내지 않음']"), 'the receipt, Korean');
  assert.ok(onboard.includes("['Stage-2 inputs','not sent']"), 'the receipt, English');
  assert.ok(!onboard.includes("['2단계 입력값','계산 후 즉시 삭제']"));
  assert.ok(!onboard.includes("['Stage-2 inputs','deleted after compute']"));
  assert.ok(!policy.includes('2단계를 서버에서 계산할 때만'), 'the policy');
  assert.ok(policy.includes('2단계는 내 기기에서 계산해요. 입력값은 서버로 보내지 않아요.'));
});

test('stage 2 is not said to narrow the range: it does for some people and not for others', () => {
  assert.ok(!/좁아져/.test(onboard), 'Korean');
  assert.ok(!/narrows/.test(onboard), 'English');
  assert.ok(onboard.includes('내 사정이 숫자에 더 반영돼요'));
  assert.ok(onboard.includes('오차 범위가 꼭 좁아지는 것은 아니에요'));
  assert.ok(onboard.includes('The range does not always get narrower'));
  assert.ok(!onboard.includes('sent nowhere'), 'the index record is sent after a result');
});

test('the button that opens a provider page is not called fetching: the person downloads the file there', () => {
  for (const s of [onboard, files]) { assert.ok(!s.includes('인증서로 가져오기')); assert.ok(!s.includes('Fetch with my login')); }
  assert.ok(files.includes("cert:'기관에서 내려받기'"));
  assert.ok(files.includes("cert:'Download from the provider'"));
  assert.ok(onboard.includes("s2Files:'기관에서 내려받기 · 내 파일 보관함'"));
  assert.ok(onboard.includes("s2Files:'Download from the provider · my file vault'"));
});

test('no audit record is promised: there is none in the code', () => {
  assert.ok(!onboard.includes('감사 기록'));
  assert.ok(!onboard.includes('under audit'));
  assert.ok(!page.includes('운영자도 기록을 남겨야 합니다'));
  assert.ok(onboard.includes('지수 기록은 무작위 번호로만 저장하고, 아이디는 함께 저장하지 않아요.'));
  assert.ok(onboard.includes('알림을 켜면 알림 받는 브라우저 정보 옆에 이 번호가 함께 저장돼요.'));
  assert.ok(onboard.includes('알림과 기업 제안을 둘 다 켜면 그 브라우저를 통해 계정과 이 번호가 서버에서 이어질 수 있어요.'), 'the one way the two can be joined is said');
  assert.ok(onboard.includes('through that browser the server can connect your account and this number'));
  assert.ok(!onboard.includes('어떤 경우에도 서버에 남지 않아요'), 'district names are kept for alerts and place pairing');
  assert.ok(onboard.includes('소득·건강 정보와 상세 주소는 서버에 저장하지 않아요. 알림이나 장소 연결을 켜면 시·군·구 이름까지 저장돼요.'));
  assert.ok(onboard.includes("['소득·건강·상세 주소·입력값','없음']"));
  assert.ok(onboard.includes("['Income, health, street address, inputs','never']"));
  assert.ok(page.includes('지수 기록은 무작위 번호로만 저장됩니다'));
  assert.ok(!page.includes('이름 대신 쓰는 번호') && !read('privacy.html').includes('이름 대신 쓰는 번호'), 'the number is explained, not hinted at');
  assert.ok(page.includes('기록을 구분하려고 무작위로 만든 번호(이름이나 전화번호가 아니에요)'));
  assert.ok(read('privacy.html').includes('무작위로 만든 번호(이름이나 전화번호가 아니에요)로 묶인 결과 숫자만'));
  assert.ok(!read('index.html').includes('audited request'), 'the English page');
  assert.ok(read('index.html').includes('Your index record is stored under this ID only'));
});

test('the number that marks a record has one name in Korean: 무작위 번호', () => {
  assert.ok(onboard.includes("['무작위 번호','····'+s.token.slice(-4)]"), 'the receipt');
  assert.ok(onboard.includes('위험 구간·무작위 번호만 가요'), 'the first question');
  for (const f of ['ko/index.html', 'privacy.html', 'terms.html', 'assets/ror-onboard.js', 'assets/ror-keep.js']) assert.ok(!/가명 토큰|익명 번호|익명 지수 번호|이름 대신 쓰는 번호/.test(read(f)), f);
});

test('the receipt lists everything that went to the server: eight area indexes, without health, and the group label too', () => {
  const E = require('../../api/engine.js'), s1 = { age: 40, sex: 'm', occ: 0, house: 1, income: 363, health: 1, housing: 0, sido: '서울특별시', sgg: '서초구', country: 'KR', assets: { dep: 100 } };
  const sent = Object.keys(E.serverPayload('t', s1, E.stage1(s1)).index_modules); assert.equal(sent.length, 8); assert.ok(!sent.includes('M1'));
  assert.ok(onboard.includes("['영역 지수 (건강 제외)','8개']"));
  assert.ok(page.includes('종합 지수와 건강을 뺀 영역 지수 <b>8</b>개'), 'the band under the first screen');
  assert.ok(!/영역 지수 (<b>)?9|영역 9개\)/.test(page) && !/9 areas\)/.test(read('index.html')));
  assert.ok(onboard.includes("['그룹 표시 (나라·나이대·시·도·직업군)','있음']"));
  assert.ok(onboard.includes("['Area indexes (without health)','8']"));
  assert.ok(onboard.includes("['Group label (country, age band, region, job group)','yes']"));
});
