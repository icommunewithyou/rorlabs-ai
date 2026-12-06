/* Run: node --test tools/test — reading a Korean record into Stage 2 values (site/assets/ror-read.js).
   Every sample text below is made up here; no real record is used. Money on the Stage 2 form is in 만 원, records are in 원. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../site/assets/ror-read.js');

const T = new Date('2026-12-06T00:00:00Z');
const opts = (o) => Object.assign({ today: T, how: 'file' }, o);
const one = (text, src, o) => R.read(text, null, src, opts(o));
const got = (r, f) => r.found.find(x => x.field === f) || {};
const val = (r, f) => got(r, f).value;

test('what the reader offers: the six Stage 2 answers a record can fill, and sources that fill only those', () => {
  assert.deepEqual(Object.keys(R.fields).sort(), ['annualIncome', 'credit', 'deposits', 'derivCoin', 'invest', 'tenure']);
  assert.ok(R.sources.length >= 20);
  const ids = R.sources.map(s => s.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const s of R.sources) {
    assert.ok(['public', 'finance', 'private'].includes(s.g), s.id);
    for (const f of s.fills) assert.ok(R.fields[f], s.id + ' fills ' + f);
    assert.ok(s.url === null || /^https:\/\/[a-z0-9.\-]+\.(?:go\.kr|or\.kr|co\.kr|gov\.kr)\/$/.test(s.url), s.id + ' link is an https front page');
  }
  for (const id of ['hometax_income', 'nhis_qual', 'kcb_nice', 'bank', 'broker', 'crypto']) assert.ok(ids.includes(id), 'ids already saved in records are kept: ' + id);
});

/* ---------------------------------------------------------------- credit score */
test('credit score: a KCB score is read with the words it was read from', () => {
  const r = one('올크레딧 신용점수\n내 KCB 신용점수는 835점 입니다. 상위 21%', 'kcb_nice');
  assert.equal(val(r, 'credit'), 835);
  assert.equal(got(r, 'credit').check, null);
  assert.match(got(r, 'credit').from, /835/);
});
test('credit score: the top of the scale, a range, a phone number, an amount and a percentage are not the score', () => {
  assert.equal(val(one('신용점수 1000점 만점 중 742점', 'kcb_nice'), 'credit'), 742);
  assert.equal(val(one('신용점수 (1~1000) : 688', 'kcb_nice'), 'credit'), 688);
  assert.equal(val(one('신용점수 문의 1588-1234 / 02-708-1000', 'kcb_nice'), 'credit'), undefined);
  assert.equal(val(one('신용점수 조회 수수료 900원', 'kcb_nice'), 'credit'), undefined);
  assert.equal(val(one('신용점수 상위 100% 중', 'kcb_nice'), 'credit'), undefined);
  assert.equal(val(one('신용점수 820 / 1000', 'kcb_nice'), 'credit'), 820);
});
test('credit score: a score named only as NICE is a guess, because the form asks for the KCB score', () => {
  const r = one('NICE 신용점수 901점', 'kcb_nice');
  assert.deepEqual([val(r, 'credit'), got(r, 'credit').check], [901, 'guess']);
  assert.equal(got(one('KCB 신용점수 901점 · NICE 신용점수 930점', 'kcb_nice'), 'credit').value, 901);
});
test('credit score: nothing is read without the words for it', () => {
  assert.equal(val(one('총 납부 횟수 120 회, 고객번호 835', null), 'credit'), undefined);
});

/* ---------------------------------------------------------------- income */
test('income: 총급여 in won becomes 만 원', () => {
  const r = one('근로소득 원천징수영수증\n총급여 52,340,000', 'hometax_income');
  assert.equal(val(r, 'annualIncome'), 5234);
  assert.equal(got(r, 'annualIncome').check, null);
});
test('income: words between the label and the amount make it a guess; a form item number is not the amount', () => {
  const r = one('㉑ 총급여(⑯, 다만 외국인단일세율 적용시에는 연간 근로소득) 48,000,000 ㉒ 근로소득공제 12,150,000', 'hometax_income');
  assert.deepEqual([val(r, 'annualIncome'), got(r, 'annualIncome').check], [4800, 'guess']);
  const n = one('총급여 21 48,000,000', 'hometax_income');
  assert.deepEqual([val(n, 'annualIncome'), got(n, 'annualIncome').check], [4800, 'guess']);
  assert.equal(val(one('총급여 21\n결정세액 3,100,000', 'hometax_income'), 'annualIncome'), undefined, 'an amount on another line under another label is not the income');
});
test('income: 소득금액 is used when 총급여 is absent, as a guess', () => {
  const r = one('소득금액증명\n귀속연도 2025 소득금액 36,500,000원 총결정세액 1,200,000원', 'hometax_income');
  assert.deepEqual([val(r, 'annualIncome'), got(r, 'annualIncome').check], [3650, 'guess']);
});
test('income: 만 and 억 written out are understood', () => {
  assert.equal(val(one('연소득 5,200만원', null), 'annualIncome'), 5200);
  assert.equal(val(one('총급여 1억 2,000만원', 'hometax_income'), 'annualIncome'), 12000);
  assert.equal(val(one('총급여: 1억원', 'hometax_income'), 'annualIncome'), 10000);
});
test('income: a negative amount or no amount reads nothing', () => {
  assert.equal(val(one('총급여 -3,000,000', 'hometax_income'), 'annualIncome'), undefined);
  assert.equal(val(one('총급여: 별지 참조', 'hometax_income'), 'annualIncome'), undefined);
});

