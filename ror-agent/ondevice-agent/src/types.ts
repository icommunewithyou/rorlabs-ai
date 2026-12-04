// 폰 안 AI 비서가 읽는 데이터 — 전부 기기(Z0) 안에 있는 Risk Engine 결과다.
// 개발계획서 §6.2 EngineResult.local(Explain 상세) + server(지수 페이로드)에서 필요한 것만 추린 형태.
// 이 데이터는 폰 밖으로 나가지 않는다. 폰 안 AI도 폰 안에서만 돈다.

/** 위험 지수 등급 (엔진 3.0.0 의 GRADES 와 같은 이름) */
export type Grade = 'safe+' | 'safe' | 'ok' | 'watch' | 'risk' | 'risk+';

export interface ModuleIndex {
  moduleId: number;
  name: string; // '재무·투자'
  /** 이 분야의 위험 지수. 분야 지수를 다 더하면 indexTotal 이 된다. */
  index: number;
}

export interface ExplainItem {
  aruCode: string; // 'ARU-079'
  aruName: string; // '부채 증가·연체 → 금융·소득 손실'
  moduleName: string;
  elAmountManwon: number; // 1년 예상 손해(만원) — 기기에만 있는 값
  sharePct: number; // 종합 지수에서 차지하는 비중(%)
  controllable: boolean;
  action?: string; // 엔진이 고른 대표 행동
  expectedSaveManwon?: number; // 그 행동을 했을 때 1년에 덜 잃는 금액(만원)
}

/** 눈금: 위험 지수. 지수 ÷ 12 = 1년에 잃는 연소득 비율(%), 지수 100 = 연소득의 8.3%.
 *  낮을수록 안전하고 상한은 없다. 기준선은 본인 소득으로 정해지므로 남의 분포와 무관하다.
 *  (옛 0~1000 안전점수 · 전국 평균 500 · 쏠림 Δ 는 엔진 3.0.0 에서 사라졌다.) */
export interface LocalRiskSnapshot {
  month: string;
  indexTotal: number;
  grade: Grade;
  band: [number, number]; // 오차 범위(95%)
  /** 지난달과의 차이. 음수면 지수가 내려갔다는 뜻이고, 좋아진 것이다. */
  changeVsPrevMonth: number | null;
  dataCompleteness: number; // 0~1
  modules: ModuleIndex[];
  explain: ExplainItem[]; // 기여 순
  /** 공개 통계로 만든 가상 성인 1만 명 중 안전 순위(1위가 가장 안전). 앱이 사이트와 같은 표로 계산한다. 참고값. */
  safetyRank?: number;
  /** 모델 패키지의 k≥50 코호트 통계. 지수 분위이므로 p25 가 안전한 쪽 경계다. 참고용. */
  peer?: { group: string; p25: number; p50: number; p75: number };
}

export type Intent =
  | 'score_overview' // 내 지수 어때?
  | 'why_changed' // 왜 떨어졌어?
  | 'top_factors' // 뭐가 제일 위험해?
  | 'action_plan' // 뭘 하면 좋아져?
  | 'compare' // 남들이랑 비교하면?
  | 'module_detail' // 교통 분야 알려줘
  | 'out_of_scope_product' // 무슨 보험 들어야 해? → 권유 금지
  | 'out_of_scope_expert'; // 의료·법률·투자 판단 → 전문가 안내

/** 폰 안 AI 종류. galaxy_ai = 삼성 갤럭시의 Gemini Nano(갤럭시 AI가 기기 안에서 쓰는 모델, ML Kit로 접근) */
export type Engine = 'apple' | 'gemini_nano' | 'galaxy_ai';

/** 답을 만든 방식
 *  prompt  = 폰 안 AI가 사실 카드를 보고 직접 답을 씀 (iPhone, 갤럭시 S26·Z Fold7·Flip8·Fold8 등)
 *  rewrite = 앱이 사실 카드로 초안을 쓰고, 폰 안 AI가 친근한 말투로 다듬음 (갤럭시 S25처럼 문장 다듬기만 되는 기기) */
export type AnswerMode = 'prompt' | 'rewrite';

export interface DeviceInfo {
  maker: string; // 'samsung' | 'google' | 'apple' | … (소문자)
  model: string; // 'SM-S931N' 등
}

export type AgentReply =
  | { kind: 'answer'; text: string; intent: Intent; engine: Engine; mode: AnswerMode }
  | { kind: 'facts'; text: string; intent: Intent; reason: string } // AI 답변이 검사를 통과하지 못해 계산 결과만 보여줌
  | { kind: 'boundary'; text: string; intent: Intent } // 권유·전문영역 질문에 대한 정해진 안내
  | { kind: 'unavailable'; text: string; status: LlmStatus; suggest: 'connect_my_ai' };

export type LlmStatus =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'disabled' // (iOS) Apple Intelligence 꺼짐
  | 'unsupported_device'
  | 'unsupported_os'
  | 'unsupported_language' // 한국어 미지원 (런타임 확인)
  | 'unavailable';
