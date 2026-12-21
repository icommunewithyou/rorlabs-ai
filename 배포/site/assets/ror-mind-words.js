/* ROR Labs — 마음·관계 SNS 분석: Korean word lists. Pure functions: text in, numbers out. Nothing here touches the
   page, storage or the network, so the same file runs in the page (window.RORMindWords) and in the Node tests.

   The vocabulary was collected by hand for this site. No sentence or word list from the KOLD or KODOLI datasets (or
   any other corpus) was copied into it.

   Matching works on eojeol (whitespace separated words). Digits, symbols and Latin letters inside an eojeol are
   dropped first, so '시1발' reads as '시발'. Harsh words and negative feelings match as a prefix of the eojeol (so
   conjugations match and '씨앗' never matches a stem); I-words and we-words match the whole eojeol. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RORMindWords = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NOT_HANGUL = /[^\u3131-\u3163\uAC00-\uD7A3]/g;   /* anything but syllables and jamo */
  var TRAIL_JAMO = /[\u3131-\u3163]+$/;                /* ㅋㅋ ㅎㅎ ㅠㅠ at the end of a word */
  var TRAIL_FILLER = /[\s\u3131-\u3163~.!！…]+$/;       /* laughter, tildes, dots after a question mark */
  var QUESTION_MARK = /[?？]$/;

  /* 1st person singular: base + particle, matched whole */
  /* bare 저 and 날 are left out on purpose (저 사람, 좋은 날); 나와/나가/내는/내도/제도/제거 are other words */
  var I_ALONE = ['나', '난', '내', '제', '저와'];
  var I_BASES_A = ['나', '저'];
  var I_PARTICLES_A = ['는', '도', '를', '의', '만', '한테', '에게', '랑', '로', '야', '까지', '부터',
    '보다', '처럼', '조차', '뿐', '밖에', '에게는', '한테는', '에게도', '한테도', '는요', '도요', '만은', '라도'];
  var I_BASES_B = ['내', '제'];
  var I_PARTICLES_B = ['가', '게', '가요'];

  var WE_BASES = ['우리', '저희'];
  var WE_PARTICLES = ['', '는', '가', '를', '의', '도', '끼리', '한테', '에게', '랑', '와', '만', '들', '는요', '도요',
    '한테는', '에게는', '라도', '부터', '까지', '로'];

  /* question endings on the last word when there is no question mark */
  var QUESTION_ENDINGS = ['니', '냐', '까', '나요', '까요', '인가요', '은가요', '는가요'];
  var NOT_QUESTION_ENDINGS = ['니까'];   /* reason: 그러니까, 모르니까 */
  var NOT_QUESTION = ['어머니', '할머니', '아니', '아니니', '시어머니', '외할머니', '새어머니', '며느니', '어느니'];
  var QUESTION_ENDING_MIN = 2;

  /* negative feelings: stems, so that 슬프고 슬퍼서 슬픈 all match */
  var NEG_STEMS = ['슬프', '슬퍼', '슬픈', '슬픔', '외롭', '외로', '우울', '불안', '화나', '화난', '화냈', '화내',
    '짜증', '힘들', '힘드', '지치', '지쳐', '지쳤', '무섭', '무서', '괴롭', '괴로', '싫', '두렵', '두려', '걱정', '답답',
    '서럽', '서러', '막막', '절망', '비참', '죽고싶', '죽겠', '눈물', '후회', '자책', '공허', '허무', '외톨', '미치겠',
    '스트레스', '아프', '아파', '아픈', '좌절', '겁나', '초조', '불행', '상처', '원망', '지겹', '지긋', '역겹', '무기력', '한심',
    '쓸쓸', '속상', '억울', '서운', '부끄', '창피', '힘겹', '숨막', '버겁', '벅차', '포기하고싶', '사라지고싶'];

  var NEG_EXCEPTIONS = ['아파트', '아프리카'];

  /* profanity, insults, threats, with the common obfuscated spellings */
  var HARSH_STEMS = [
    '시발', '씨발', '시팔', '씨팔', '시바', '씨바', '시벌', '씨벌', '쉬발', '쉬팔', '시이발', '씨이발', '시ㅂ', '씨ㅂ',
    'ㅅ발', 'ㅆ발', 'ㅅㅂ', 'ㅆㅂ', 'ㅅㅂㄹ',
    '병신', '븅신', '병딱', 'ㅂㅅ', 'ㅄ', '등신', '머저리', '멍청이', '찌질', '쓰레기야', '쓰레기같', '쓰레기새', '쓰레기놈', '쓰레기년', '한심한놈',
    '좆', '존나', '졸라', 'ㅈㄴ', '조까', '지랄', '지롤', 'ㅈㄹ', '염병', '옘병',
    '개새끼', '개색기', '개새', '쌔끼', '씹새', '씹년', '씹놈', '개년', '개놈', '개같', '개소리', '개지랄', '시끼',
    '미친놈', '미친년', '미친새', '미친개', '미쳤나', '미쳤냐', '미쳤어', 'ㅁㅊ',
    '쌍놈', '쌍년', '썅', '호로새', '호로자', '호로놈', '호로년', '화냥', '걸레', '창녀', '갈보',
    '꺼져', '꺼지라', 'ㄲㅈ', '닥쳐', '닥치', 'ㄷㅊ', '아가리', '주둥', '입닥', '엿먹', '엿이나', '뒈져', '뒈질', '디져', '디질',
    '찐따', '맘충', '한남충', '김치녀', '틀딱', '급식충', '장애인새',
    '죽어라', '죽어버', '죽여버', '죽여라', '죽여야', '죽여놓', '죽일', '죽을래', '죽인다', '죽고싶냐', '패죽', '때려죽', '찢어죽',
    '패버', '팰까', '패줄', '두들겨', '목을따', '불태워', '꺼지세요', '뒤질래', '뒤져라', '뒤지고싶'
  ];
  /* eojeols that begin with a stem but are ordinary words */
  var HARSH_EXCEPTIONS = ['시발점', '시발역', '시발지', '시발택시', '시바견', '시바이누', '졸라매', '걸레질', '걸레통', '걸레로', '걸레를', '걸레빨'];

  var TRASH_PERSON_NEXT = ['같', '새끼', '놈', '년'];

  function buildSet(bases, particles) {
    var out = {};
    for (var i = 0; i < bases.length; i++) {
      for (var j = 0; j < particles.length; j++) out[bases[i] + particles[j]] = true;
    }
    return out;
  }
  var I_SET = buildSet(I_BASES_A, I_PARTICLES_A);
  var I_SET_B = buildSet(I_BASES_B, I_PARTICLES_B);
  for (var k in I_SET_B) I_SET[k] = true;
  for (var a = 0; a < I_ALONE.length; a++) I_SET[I_ALONE[a]] = true;
  var WE_SET = buildSet(WE_BASES, WE_PARTICLES);

  function eojeols(text) {
    if (typeof text !== 'string' || !text) return [];
    return text.split(/\s+/).filter(function (s) { return s.length > 0; });
  }

  /* Hangul only: '시1발' -> '시발', '나는ㅋㅋ' stays with its laughter (see plain) */
  function squeeze(eojeol) { return eojeol.replace(NOT_HANGUL, ''); }
  function plain(eojeol) { return squeeze(eojeol).replace(TRAIL_JAMO, ''); }

  function startsWithAny(word, stems) {
    for (var i = 0; i < stems.length; i++) {
      if (word.indexOf(stems[i]) === 0) return stems[i];
    }
    return null;
  }

  function isHarshWord(raw) {
    var word = squeeze(raw);
    if (!word || startsWithAny(word, HARSH_STEMS) === null) return false;
    return startsWithAny(word, HARSH_EXCEPTIONS) === null;
  }

  function countI(text) {
    var list = eojeols(text), n = 0;
    for (var i = 0; i < list.length; i++) if (I_SET[plain(list[i])] === true) n++;
    return n;
  }

  function countWe(text) {
    var list = eojeols(text), n = 0;
    for (var i = 0; i < list.length; i++) if (WE_SET[plain(list[i])] === true) n++;
    return n;
  }

  function endsWithAny(word, endings) {
    for (var i = 0; i < endings.length; i++) {
      var e = endings[i];
      if (word.length >= e.length && word.lastIndexOf(e) === word.length - e.length) return true;
    }
    return false;
  }

  function isQuestion(text) {
    if (typeof text !== 'string') return false;
    if (QUESTION_MARK.test(text.replace(TRAIL_FILLER, ''))) return true;
    var list = eojeols(text);
    if (!list.length) return false;
    var last = plain(list[list.length - 1]);
    if (last.length < QUESTION_ENDING_MIN || NOT_QUESTION.indexOf(last) !== -1 || endsWithAny(last, NOT_QUESTION_ENDINGS)) return false;
    return endsWithAny(last, QUESTION_ENDINGS);
  }

  function isHarsh(text) {
    var list = eojeols(text);
    for (var i = 0; i < list.length; i++) {
      if (isHarshWord(list[i])) return true;
      if (squeeze(list[i]) === '쓰레기' && i + 1 < list.length &&
          startsWithAny(squeeze(list[i + 1]), TRASH_PERSON_NEXT) !== null) return true;   /* 쓰레기 같은 놈 */
    }
    return false;
  }

  function countNeg(text) {
    var list = eojeols(text), n = 0;
    for (var i = 0; i < list.length; i++) {
      var w = plain(list[i]);
      if (w && startsWithAny(w, NEG_STEMS) !== null && startsWithAny(w, NEG_EXCEPTIONS) === null) n++;
    }
    return n;
  }

  function words(text) { return eojeols(text).length; }

  return { countI: countI, countWe: countWe, isQuestion: isQuestion, isHarsh: isHarsh, countNeg: countNeg, words: words };
});