/* ---------------------------------------------------------------- deposits, investments, crypto */
test('deposits: a balance in won becomes 만 원; a date between is not the amount', () => {
  assert.equal(val(one('예금 잔액 31,250,000원', 'bank'), 'deposits'), 3125);
  assert.equal(val(one('현재잔액 2026.11.30 4,500,000원', 'bank'), 'deposits'), 450);
  assert.equal(val(one('잔액: 2026년 11월 30일 기준 12,000,000 원', 'bank'), 'deposits'), 1200);
});
test('deposits: a loan balance, a card limit or an overdue amount is not a deposit', () => {
  assert.equal(val(one('대출 잔액 120,000,000원', 'bank'), 'deposits'), undefined);
  assert.equal(val(one('대출잔액 120,000,000원\n예금잔액 8,000,000원', 'bank'), 'deposits'), 800);
  assert.equal(val(one('카드 한도 잔액 3,000,000원', 'bank'), 'deposits'), undefined);
});
test('investments and crypto: the total valuation goes to the field the source names', () => {
  assert.equal(val(one('총 평가금액 15,400,000원', 'broker'), 'invest'), 1540);
  assert.equal(val(one('총 평가금액 15,400,000원', 'broker'), 'deposits'), undefined);
  assert.equal(val(one('총 보유자산 2,345,000 KRW', 'crypto'), 'derivCoin'), 235);
  assert.equal(val(one('총 보유자산 2,345,000 KRW', 'crypto'), 'invest'), undefined);
});
test('a source fills only its own fields', () => {
  const r = one('신용점수 800점\n예금 잔액 5,000,000원', 'kcb_nice');
  assert.deepEqual(r.found.map(f => f.field), ['credit']);
});

/* ---------------------------------------------------------------- years in the job */
test('tenure: the open line of a qualification record gives whole years, always as a guess', () => {
  const text = '건강보험 자격득실 확인서\n직장가입자 (주)가나다 2018.03.02 2021.05.31\n직장가입자 라마바 주식회사 2021.06.01';
  const r = one(text, 'nhis_qual');
  assert.deepEqual([val(r, 'tenure'), got(r, 'tenure').check], [5, 'guess']);
  assert.match(got(r, 'tenure').from, /2021\.06\.01/);
});
test('tenure: a period that has ended, or a date in the future, reads nothing', () => {
  assert.equal(val(one('직장가입자 (주)가나다 2018.03.02 2021.05.31', 'nhis_qual'), 'tenure'), undefined);
  assert.equal(val(one('직장가입자 (주)가나다 2027.01.02', 'nhis_qual'), 'tenure'), undefined);
  assert.equal(val(one('취득일 2023-12-07 상실일 -', 'employment24'), 'tenure'), 2);
  assert.equal(val(one('취득일 2023-12-06 상실일 -', 'employment24'), 'tenure'), 3);
});

