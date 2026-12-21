'use strict';
/* 마음·관계 SNS: the plan's closing documents — the open-prep record, the operator manual and the live-test list */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const doc = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'docs', f), 'utf8');

test('the open-prep record has the SNS section with the version, the tests and what was not checked live', () => {
  const s = doc('2026-12-20-오픈-준비.md');
  const at = s.indexOf('## 마음·관계 SNS (2026-12-21)');
  assert.ok(at > -1, 'section');
  const sec = s.slice(at);
  ['20261221m', 'rorlabs-ko-v78', '3.3.0', 'check-site: ok', '8767', '휴대폰'].forEach((w) => assert.ok(sec.includes(w), w));
  assert.match(sec, /시험 \d[\d,]*개 통과/);
});

test('the operator manual has the SNS section: data folder, the three routes and the deploy note', () => {
  const s = doc('rorlabs-site-manual.html');
  const at = s.indexOf('마음·관계 SNS 기록');
  assert.ok(at > -1, 'section');
  ['api_data/sns-sync', 'PUT /api/account/sns-sync', 'POST /api/account/sns-sync/pull', 'POST /api/account/sns-sync/off',
    'api/도 함께 올리고 컨테이너를 다시 시작'].forEach((w) => assert.ok(s.includes(w), w));
});

test('the live-test list has the SNS checks to do on the real server and a phone', () => {
  const s = doc('실서버-시험-목록.md');
  const at = s.indexOf('## 8. 마음·관계 SNS');
  assert.ok(at > -1 && at < s.indexOf('## 9. 정리'), 'before the clean-up');
  const sec = s.slice(at, s.indexOf('## 9.'));
  ['카카오톡', '두 기기', '모든 기기에서 지우기', '공유', '폴더', '이용 기록 접근', '알림', '인스타그램', '틱톡', '유튜브'].forEach((w) => assert.ok(sec.includes(w), w));
});
