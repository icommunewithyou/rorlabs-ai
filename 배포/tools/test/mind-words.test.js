/* 마음·관계 SNS 분석: the Korean word lists. Pure functions, text in, numbers out. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const W = require('../../site/assets/ror-mind-words.js');

test('countI counts first person singular words', () => {
  assert.strictEqual(W.countI('나는 내가 싫어'), 2);
  assert.strictEqual(W.countI('제가 저를 도와요 저희는 같이'), 2);
  assert.strictEqual(W.countI('난 내 것 ㅋㅋ'), 2);
  assert.strictEqual(W.countI('나는ㅋㅋ'), 1);
  assert.strictEqual(W.countI('저기 제발 나무 내일'), 0);
});

test('countWe counts we-words with particles', () => {
  assert.strictEqual(W.countWe('우리 저희 같이'), 2);
  assert.strictEqual(W.countWe('우리는 저희가 우리끼리'), 3);
  assert.strictEqual(W.countWe('우리나라 저희집'), 0);
});

test('isQuestion by mark or by question ending', () => {
  assert.strictEqual(W.isQuestion('밥 먹었니'), true);
  assert.strictEqual(W.isQuestion('밥 먹었어'), false);
  assert.strictEqual(W.isQuestion('밥 먹었어?'), true);
  assert.strictEqual(W.isQuestion('뭐 하고 있나요'), true);
  assert.strictEqual(W.isQuestion('괜찮을까'), true);
  assert.strictEqual(W.isQuestion('어머니'), false);
  assert.strictEqual(W.isQuestion('잘 지내?ㅋㅋ'), true);
  assert.strictEqual(W.isQuestion(''), false);
});

test('isHarsh matches stems at word start, never inside other words', () => {
  assert.strictEqual(W.isHarsh('ㅅㅂ 꺼져'), true);
  assert.strictEqual(W.isHarsh('씨앗을 심었어'), false);
  assert.strictEqual(W.isHarsh('시1발'), true);
  assert.strictEqual(W.isHarsh('병.신 같아'), true);
  assert.strictEqual(W.isHarsh('시발점에서 만나'), false);
  assert.strictEqual(W.isHarsh('오늘 날씨 좋다'), false);
  assert.strictEqual(W.isHarsh('죽여버릴 거야'), true);
  assert.strictEqual(W.isHarsh(''), false);
});

test('countNeg counts negative feeling words by stem', () => {
  assert.strictEqual(W.countNeg('너무 슬프고 외로워'), 2);
  assert.strictEqual(W.countNeg('짜증나고 힘들어서 지쳤어'), 3);
  assert.strictEqual(W.countNeg('오늘 기분 좋아'), 0);
  assert.strictEqual(W.countNeg('아프리카'), 0);
});

test('words counts whitespace separated words', () => {
  assert.strictEqual(W.words('나는 오늘  밥을\n먹었어'), 4);
  assert.strictEqual(W.words('   '), 0);
  assert.strictEqual(W.words(''), 0);
  assert.strictEqual(W.words(null), 0);
});

test('regression: countI skips demonstratives and verbs that look like I-words', () => {
  ['저 사람', '밖으로 나와', '나와 봐', '나가 놀자', '나가', '내는 돈', '내도 돼', '좋은 날', '제도 개선', '제거해'].forEach(function (t) {
    assert.strictEqual(W.countI(t), 0, t);
  });
  assert.strictEqual(W.countI('나는 내가 제가 저는 나를 난'), 6);
  assert.strictEqual(W.countI('나 배고파'), 1);
  assert.strictEqual(W.countI('저와 저의'), 2);
});

test('regression: countNeg handles 아프 and keeps 아파트 out', () => {
  assert.strictEqual(W.countNeg('아파트값 올랐다'), 0);
  assert.strictEqual(W.countNeg('아프리카 여행'), 0);
  assert.strictEqual(W.countNeg('아프다'), 1);
  assert.strictEqual(W.countNeg('아프지 마'), 1);
  assert.strictEqual(W.countNeg('머리가 아파서 힘들어'), 2);
});

test('regression: isHarsh ignores plain nouns and praise slang', () => {
  ['쓰레기 버려', '쓰레기통 비워', '쓰레기봉투 샀어', '걸레질 했어', '호로록 마셨어', '죽여줘 이 노래', '죽여주는 맛'].forEach(function (t) {
    assert.strictEqual(W.isHarsh(t), false, t);
  });
  ['쓰레기야', '너 쓰레기 같은 놈', '쓰레기 새끼', '죽여버릴 거야', '존나 싫어', '졸라 싫어'].forEach(function (t) {
    assert.strictEqual(W.isHarsh(t), true, t);
  });
});

test('regression: isQuestion does not take reasons or plain -요 as questions', () => {
  ['그러니까', '모르니까', '예쁘니까', '가니까', '이니까', '그니까', '나가요', '어디가요', '아니 진짜'].forEach(function (t) {
    assert.strictEqual(W.isQuestion(t), false, t);
  });
  ['밥 먹었니', '뭐 하냐', '갈까', '먹을까', '뭐 하나요', '괜찮은가요', '갈까요', '그러니까?', '가지?', '나가요?'].forEach(function (t) {
    assert.strictEqual(W.isQuestion(t), true, t);
  });
});