/* ---------------------------------------------------------------- spreadsheets (CSV) */
test('bank CSV: the balance on the latest date, whichever way the list runs', () => {
  const down = [['거래일시', '적요', '출금', '입금', '잔액'], ['2026.11.30 10:02', '급여', '', '3,000,000', '25,001,000'], ['2026.11.15 09:00', '이체', '500,000', '', '22,001,000']];
  const up = [down[0], down[2], down[1]];
  assert.equal(R.read('', down, 'bank', opts()).found[0].value, 2500);
  assert.equal(R.read('', up, 'bank', opts()).found[0].value, 2500);
  assert.match(R.read('', down, 'bank', opts()).found[0].from, /잔액.*2026\.11\.30/);
});
test('account list CSV: balances of all accounts add up, as a guess; loans are left out', () => {
  const rows = [['금융회사', '계좌번호', '상품명', '잔액'], ['가은행', '111', '입출금', '3,000,000원'], ['나은행', '222', '적금', '12,000,000원'], ['합계', '', '', '15,000,000원']];
  const r = R.read('', rows, 'accountinfo', opts());
  assert.deepEqual([val(r, 'deposits'), got(r, 'deposits').check], [1500, 'guess']);
  const loan = [['금융회사', '계좌번호', '대출잔액'], ['가은행', '111', '90,000,000']];
  assert.equal(val(R.read('', loan, 'bank', opts()), 'deposits'), undefined);
});
test('brokerage CSV: positions add up and a total row is not added again', () => {
  const rows = [['종목명', '수량', '평가금액'], ['가전자', '10', '7,000,000'], ['나화학', '5', '3,000,000'], ['합계', '', '10,000,000']];
  assert.equal(val(R.read('', rows, 'broker', opts()), 'invest'), 1000);
  assert.equal(val(R.read('', rows, 'crypto', opts()), 'derivCoin'), 1000);
});

/* ---------------------------------------------------------------- how it was read, and what is never decided */
test('a value read from a picture is flagged for checking', () => {
  assert.equal(got(one('KCB 신용점수 835점', 'kcb_nice', { how: 'image' }), 'credit').check, 'image');
});
test('health answers are never chosen and no words are offered for them', () => {
  const r = one('고혈압 당뇨병 진료내역 2026.01.02', 'nhis_visits');
  assert.deepEqual(r.found, []);
  assert.deepEqual(r.hints, []);
});
test('absurd figures are not read', () => {
  assert.equal(val(one('예금 잔액 9,999,999,999,999,999원', 'bank'), 'deposits'), undefined);
});

/* ---------------------------------------------------------------- which source a record looks like */
test('guessing the source from the name and the first words', () => {
  assert.equal(R.guess('근로소득원천징수영수증.pdf', ''), 'hometax_income');
  assert.equal(R.guess('a.pdf', '건강보험 자격득실 확인서'), 'nhis_qual');
  assert.equal(R.guess('a.png', '올크레딧 신용점수'), 'kcb_nice');
  assert.equal(R.guess('거래내역.csv', '거래일시 적요 잔액'), 'bank');
  assert.equal(R.guess('a.csv', '종목명 평가금액'), 'broker');
  assert.equal(R.guess('a.txt', '아무 관련 없는 글'), null);
});

