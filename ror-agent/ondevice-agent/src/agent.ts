// RorAgent — 폰 안 무료 AI 비서
// ------------------------------------------------------------
// 흐름:  질문 → ① 질문 분류(router) → ② 사실 카드(context, 기기 안 엔진 결과)
//        → ③ 폰 안 AI가 말로 풀기(llm) → ④ 답변 검사(guard) → 사용자
// ③은 기기에 따라 두 가지다.
//   prompt  : 폰 안 AI가 사실 카드를 보고 답을 직접 쓴다 (iPhone, 갤럭시 S26·Z Fold7·Flip8·Fold8 등)
//   rewrite : 앱이 사실 카드로 초안을 쓰고(compose), 갤럭시 AI가 말투만 다듬는다 (갤럭시 S25 등).
//             자유 답변이 두 번 검사에 걸렸을 때도 이 길로 한 번 더 시도한다.
// 네트워크 호출 없음. 서버 비용·AI 비용 0원. 데이터는 폰 밖으로 나가지 않는다.

import type { AgentReply, Engine, Intent, LocalRiskSnapshot, LlmStatus } from './types.js';
import type { OnDeviceLlm } from './llm.js';
import { classify } from './router.js';
import { buildFactCard } from './context.js';
import { checkAnswer } from './guard.js';
import { composeDraft } from './compose.js';

export const INSTRUCTIONS = `
너는 RoR Labs 앱 안의 위험 비서야. 사용자에게 자기 위험 지수를 쉽게 설명해.
규칙:
1. [사실 카드]에 있는 숫자만 말해. 카드에 없는 숫자는 만들지 마.
2. 3~5문장, 존댓말, 쉬운 말로.
3. 특정 보험·금융상품의 가입이나 구매를 권하지 마.
4. 지수를 12로 나누면 1년에 잃는 연소득 비율(%)이야(지수 100 = 연소득의 8.3%). 설명할 때는 카드의 "연소득의 몇 %"로 말해. 낮을수록 안전해. "점수가 높아서 안전하다"고 말하면 안 돼. 안전 순위는 가상의 1만 명과 비교한 참고값이라고 밝혀.
5. 지수가 내려갔으면 좋아진 거야. 숫자가 작아진 걸 나빠졌다고 말하지 마.
6. 지수는 추정치이고 오차 범위가 있다는 점을 필요하면 짚어줘.
7. 카드에 없는 내용은 "앱의 상세 화면에서 확인할 수 있어요"라고 안내해.
`.trim();

const BOUNDARY: Partial<Record<Intent, string>> = {
  out_of_scope_product:
    'RoR Labs는 특정 보험이나 금융상품을 추천하지 않아요. 대신 어떤 위험이 지수를 가장 많이 끌어올리는지, ' +
    '그리고 스스로 줄일 수 있는 방법은 무엇인지 알려드릴 수 있어요. "뭐가 제일 위험해?"라고 물어보세요.',
  out_of_scope_expert:
    '이 질문은 의사·변호사·세무사·투자 전문가처럼 자격 있는 분과 상담하시는 게 안전해요. ' +
    '제가 도와드릴 수 있는 건 내 위험 지수가 어떻게 계산됐는지 설명하는 일이에요.',
};

type NotReady = Exclude<LlmStatus, 'available'>;
const UNAVAILABLE_TEXT: Record<NotReady, string> = {
  downloadable: '폰 안 AI 모델을 내려받아야 해요. 와이파이에서 설정 > AI 비서 > 모델 받기를 눌러주세요.',
  downloading: '폰 안 AI 모델을 내려받는 중이에요. 조금 뒤에 다시 물어봐 주세요.',
  disabled: '폰 안 AI 기능이 꺼져 있어요.',
  unsupported_device: '이 기기는 폰 안 AI를 지원하지 않아요.',
  unsupported_os: '운영체제를 최신 버전으로 업데이트하면 폰 안 AI 비서를 쓸 수 있을 수 있어요.',
  unsupported_language: '이 기기의 폰 안 AI가 아직 한국어를 지원하지 않아요.',
  unavailable: '지금은 폰 안 AI를 쓸 수 없어요.',
};
/* 기기별로 다르게 안내할 문구 */
const UNAVAILABLE_BY_ENGINE: Partial<Record<Engine, Partial<Record<NotReady, string>>>> = {
  apple: {
    disabled: '아이폰 설정에서 Apple Intelligence를 켜면 폰 안 AI 비서를 쓸 수 있어요.',
  },
  galaxy_ai: {
    downloadable: '갤럭시 AI 모델을 내려받아야 해요. 와이파이에서 설정 > AI 비서 > 모델 받기를 눌러주세요.',
    downloading: '갤럭시 AI 모델을 내려받는 중이에요. 조금 뒤에 다시 물어봐 주세요.',
    unsupported_device: '이 갤럭시는 아직 다른 앱이 쓸 수 있는 갤럭시 AI(Gemini Nano)를 지원하지 않아요.',
    unsupported_os: 'One UI를 최신 버전으로 업데이트하면 갤럭시 AI 비서를 쓸 수 있을 수 있어요.',
    unsupported_language: '이 갤럭시의 폰 안 AI가 아직 한국어를 지원하지 않아요.',
  },
};
export function unavailableText(engine: Engine, status: NotReady): string {
  return UNAVAILABLE_BY_ENGINE[engine]?.[status] ?? UNAVAILABLE_TEXT[status];
}

