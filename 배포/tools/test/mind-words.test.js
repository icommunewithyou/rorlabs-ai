/* 마음·관계 SNS 분석: the Korean word lists. Pure functions, text in, numbers out. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const W = require('../../site/assets/ror-mind-words.js');

test('countI counts first person singular words', () => {
  assert.strictEqual(W.countI('나는 내가 싫어'), 2);
  assert.strictEqual(W.countI('제가 저를 도와요 저희는 같이'), 2);
  assert.strictEqual(W.countI('난 날 내 것 ㅋㅋ'), 3);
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
