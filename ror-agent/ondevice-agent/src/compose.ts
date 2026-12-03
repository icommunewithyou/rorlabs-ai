// 초안 쓰기 — 문장 다듬기만 되는 폰(갤럭시 S25 등)을 위한 답변 초안
// ------------------------------------------------------------
// Prompt API가 없는 기기에서는 폰 안 AI가 답을 직접 쓸 수 없다. 그래서 앱이 사실 카드와 같은 숫자로
// 짧은 초안을 쓰고, 갤럭시 AI(ML Kit Rewriting API, 한국어 지원)가 친근한 말투로 다듬는다.
// 초안의 숫자는 사실 카드와 같은 함수로 만든다 → 다듬은 결과도 같은 가드(숫자·권유·금지표현)로 검사할 수 있다.
// Rewriting API 입력 한도가 256토큰 미만이라 초안은 3~4문장, 300자 안쪽으로 쓴다.
// 눈금은 위험 지수(지수 ÷ 12 = 1년에 잃는 연소득 비율 %, 낮을수록 안전)다. 변화·비교 문장은 방향을 글로 밝혀서
// 다듬기 모델이 숫자만 보고 뜻을 뒤집지 못하게 한다.

import type { Intent, LocalRiskSnapshot } from './types.js';
import { moduleOf } from './router.js';
import { n1, won, GRADE_LABEL, incomePct, rankText } from './context.js';

export const DRAFT_MAX_CHARS = 300;

const eun = (w: string) => (hasBatchim(w) ? `${w}은` : `${w}는`);
const iya = (w: string) => (hasBatchim(w) ? `${w}이에요` : `${w}예요`);
function hasBatchim(w: string) {
  const c = w.trim().charCodeAt(w.trim().length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0;
  return /[0-9]$/.test(w) ? /[013678]$/.test(w) : false;
}

export function composeDraft(intent: Intent, s: LocalRiskSnapshot, question: string): string {
  const S: string[] = [];
  const total = n1(s.indexTotal);
  const range = `${n1(s.band[0])}~${n1(s.band[1])}`;
  // 지수가 내려가면 좋아진 것이다. 숫자만 보고 거꾸로 읽지 않게 괄호로 뜻을 붙인다.
  const change = (x: number) =>
    Math.abs(x) < 0.1
      ? '지난달과 거의 같아요.'
      : x < 0
        ? `지난달보다 지수가 ${n1(-x)} 내려가서 좋아졌어요.`
        : `지난달보다 지수가 ${n1(x)} 올라서 나빠졌어요.`;

  switch (intent) {
    case 'why_changed': {
      S.push(s.changeVsPrevMonth === null ? '지난달 기록이 없어서 변화는 아직 비교할 수 없어요.' : change(s.changeVsPrevMonth));
      const [a, b] = s.explain;
      if (a) S.push(`가장 크게 영향을 준 위험은 ${a.aruName}이고, 종합 지수의 ${n1(a.sharePct)}%를 차지해요.`);
      if (b) S.push(`그다음은 ${iya(b.aruName)}.`);
      break;
    }
    case 'top_factors': {
      const [a, b] = s.explain;
      if (a) {
        S.push(`가장 큰 위험은 ${a.aruName}이고, 종합 지수의 ${n1(a.sharePct)}%를 차지해요.`);
        S.push(`1년 예상 손해는 ${won(a.elAmountManwon)}으로 추정돼요.`);
        S.push(a.controllable ? '스스로 줄일 수 있는 위험이에요.' : '스스로 줄이기는 어려운 위험이에요.');
      }
      if (b) S.push(`두 번째는 ${iya(b.aruName)}.`);
      break;
    }
    case 'action_plan': {
      const acts = s.explain.filter((e) => e.controllable && e.action).slice(0, 3); // 사실 카드와 같은 범위
      if (!acts.length) { S.push('지금은 스스로 줄일 수 있는 위험이 상위에 없어요.'); break; }
      const best = [...acts].sort((x, y) => (y.expectedSaveManwon ?? 0) - (x.expectedSaveManwon ?? 0))[0];
      S.push(`가장 효과가 큰 행동은 ${iya(best.action!)}.`);
      if (best.expectedSaveManwon) S.push(`이렇게 하면 1년에 약 ${won(best.expectedSaveManwon)}을 덜 잃을 것으로 추정돼요.`);
      const other = acts.find((e) => e !== best);
      if (other) S.push(`${eun(other.action!)} 다음으로 해볼 만해요.`);
      break;
    }
    case 'compare': {
      if (!s.peer) { S.push('아직 비교할 수 있는 집단이 50명 이상 모이지 않았어요.'); break; }
      const p = s.peer, t = s.indexTotal;
      // 지수는 낮은 쪽이 안전하다 — 옛 점수 눈금과 방향이 반대다
      const where =
        t <= p.p25 ? '안전한 쪽 25% 안에 들어요'
        : t <= p.p50 ? '중앙보다 안전한 쪽이에요'
        : t <= p.p75 ? '중앙보다 위험한 쪽이에요'
        : '위험한 쪽 25% 안에 들어요';
      S.push(`${p.group} 집단의 중앙 지수는 ${p.p50}이에요.`);
      S.push(`내 지수 ${eun(total)} 이 집단에서 ${where}.`);
      if (s.safetyRank != null) S.push(`통계로 만든 성인 1만 명과 비교하면 안전 순위 ${rankText(s.safetyRank)}위예요.`);
      break;
    }
    case 'module_detail': {
      const m = s.modules.find((x) => x.moduleId === moduleOf(question));
      if (!m) { S.push(`종합 위험 지수는 ${iya(total)}.`); break; }
      S.push(`${m.name} 분야 지수는 ${iya(n1(m.index))}.`);
      S.push(`1년에 연소득의 ${incomePct(m.index)}% 정도 되는 손해예요.`);
      const f = s.explain.find((e) => e.moduleName === m.name);
      if (f) S.push(`이 분야에서 가장 큰 위험은 ${iya(f.aruName)}.`);
      break;
    }
    default: {
      S.push(`종합 위험 지수는 ${iya(total)}. 1년에 연소득의 ${incomePct(s.indexTotal)}%를 잃을 수 있는 수준이고, 등급은 ${iya(GRADE_LABEL[s.grade])}.`);
      if (s.safetyRank != null) S.push(`통계로 만든 성인 1만 명 중 안전 순위는 ${rankText(s.safetyRank)}위예요.`);
      if (s.changeVsPrevMonth !== null) S.push(change(s.changeVsPrevMonth));
      const top = [...s.modules].sort((a, b) => b.index - a.index)[0];
      if (top) S.push(`가장 큰 위험 분야는 ${top.name}(${n1(top.index)})이에요.`);
    }
  }
  S.push(`지수 100이 연소득의 8.3%고, 추정치라서 ${range} 사이일 수 있어요.`);

  // 길면 뒤 문장부터 뺀다 (신뢰구간 문장은 남긴다)
  while (S.join(' ').length > DRAFT_MAX_CHARS && S.length > 2) S.splice(S.length - 2, 1);
  return S.join(' ');
}
