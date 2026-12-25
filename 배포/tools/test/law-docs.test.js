/* Run: node --test tools/test — what the documents and the home page say about the legal area
   (docs/superpowers/specs/2026-12-23-법제도-지수-design.md §9, §10): the privacy policy, the site manual, the record and the
   sample person's numbers on the home page, which are written in by hand and must be what the engine gives. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../../api/engine.js');
const CAL = require('../../api/calib-data.js');
const FUTURE = require('../../site/assets/ror-future.js');
const { FIELDS } = require('../../api/law-calc.js');
const { RANK_MONTH } = require('../scale/population.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const text = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const n = (v) => Math.round(v).toLocaleString('ko-KR');
const policy = read('site/privacy.html'), manual = read('docs/rorlabs-site-manual.html'), home = read('site/ko/index.html'), onboard = read('site/assets/ror-onboard.js');
const GROUPS = ['집', '집을 팔 계획', '차', '연말정산', '연금'];
/* the engine's own weight and limit of the legal area: never told */
const SECRET = [/0\.0195/, /(^|[^\d.])5\.4\s?%/, /지수(로)?\s?(약\s?)?64(?!\d)/, /64점/];

/* ---- the privacy policy ---- */
test('the policy names the new second-stage answers among what stays on the device', () => {
  const kept = policy.slice(policy.indexOf('<h2>2. '), policy.indexOf('<h2>3. '));
  const items = kept.match(/<li>[\s\S]*?<\/li>/g) || [], item = (w) => items.find((s) => s.includes(w)) || assert.fail(w);
  const has = (li, words) => words.forEach((w) => assert.ok(li.includes(w), w));
  has(item('2단계의 법·제도 질문에 넣은 답(모두 선택)'), ['부동산', '차량', '연말정산', '집을 팔 계획', '연금', '이 기기에서만']);
  has(item('이 답을 뺀 지수만 서버로 가요'), ['기업 제안', '가족', '잠근 사본', '열 수 없어요']);
  assert.ok(!policy.includes('서버로 갑니다'));
});
test('the policy says everything the visitor\'s own share card shows, all of it with the new answers in', () => {
  const li = (policy.match(/<li>내가 직접 만드는 공유 카드[\s\S]*?<\/li>/) || [''])[0];
  for (const w of ['이 답까지 모두 넣어', '종합 지수', '등급', '안전 순위', '가장 안전한 영역', '위험이 가장 큰 영역', '금액 표시를 켜면', '1년에 예상되는 손해']) assert.ok(li.includes(w), w);
  /* what is on the card of the page: a new number there must be named in the policy too */
  const card = home.slice(home.indexOf('id="shareCard"'), home.indexOf('class="controls"'));
  assert.deepEqual([...card.matchAll(/data-my="(\w+)"/g)].map((m) => m[1]), ['idx', 'grade', 'el', 'best', 'top', 'rank']);
});
test('the policy says in the table of what is sent that the index is the one without them, and dates the change', () => {
  const row = policy.match(/<tr><td>지수 기록:[\s\S]*?<\/tr>/)[0];
  assert.match(row, /2단계의 법·제도 질문[^<]*빼고 계산/);
  assert.match(policy.slice(policy.indexOf('<h1>'), policy.indexOf('class="short"')), /법·제도[^<]*2026년 12월 24일/);
});