/* ---------------------------------------------------------------- cases a review found: a wrong number must not look certain */
test('a label that repeats with different amounts is a guess; an account list adds them up', () => {
  const lines = '계좌 잔액 1,000,000원\n계좌 잔액 2,000,000원\n계좌 잔액 3,000,000원';
  const a = one(lines, 'accountinfo');
  assert.deepEqual([val(a, 'deposits'), got(a, 'deposits').check], [600, 'guess']);
  const b = one('잔액 100원\n잔액 5,000,000원', 'bank');
  assert.equal(got(b, 'deposits').check, 'guess');
  assert.equal(got(one('예금 잔액 5,000,000원\n예금 잔액 5,000,000원', 'bank'), 'deposits').check, null, 'the same amount twice is still one amount');
  assert.equal(val(one('잔액 100원\n총 잔액 5,000,100원', 'bank'), 'deposits'), 500, 'a total is preferred');
  assert.equal(got(one('총급여 30,000,000 총급여 12,000,000 총급여 42,000,000', 'hometax_income'), 'annualIncome').check, 'guess');
});
test('천 is understood, and a leftover unit reads nothing', () => {
  assert.equal(val(one('총급여액 1억 2천', 'hometax_income'), 'annualIncome'), 12000);
  assert.equal(val(one('연소득 1억 5천만원', null), 'annualIncome'), 15000);
  assert.equal(val(one('연봉 4천만원', null), 'annualIncome'), 4000);
  assert.equal(val(one('연봉 4천 5백만원', null), 'annualIncome'), undefined);
});
test('income: on a 소득금액증명 the earned or total income is offered, not interest or dividends', () => {
  const r = one('이자소득금액 12,000원 배당소득금액 0원 근로소득금액 45,000,000원', 'hometax_income');
  assert.deepEqual([val(r, 'annualIncome'), got(r, 'annualIncome').check], [4500, 'guess']);
  assert.equal(val(one('이자소득금액 12,000,000원', 'hometax_income'), 'annualIncome'), undefined);
  assert.equal(val(one('연소득 3,000', null), 'annualIncome'), undefined, 'a figure too small to be a yearly income in won is not read');
});
test('a source that fills nothing reads nothing; a payment or premium balance is not a deposit', () => {
  assert.deepEqual(one('신용점수 800점\n보험료 납부 잔액 1,234,000원\n총급여 50,000,000', 'card').found, []);
  assert.deepEqual(R.read('', [['이용일', '가맹점', '결제 후 잔액'], ['2026.11.01', '가', '1,200,000']], 'card', opts()).found, []);
  assert.equal(val(one('보험료 납부 잔액 1,234,000원', null), 'deposits'), undefined);
  assert.equal(val(R.read('', [['이용일', '결제 후 잔액'], ['2026.11.01', '1,200,000']], null, opts()), 'deposits'), undefined);
});
test('bank CSV: rows of one day are told apart by the time; without a time the pick is a guess', () => {
  const head = ['거래일시', '잔액'];
  assert.equal(val(R.read('', [head, ['2026.12.01 09:00', '1,000,000'], ['2026.12.01 18:00', '500,000']], 'bank', opts()), 'deposits'), 50);
  assert.equal(val(R.read('', [head, ['2026.12.01 18:00:05', '500,000'], ['2026.12.01 09:00:00', '1,000,000']], 'bank', opts()), 'deposits'), 50);
  assert.equal(got(R.read('', [['거래일', '잔액'], ['2026.12.01', '1,000,000'], ['2026.12.01', '500,000']], 'bank', opts()), 'deposits').check, 'guess');
});
test('brokerage CSV: a foreign-currency column is not the valuation', () => {
  const rows = [['종목명', '평가금액(원)', '평가금액(USD)'], ['가', '1,000,000', '800']];
  assert.equal(val(R.read('', rows, 'broker', opts()), 'invest'), 100);
});
test('tenure: an end date on the next line, a regional membership and an impossible date read nothing', () => {
  assert.equal(val(one('취득일 2020.03.01\n상실일 2022.05.01', 'employment24'), 'tenure'), undefined);
  assert.equal(val(one('지역가입자 취득일 2010.01.01', 'nhis_qual'), 'tenure'), undefined);
  assert.equal(val(one('취득일 2020-02-30', 'employment24'), 'tenure'), undefined);
  assert.equal(val(one('취득일 2020.03.01\n상실일 -', 'employment24'), 'tenure'), 6);
});
test('money in another currency is not read as won', () => {
  assert.equal(val(one('잔액 1,000,000 USD', 'bank'), 'deposits'), undefined);
  assert.equal(val(one('평가금액 $1,000,000', 'broker'), 'invest'), undefined);
  assert.equal(val(one('총 보유자산 2,345,000 KRW', 'crypto'), 'derivCoin'), 235);
});
test('credit score: with both bureaus in one line the KCB figure is taken', () => {
  const r = one('신용점수 NICE 912 KCB 835', 'kcb_nice');
  assert.equal(val(r, 'credit'), 835);
  assert.equal(val(one('NICE 912점\nKCB 835점', 'kcb_nice'), 'credit'), 835);
});

/* ---------------------------------------------------------------- an app screen that shows both bureaus' scores (made-up layouts) */
test('credit score: with KCB and NICE side by side the KCB one is taken, and plainly so when each figure follows its own name', () => {
  const sure = (text) => { const r = one(text, 'kcb_nice'); assert.deepEqual([val(r, 'credit'), got(r, 'credit').check], [835, null], text); };
  sure('KCB 835점 NICE 912점');
  sure('NICE 912점 KCB 835점');
  sure('내 신용점수\nKCB\n835점\nNICE\n912점');
  sure('신용점수 조회\n올크레딧(KCB) 835점 상위 20%\n나이스(NICE) 912점 상위 15%');
});
test('credit score: when the names stand apart from the figures the KCB one is offered as a guess', () => {
  const guess = (text) => { const r = one(text, 'kcb_nice'); assert.deepEqual([val(r, 'credit'), got(r, 'credit').check], [835, 'guess'], text); };
  guess('신용점수 KCB NICE\n835점 912점');
  guess('신용점수 NICE KCB\n912점 835점');
  guess('신용점수 912점 NICE 835점 KCB');
});
test('credit score: the catalogue says a bank app that shows both scores can be used', () => {
  const s = R.sources.find(x => x.id === 'kcb_nice');
  assert.match(s.how, /토스/); assert.match(s.how, /케이뱅크/); assert.match(s.how, /KCB/);
  assert.equal(R.guess('토스 캡처.png', ''), null, 'a name alone does not say what the picture is');
  assert.equal(R.guess('a.png', '토스 신용점수 KCB 835점'), 'kcb_nice');
});
