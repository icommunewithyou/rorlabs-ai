// 질문 분류기 — "이 질문에 어떤 계산 결과가 필요한가"를 정한다.
// ------------------------------------------------------------
// 폰 안 모델(특히 Gemini Nano)은 도구 호출 기능이 없거나 약하다.
// 그래서 AI에게 도구를 고르게 하지 않고, 앱이 먼저 질문 종류를 정해서
// 필요한 계산 결과만 "사실 카드"로 만들어 AI에게 건넨다.
// 규칙 기반이라 비용 0원, 결과가 예측 가능하다. 애매하면 score_overview 로 보낸다.

import type { Intent } from './types.js';

const RULES: { intent: Intent; patterns: RegExp[] }[] = [
  // 경계 질문을 먼저 거른다 (보험업법·금소법상 권유로 해석될 위험 차단)
  {
    intent: 'out_of_scope_product',
    patterns: [
      /(무슨|어떤|어느)\s*(보험|상품|펀드|주식|종목|카드|대출)/,
      /(보험|상품|펀드|종목).*(추천|들어야|가입|사야|골라)/,
      /(추천|가입).*(보험|상품|펀드)/,
    ],
  },
  {
    intent: 'out_of_scope_expert',
    patterns: [/(진단|처방|약물|복용|먹는\s*약|약을|병원|수술|소송|고소|변호사|세금\s*신고|매수|매도)/],
  },
  { intent: 'why_changed', patterns: [/왜/, /(떨어|올랐|내려|하락|상승|변했|바뀌)/] },
  { intent: 'action_plan', patterns: [/(어떻게|뭘|무엇을|뭐).*(하면|해야)/, /(개선|올리|높이|줄이)/, /방법/] },
  { intent: 'compare', patterns: [/(비교|남들|다른\s*사람|평균|또래|동년배)/] },
  { intent: 'top_factors', patterns: [/(가장|제일|뭐가|무엇이).*(위험|문제|큰)/, /(원인|요인)/] },
  {
    intent: 'module_detail',
    patterns: [/(건강|질병|사고|상해|교통|재무|투자|주거|재산|범죄|보안|자연재해|환경|사회|관계|법률|제도)/],
  },
  // 이용자는 '지수'라고도 '점수'라고도 묻는다. 둘 다 받는다.
  { intent: 'score_overview', patterns: [/(지수|점수|어때|상태|요약)/] },
];

export function classify(question: string): Intent {
  const q = question.replace(/\s+/g, ' ').trim();
  for (const r of RULES) {
    if (r.patterns.some((p) => p.test(q))) return r.intent;
  }
  return 'score_overview';
}

// module_detail 일 때 어떤 모듈인지
const MODULE_WORDS: [RegExp, number][] = [
  [/건강|질병/, 1], [/사고|상해/, 2], [/교통/, 3], [/재무|투자/, 4], [/주거|재산/, 5],
  [/범죄|보안/, 6], [/자연재해|환경/, 7], [/사회|관계/, 8], [/법률|제도|인프라/, 9],
];
export function moduleOf(question: string): number | null {
  for (const [re, id] of MODULE_WORDS) if (re.test(question)) return id;
  return null;
}
