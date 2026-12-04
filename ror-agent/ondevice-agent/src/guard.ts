// 답변 검사 — 폰 안 AI가 만든 문장을 사용자에게 보여주기 전에 확인한다.
// ------------------------------------------------------------
// ① 숫자 검사: 답변에 나온 숫자는 사실 카드에 있어야 한다 (작은 모델의 숫자 지어내기 차단)
// ② 권유 검사: 특정 상품 가입·구매 권유 표현 차단 (보험업법·금소법상 모집·권유 해석 위험)
// ③ 정직성 검사: 개발계획서 C-14 금지 표현 차단
// ④ 형식 검사: 비었거나 너무 긴 답변 차단

const PRODUCT_PUSH = [
  /가입\s*(하세요|하시길|을\s*권|을\s*추천|하는\s*것이\s*좋)/,
  /(보험|상품|펀드|카드|대출)[을를]?\s*(추천|권해|권합)/,
  /(사세요|매수하세요|매도하세요|갈아타세요)/,
];

const HONESTY_BANNED = [/특정할\s*수\s*없/, /완전\s*익명/, /개인정보가\s*아닙니다/];

export type GuardResult = { ok: true } | { ok: false; reason: string };

function numbersIn(text: string): string[] {
  return (text.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? []).map((x) => String(Number(x)));
}

export function checkAnswer(answer: string, factCard: string): GuardResult {
  const a = answer.trim();
  if (a.length === 0) return { ok: false, reason: 'empty' };
  if (a.length > 600) return { ok: false, reason: 'too_long' };

  if (PRODUCT_PUSH.some((re) => re.test(a))) return { ok: false, reason: 'product_push' };
  if (HONESTY_BANNED.some((re) => re.test(a))) return { ok: false, reason: 'banned_phrase' };

  const allowed = new Set(numbersIn(factCard));
  // 순서·개수 표현용 한 자리 숫자(1~9)와 100(눈금 설명: 지수 100 = 연소득의 8.3%)은 허용
  ['100', '0'].forEach((x) => allowed.add(x));
  const invented = numbersIn(a).filter((x) => !allowed.has(x) && !(Number(x) >= 1 && Number(x) <= 9 && Number.isInteger(Number(x))));
  if (invented.length > 0) return { ok: false, reason: `invented_numbers:${invented.join('|')}` };

  return { ok: true };
}
