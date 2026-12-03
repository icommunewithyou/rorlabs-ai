// 사실 카드 만들기 — 질문 종류에 맞는 계산 결과만 짧게 뽑는다.
// ------------------------------------------------------------
// 폰 안 모델은 입력 한도가 작다 (Gemini Nano Prompt API 약 4,000토큰).
// 그래서 전체 데이터를 넣지 않고, 필요한 줄만 넣는다. AI는 이 카드에 있는 숫자만 말할 수 있다.
//
// 눈금은 위험 지수다. 지수 ÷ 12 = 1년에 잃는 연소득 비율(%), 100 = 연소득의 8.3%, 낮을수록 안전.
// 카드 첫 줄에 내 지수를 연소득 비율로 바꾼 값과 눈금 설명을 넣어 폰 안 모델이 "높을수록 안전"으로 착각하지 않게 한다.

import type { Grade, Intent, LocalRiskSnapshot } from './types.js';
import { moduleOf } from './router.js';

export const n1 = (x: number) => (Math.round(x * 10) / 10).toString();
export const won = (manwon: number) => `${Math.round(manwon).toLocaleString('ko-KR')}만원`;

export const GRADE_LABEL: Record<Grade, string> = {
  'safe+': '매우 안전',
  safe: '안전',
  ok: '양호',
  watch: '주의',
  risk: '위험',
  'risk+': '매우 위험',
};

/** 분야 지수 15 이상(그 분야만으로 연소득의 1.25% 이상)이면 무거운 분야 (앱 상세 화면과 같은 기준) */
export const MODULE_HEAVY_INDEX = 15;

export const SCALE_LINE = '지수를 12로 나누면 1년에 잃는 연소득 비율(%)이고, 지수 100이면 연소득의 8.3%예요. 낮을수록 안전해요';

/** 지수 → 연소득 대비 1년 손해율(%) 글자 */
export const incomePct = (index: number) => n1(index / 12);

export const rankText = (r: number) => r.toLocaleString('ko-KR');

/** 지수 변화를 사람 말로. 지수가 내려가면 좋아진 것이다. */
export function changeLine(x: number): string {
  if (Math.abs(x) < 0.1) return '전월 대비: 거의 그대로';
  return x < 0
    ? `전월 대비: 지수 ${n1(-x)} 내려감 (좋아짐)`
    : `전월 대비: 지수 ${n1(x)} 올라감 (나빠짐)`;
}

export function buildFactCard(intent: Intent, s: LocalRiskSnapshot, question: string): string {
  const L: string[] = [];
  L.push(`기준월: ${s.month}`);
  L.push(`종합 위험 지수: ${n1(s.indexTotal)} (1년에 연소득의 ${incomePct(s.indexTotal)}%를 잃는 수준)`);
  L.push(`눈금: ${SCALE_LINE}`);
  if (s.safetyRank != null) L.push(`안전 순위: 1만 명 중 ${rankText(s.safetyRank)}위 (공개 통계로 만든 가상의 성인 1만 명 기준 참고값, 1위가 가장 안전)`);
  L.push(`등급: ${GRADE_LABEL[s.grade]}`);
  L.push(`오차 범위: ${n1(s.band[0])}~${n1(s.band[1])}`);

  switch (intent) {
    case 'score_overview': {
      if (s.changeVsPrevMonth !== null) L.push(changeLine(s.changeVsPrevMonth));
      // 지수는 클수록 나쁘다 → 내림차순이 위험한 순서
      const sorted = [...s.modules].sort((a, b) => b.index - a.index);
      L.push(`가장 큰 위험 분야: ${sorted.slice(0, 2).map((m) => `${m.name} ${n1(m.index)}`).join(', ')}`);
      L.push(`가장 작은 분야: ${sorted.slice(-1).map((m) => `${m.name} ${n1(m.index)}`).join(', ')}`);
      L.push('참고: 분야 지수를 다 더하면 종합 지수가 됨');
      break;
    }
    case 'why_changed': {
      L.push(s.changeVsPrevMonth === null ? '전월 대비: 이전 기록 없음' : changeLine(s.changeVsPrevMonth));
      s.explain.slice(0, 3).forEach((e, i) =>
        L.push(`기여 ${i + 1}위: ${e.aruName} (비중 ${n1(e.sharePct)}%, 1년 예상 손해 ${won(e.elAmountManwon)})`),
      );
      L.push('참고: 월별 요인 변화 상세는 앱의 "변화 내역" 화면에 있음');
      break;
    }
    case 'top_factors': {
      s.explain.slice(0, 3).forEach((e, i) =>
        L.push(
          `${i + 1}위: ${e.aruName} [${e.moduleName}] 비중 ${n1(e.sharePct)}%, 1년 예상 손해 ${won(e.elAmountManwon)}, ${e.controllable ? '본인이 줄일 수 있음' : '본인 통제 어려움'}`,
        ),
      );
      break;
    }
    case 'action_plan': {
      s.explain
        .filter((e) => e.controllable && e.action)
        .slice(0, 3)
        .forEach((e, i) =>
          L.push(
            `행동 ${i + 1}: ${e.action} → 대상 위험: ${e.aruName}${e.expectedSaveManwon ? `, 1년에 약 ${won(e.expectedSaveManwon)} 덜 잃음` : ''}`,
          ),
        );
      break;
    }
    case 'compare': {
      if (s.peer) {
        L.push(`비교 집단: ${s.peer.group} (참고용 — 내 지수의 기준선은 내 연소득이라 남과 무관)`);
        L.push(`집단 지수: 안전한 쪽 25% ${s.peer.p25}, 중앙 ${s.peer.p50}, 위험한 쪽 25% ${s.peer.p75}`);
      } else {
        L.push('비교 집단: 아직 50명 이상 모인 집단이 없어 비교 불가');
      }
      break;
    }
    case 'module_detail': {
      const id = moduleOf(question);
      const m = s.modules.find((x) => x.moduleId === id);
      if (m) {
        L.push(
          `${m.name} 분야 지수: ${n1(m.index)} (1년에 연소득의 ${incomePct(m.index)}%)${m.index >= MODULE_HEAVY_INDEX ? ' — 무거운 분야' : ''}`,
        );
        s.explain
          .filter((e) => e.moduleName === m.name)
          .slice(0, 2)
          .forEach((e) => L.push(`${m.name} 주요 요인: ${e.aruName} (비중 ${n1(e.sharePct)}%)`));
      }
      break;
    }
    default:
      break;
  }
  L.push(`데이터 충실도: ${Math.round(s.dataCompleteness * 100)}% (입력이 많을수록 오차 범위가 좁아짐)`);
  return L.join('\n');
}

export function signed(x: number) {
  return `${x > 0 ? '+' : ''}${n1(x)}`;
}