const CONNECT_HINT =
  ' 대신 쓰고 계신 Claude·ChatGPT 앱에 "RoR Labs 연결하기"를 하면 그 AI로 대화할 수 있어요.';

type Attempt = { ok: true; reply: AgentReply } | { ok: false; reason: string };

export class RorAgent {
  private turns: { q: string; a: string }[] = []; // 대화 기억: 앱 실행 중 메모리에만, 최근 2턴

  constructor(private llm: OnDeviceLlm) {}

  async ask(question: string, snap: LocalRiskSnapshot): Promise<AgentReply> {
    const intent = classify(question);

    // 경계 질문은 AI에 보내지 않고 정해진 안내로 답한다
    const boundary = BOUNDARY[intent];
    if (boundary) return { kind: 'boundary', text: boundary, intent };

    const status = await safeStatus(() => this.llm.availability());
    const rwStatus: LlmStatus =
      this.llm.rewrite && this.llm.rewriteAvailability
        ? await safeStatus(() => this.llm.rewriteAvailability!())
        : 'unsupported_device';
    if (status !== 'available' && rwStatus !== 'available') {
      // 자유 답변은 안 되지만 문장 다듬기 모델을 받을 수 있거나 받는 중이면 그 안내를 먼저 한다
      const shown: NotReady = rwStatus === 'downloadable' || rwStatus === 'downloading' ? rwStatus : status;
      return { kind: 'unavailable', text: unavailableText(this.llm.engine, shown) + CONNECT_HINT, status: shown, suggest: 'connect_my_ai' };
    }

    const card = buildFactCard(intent, snap, question);
    let lastReason = '';
    if (status === 'available') {
      const r = await this.askPrompt(intent, question, card);
      if (r.ok) return r.reply;
      lastReason = r.reason;
    }
    if (rwStatus === 'available') {
      const r = await this.askRewrite(intent, question, snap, card);
      if (r.ok) return r.reply;
      lastReason = r.reason;
    }

    // 검사를 통과한 답이 없으면: 지어낸 말 대신 계산 결과를 그대로 보여준다 (안전장치)
    return {
      kind: 'facts',
      intent,
      reason: lastReason,
      text: 'AI 답변을 확인하지 못해서 계산 결과를 그대로 보여드릴게요.\n' + card,
    };
  }

  resetMemory() {
    this.turns = [];
  }

  /** 자유 답변: 폰 안 AI가 사실 카드를 보고 쓴다. 검사에 걸리면 사유를 알려주고 한 번 더 */
  private async askPrompt(intent: Intent, question: string, card: string): Promise<Attempt> {
    const history = this.turns.map((t) => `사용자: ${t.q}\n비서: ${t.a}`).join('\n');
    const basePrompt = `${history ? `[이전 대화]\n${history}\n\n` : ''}[사실 카드]\n${card}\n\n[질문]\n${question}`;

    let lastReason = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const prompt =
        attempt === 0
          ? basePrompt
          : `${basePrompt}\n\n[주의] 직전 답변이 규칙을 어겼어(${lastReason}). 사실 카드의 숫자만 쓰고 상품 권유 없이 다시 답해.`;
      let out: string;
      try {
        out = await this.llm.generate(INSTRUCTIONS, prompt, 300);
      } catch {
        // 앱이 화면 맨 앞에 없거나(ML Kit 제한) 배터리 할당량을 넘으면 여기로 온다
        lastReason = 'generation_error';
        continue;
      }
      const g = checkAnswer(out, card);
      if (g.ok) {
        this.remember(question, out.trim());
        return { ok: true, reply: { kind: 'answer', text: out.trim(), intent, engine: this.llm.engine, mode: 'prompt' } };
      }
      lastReason = g.reason;
    }
    return { ok: false, reason: lastReason };
  }

  /** 문장 다듬기: 앱이 쓴 초안(사실 카드와 같은 숫자)을 갤럭시 AI가 친근한 말투로 바꾼다.
      다듬은 결과도 같은 가드로 검사한다. 다듬기 모델은 문맥을 받지 않으므로 이전 대화는 쓰지 않는다. */
  private async askRewrite(intent: Intent, question: string, snap: LocalRiskSnapshot, card: string): Promise<Attempt> {
    const draft = composeDraft(intent, snap, question);
    let out: string;
    try {
      out = await this.llm.rewrite!(draft);
    } catch {
      return { ok: false, reason: 'rewrite_error' };
    }
    const g = checkAnswer(out, card);
    if (!g.ok) return { ok: false, reason: `rewrite_${g.reason}` };
    this.remember(question, out.trim());
    return { ok: true, reply: { kind: 'answer', text: out.trim(), intent, engine: this.llm.engine, mode: 'rewrite' } };
  }

  private remember(q: string, a: string) {
    this.turns.push({ q, a });
    if (this.turns.length > 2) this.turns.shift();
  }
}

async function safeStatus(f: () => Promise<LlmStatus>): Promise<LlmStatus> {
  try {
    return await f();
  } catch {
    return 'unavailable';
  }
}
