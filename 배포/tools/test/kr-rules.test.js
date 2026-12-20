'use strict';
/* What Korean law asks of advertising messages (정보통신망법 제50조, 시행령 제61조·제62조의3) and of collecting personal data. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const KR = require('../../api/kr-rules.js');

const MAIL = { configured: false, send: async () => ({ sent: false, configured: false }) };
const TOKEN = 'tok_kQ7xK2mP9vR4sT8wY3zN6bH1jL5c';
const DAY = 86400000;
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));
const kst = (text) => Date.parse(text + '+09:00');

test('no advertising alert goes out from 9 in the evening to 8 in the morning, Korean time', () => {
  assert.strictEqual(KR.isNight(kst('2026-12-04T20:59:59')), false);
  assert.strictEqual(KR.isNight(kst('2026-12-04T21:00:00')), true);
  assert.strictEqual(KR.isNight(kst('2026-12-05T03:00:00')), true);
  assert.strictEqual(KR.isNight(kst('2026-12-05T07:59:59')), true);
  assert.strictEqual(KR.isNight(kst('2026-12-05T08:00:00')), false);
  assert.strictEqual(KR.isNight(kst('2026-12-05T12:00:00')), false);
});

test('an offer alert is marked as advertising, names who sends it and says how to stop it', () => {
  const alert = KR.offerAlert({ company: '하버손해보험', title: '집 안전 점검을 무료로 해 드려요' });
  assert.ok(alert.t.startsWith('(광고)'), alert.t);
  assert.ok(alert.t.includes('하버손해보험'));
  assert.ok(alert.b.includes('집 안전 점검을 무료로 해 드려요'));
  assert.ok(alert.b.includes('ROR Labs'), 'the sender');
  assert.ok(alert.b.includes('수신거부'), 'how to refuse');
  assert.strictEqual(alert.u, '/#offers');
});

test('agreeing to offers needs a confirmation of being 14 or older, at sign-up and afterwards', () => {
  const account = require('../../api/account.js').init(tmp('kr-age-'), MAIL);
  assert.deepStrictEqual(account.register({ id: 'no_age', token: TOKEN, terms: true, marketing: true }), { error: 'age' });
  assert.strictEqual(account.check('no_age').available, true, 'nothing was created');
  assert.deepStrictEqual(account.register({ id: 'plain', token: TOKEN, terms: true }), { ok: true });
  assert.deepStrictEqual(account.marketing({ id: 'plain', token: TOKEN, on: true }), { error: 'age' });
  assert.strictEqual(account.status({ id: 'plain', token: TOKEN }).marketing, false);
  assert.strictEqual(account.marketing({ id: 'plain', token: TOKEN, on: true, age14: true }).marketing, true);
  assert.strictEqual(account.marketing({ id: 'plain', token: TOKEN, on: false }).marketing, false, 'withdrawing asks for nothing');
});

test('each change of the choice answers with the result and its date, so the person can be told', () => {
  let clock = kst('2026-12-04T10:00:00');
  const account = require('../../api/account.js').init(tmp('kr-date-'), MAIL, { now: () => clock });
  account.register({ id: 'dated', token: TOKEN, terms: true });
  const on = account.marketing({ id: 'dated', token: TOKEN, on: true, age14: true });
  assert.deepStrictEqual(on, { ok: true, marketing: true, at: clock, until: clock + KR.CONSENT_MS });
  clock += DAY;
  assert.deepStrictEqual(account.marketing({ id: 'dated', token: TOKEN, on: false }), { ok: true, marketing: false, at: clock, until: null });
});

test('consent lasts two years: it is asked again in its last month and is off once the two years have passed', () => {
  let clock = kst('2026-12-04T10:00:00');
  const start = clock;
  const account = require('../../api/account.js').init(tmp('kr-two-'), MAIL, { now: () => clock });
  const PUSH = 'a'.repeat(32);
  account.register({ id: 'two_years', token: TOKEN, terms: true, marketing: true, age14: true, pushId: PUSH });
  let s = account.status({ id: 'two_years', token: TOKEN });
  assert.strictEqual(s.marketing, true);
  assert.strictEqual(s.confirmDue, false);
  assert.strictEqual(s.marketingUntil, start + KR.CONSENT_MS);

  clock = start + KR.CONSENT_MS - 10 * DAY;
  s = account.status({ id: 'two_years', token: TOKEN });
  assert.strictEqual(s.marketing, true);
  assert.strictEqual(s.confirmDue, true, 'asked again before the two years are up');
  assert.deepStrictEqual(account.marketingPush(), [PUSH]);

  clock = start + KR.CONSENT_MS + 1;
  s = account.status({ id: 'two_years', token: TOKEN });
  assert.strictEqual(s.marketing, false, 'no answer: off');
  assert.deepStrictEqual(account.marketingPush(), [], 'and no alert can reach them');
  assert.strictEqual(account.stats().marketing, 0);

  const again = account.marketing({ id: 'two_years', token: TOKEN, on: true, age14: true });
  assert.strictEqual(again.until, clock + KR.CONSENT_MS, 'saying yes again starts two new years');
  assert.strictEqual(account.status({ id: 'two_years', token: TOKEN }).confirmDue, false);
});

test('a tip with a Korean phone number or a messenger id is not kept', () => {
  const suggest = require('../../api/suggest.js').init(tmp('kr-tip-'));
  const bad = ['연락은 010-1234-5678 로 주시면 알려 드릴게요', '궁금하면 02-345-6789 로 전화 주세요 감사합니다', '카카오톡 아이디 알려 드릴 테니 연락 주세요', '카톡으로 연락 주시면 자세히 알려 드려요'];
  bad.forEach((text, i) => assert.strictEqual(suggest.submit({ kind: 'other', text }, 'kr' + i).error, 'contact', text));
  assert.strictEqual(suggest.submit({ kind: 'other', text: '보험을 2개에서 1개로 줄였더니 부담이 줄었어요' }, 'kr-ok').ok, true);
});

test('a business enquiry is kept only when the sender agreed to the collection of their contact details', () => {
  const inquiry = require('../../api/inquiry.js').init(tmp('kr-ask-'));
  const ask = { company: '하버손해보험', name: '김담당', email: 'dana@example.com', message: '회원분들께 집 안전 점검을 제안하고 싶습니다.' };
  assert.deepStrictEqual(inquiry.submit(ask, '198.51.100.1'), { error: 'consent', code: 400 });
  assert.deepStrictEqual(inquiry.submit(Object.assign({ agree: true }, ask), '198.51.100.1'), { ok: true });
  assert.strictEqual(typeof inquiry.admin()[0].agreedAt, 'number', 'the time of the consent is kept with it');
});

test('linking a browser for alerts never renews a consent and never brings back one that ended', () => {
  let clock = kst('2026-12-04T10:00:00');
  const start = clock, PUSH = 'b'.repeat(32), OTHER = 'c'.repeat(32);
  const account = require('../../api/account.js').init(tmp('kr-link-'), MAIL, { now: () => clock });
  account.register({ id: 'linker', token: TOKEN, terms: true, marketing: true, age14: true });
  clock = start + 700 * DAY;
  assert.deepStrictEqual(account.marketingLink({ id: 'linker', token: TOKEN, pushId: PUSH }), { ok: true, marketing: true });
  assert.deepStrictEqual(account.marketingPush(), [PUSH]);
  assert.strictEqual(account.status({ id: 'linker', token: TOKEN }).marketingUntil, start + KR.CONSENT_MS, 'the two years still count from the day of the yes');
  clock = start + KR.CONSENT_MS + DAY;
  assert.deepStrictEqual(account.marketingLink({ id: 'linker', token: TOKEN, pushId: OTHER }), { ok: true, marketing: false });
  assert.strictEqual(account.status({ id: 'linker', token: TOKEN }).marketing, false, 'an ended consent stays ended');
  assert.deepStrictEqual(account.marketingPush(), []);
  assert.deepStrictEqual(account.marketingLink({ id: 'linker', token: 'tok_zQ7xK2mP9vR4sT8wY3zN6bH1jL5c', pushId: OTHER }), { error: 'auth' });
});

test('a withdrawal is on disk as soon as it is accepted', () => {
  const dir = tmp('kr-disk-');
  const account = require('../../api/account.js').init(dir, MAIL);
  account.register({ id: 'stopper', token: TOKEN, terms: true, marketing: true, age14: true });
  account.marketing({ id: 'stopper', token: TOKEN, on: false });
  const onDisk = Object.values(JSON.parse(fs.readFileSync(path.join(dir, 'accounts.json'), 'utf8')));
  assert.strictEqual(onDisk[0].mk.on, false);
});

test('an alert that is not delivered at once is dropped before the night begins', () => {
  assert.strictEqual(KR.secondsUntilNight(kst('2026-12-04T20:00:00')), 3600);
  assert.strictEqual(KR.secondsUntilNight(kst('2026-12-04T08:00:00')), 13 * 3600);
  assert.strictEqual(KR.secondsUntilNight(kst('2026-12-04T20:59:30')), 30);
  assert.strictEqual(KR.secondsUntilNight(kst('2026-12-04T22:00:00')), 0, 'at night there is no time to send in');
});