/* ---- the manual ---- */
test('the manual tells the version, the fines, the five groups of questions and where they stay', () => {
  for (const w of ['계산 엔진 ' + E.VERSION, '20261225f', 'rorlabs-ko-v93', '교통 과태료']) assert.ok(manual.includes(w), w);
  const at = manual.indexOf('<h3>6-1.'), part = manual.slice(at, manual.indexOf('<h2>7. '));
  assert.ok(at > -1, 'section 6-1');
  for (const g of GROUPS) assert.ok(part.includes('<tr><td>' + g + '</td>'), g);
  assert.ok(part.includes(FIELDS.length + '칸') && part.includes('이 답을 뺀'));
});
test('the manual has the averages the engine gives now', () => {
  const F = CAL.meta.F, M9 = CAL.L.M9, idx = n(F / E.T * 100), pct = (F * 100).toFixed(2) + '%';
  assert.match(manual, new RegExp('평균적인 어른의 지수</td><td>약 118 \\(연소득의 9\\.8%\\)</td><td>약 ' + idx + ' \\(연소득의 ' + pct.replace('.', '\\.') + '\\)'));
  const eok = Math.round(M9.won / 1e8), won = Math.floor(eok / 1e4) + '조 ' + n(eok % 1e4) + '억 원';
  const row = manual.match(/<tr><td>법·제도<\/td>.*<\/tr>/)[0];
  assert.ok(row.includes(won) && row.includes(n(M9.perAdult) + '원') && row.includes((CAL.W.M9 * 100).toFixed(1) + '%'), row);
  assert.ok(manual.includes('법·제도 ' + (F * CAL.W.M9 * 1200).toFixed(1)));
  assert.ok(!/8\.84%\)?(예요|, 지수)/.test(manual), 'the old average');
});
test('neither the manual nor a page text tells the engine\'s weight or limit of the legal area', () => {
  const dir = 'site/assets/', pages = ['site/privacy.html', 'site/terms.html', 'site/ko/index.html'].map((f) => [f, text(read(f))]);
  const scripts = ['ror-law.js', 'ror-risk.js', 'ror-week.js', 'ror-ask.js', 'ror-future.js', 'ror-onboard.js'].map((f) => [f, read(dir + f)]);
  const words = scripts.map(([f, s]) => [f, (s.match(/'(?:[^'\\\n]|\\.)*'/g) || []).filter((q) => /[가-힣]/.test(q)).join(' ')]);
  for (const [f, s] of pages.concat(words, [['manual', text(manual)]])) for (const no of SECRET) assert.doesNotMatch(s, no, f);
});
test('no page says that the legal area is lawsuits only', () => {
  for (const f of ['site/privacy.html', 'site/ko/index.html', 'site/business.html']) assert.doesNotMatch(text(read(f)), /법·제도[^.]{0,20}(소송만|소송 건수)/, f);
  assert.doesNotMatch(manual, /<tr><td>법·제도<\/td>(?!.*교통 과태료).*민사/);
});

test('the manual says what the site says: eight area indexes on the server, 15 years or older for offers', () => {
  assert.ok(manual.includes('종합 지수와 건강을 뺀 영역 지수 8개, 오차 범위')); assert.ok(policy.includes('만 15세 이상이라고 확인한 사실'));
  assert.match(manual, /<b>서버로 가는 것:<\/b>[^<]*만 15세 이상 확인/); assert.ok(!manual.includes('만 14세 이상'));
});

/* ---- the record ---- */
test('the record has the sources, what was not confirmed, the limits and what to do before a release', () => {
  const s = read('docs/2026-12-24-법제도-지수.md');
  for (const w of ['## 만든 것', '## 근거', '## 확인하지 못한 것', '## 아는 한계', '## 공개 전에 할 일', '## 시험', '20261224a', 'rorlabs-ko-v81', '제20903호', '제22151호', '제22152호', '제22153호', '장기요양', 'api/model.js']) assert.ok(s.includes(w), w);
  assert.match(s, /시험 [\d,]+개 통과/);
});

/* ---- the sample person on the home page ---- */
/* the particle after a number, by how its last digit is read: 96이, 95가 · 96으로, 95로, 97로 */
const subject = (idx) => idx + ('013678'.includes(idx.slice(-1)) ? '이' : '가'), toward = (idx) => idx + ('036'.includes(idx.slice(-1)) ? '으로' : '로');
const sample = () => {
  const s1 = Function('return ' + onboard.match(/return KO\?(\{sido:[\s\S]*?\}\})/)[1])();
  const rankOf = Function('RANK_Q', onboard.match(/function rankOf\(idx\)\{.*\}/)[0] + 'return rankOf;')(JSON.parse(onboard.match(/RANK_Q=KO\?(\[[^\]]*\])/)[1]));
  const run = (age) => E.stage1({ ...s1, age, asOf: RANK_MONTH });
  return { s1, run, r: run(s1.age), rankOf };
};
test('the sample numbers in the page are what the engine gives for the month of the rank table', () => {
  const { r, rankOf } = sample(), idx = n(r.idx), pct = (Math.round(r.idx / 12 * 10) / 10).toFixed(1) + '%', rank = n(rankOf(r.idx)) + '위';
  const won = '₩' + Number(r.el.toPrecision(3)).toLocaleString('ko-KR'), range = n(r.idxLo) + '~' + n(r.idxHi);
  /* a number has an element of its own, so the text falls apart around it: compared without the gaps */
  const flat = (x) => x.replace(/\s+/g, ''), t = flat(text(home));
  assert.equal(r.grade, 'ok');
  for (const w of [`위험 지수 샘플 ${idx} 연소득의 ${pct} 손실위험 안전 순위 ${rank} / 1만 명`, `지수 ${idx}`, `연소득의 ${pct}를`,
    `1년에 예상되는 손해 ${won} 연소득의 ${pct} 손실위험 · 위험 지수 ${idx} 양호 · 안전 순위 ${rank} / 1만 명 · 오차 범위 ${range}`,
    `지금 · ${idx}`, `지수 ${subject(idx)} 나온 이유`, `${idx} 양호 · 100`, `1년에 예상되는 손해 ${won}`, `안전 순위 ${rank}`]) assert.ok(t.includes(flat(w)), w);
  assert.ok(home.includes(`104에서 ${toward(idx)} 내려감`));
  const names = { M4: '돈', M5: '집' };
  assert.ok(home.includes(`<div>가장 안전<b data-my="best">${names[r.best]}</b></div><div>손보는 중<b data-my="top">${names[r.top[0]]}</b></div><div>안전 순위<b data-my="rank">${rank}</b></div>`));
  for (const old of ['1,833', '3,260,000', '7.5%', '72~113', '지수 90', '1,860', '3,350,000', '7.7%', '74~115', '1,983', '3,500,000', '8.0%', '78~119', '지수 96']) assert.ok(!home.includes(old), old);
});
test('the manual tells the same sample, with its later years', () => {
  const { s1, run, r, rankOf } = sample(), idx = n(r.idx);
  const line = manual.match(/<tr><td>예시 인물 \(답하기 전\)<\/td>.*<\/tr>/)[0];
  for (const w of [`지수 ${idx}`, n(rankOf(r.idx)) + '위', '₩' + Number(r.el.toPrecision(3)).toLocaleString('ko-KR'), n(r.idxLo) + '~' + n(r.idxHi)]) assert.ok(line.includes(w), w);
  const now = FUTURE.smoothed(run, s1.age), later = [5, 10, 15, 20].map((y) => `${y}년 ${n(FUTURE.project(r, now, FUTURE.smoothed(run, s1.age + y), null, y).idx)}`);
  assert.ok(manual.includes(`지금 ${idx}, ${later.join(', ')}`), later.join(', '));
});
