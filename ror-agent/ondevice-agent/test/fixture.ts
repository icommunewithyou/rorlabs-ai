// 테스트용 샘플 스냅샷
// 숫자는 손으로 쓴 것이 아니라 엔진 3.0.0 을 실제로 돌려 얻었다.
// 대상: 서울 중구 · 55세 · 사무직 · 월 소득 363만원 · 자가 · 예금 1,000만 / 주식 500만.
//   종합 지수 106.2 (주의) · 오차 범위 85.7~131.7 · 1년 예상 손해 = 연소득의 8.9%
//   안전 순위 4,609위 / 1만 명 (배포/tools/scale/population.js 표 기준)
//   지난달 111.5 → 이번 달 106.2 이므로 변화는 -5.3 (지수가 내려감 = 좋아짐)
// 금액은 소득으로 환산한 값이다: 지수 1점 = 4,356만원 / 12 / 100 = 3.63만원/년.
// 행동의 절약액은 앱과 같은 식으로 뽑았다: 분야 손해 × (1 - 2^(-레버/100)).
import type { LocalRiskSnapshot } from '../src/index.js';

export const snap: LocalRiskSnapshot = {
  month: '2026-09-01',
  indexTotal: 106.2,
  grade: 'watch',
  band: [85.7, 131.7],
  changeVsPrevMonth: -5.3,
  dataCompleteness: 0.62,
  // 분야 지수는 다 더하면 106.2 가 된다
  modules: [
    [1, '건강·질병', 34], [2, '사고·상해', 11.4], [3, '교통', 8], [4, '재무·투자', 25.4], [5, '주거·재산', 0.4],
    [6, '범죄·보안', 18.9], [7, '자연재해·환경', 2.3], [8, '사회·관계', 4], [9, '법률·제도·인프라', 1.8],
  ].map(([moduleId, name, index]) => ({ moduleId: moduleId as number, name: name as string, index: index as number })),
  // ARU 는 분야보다 잘게 쪼갠 단위다 (재무·투자 25.4 = 시장 급락 13.6 + 부채 6.8 + 실업 3.2 + 그 외)
  explain: [
    { aruCode: 'ARU-069', aruName: '시장 급락 → 금융·소득 손실', moduleName: '재무·투자', elAmountManwon: 49.4, sharePct: 12.8, controllable: false },
    { aruCode: 'ARU-079', aruName: '부채 증가·연체 → 금융·소득 손실', moduleName: '재무·투자', elAmountManwon: 24.7, sharePct: 6.4, controllable: true, action: '고금리 부채부터 상환 순서 정하기', expectedSaveManwon: 10 },
    { aruCode: 'ARU-075', aruName: '실업·해고 → 금융·소득 손실', moduleName: '재무·투자', elAmountManwon: 11.6, sharePct: 3.0, controllable: true, action: '3개월분 비상자금 확보', expectedSaveManwon: 14 },
    { aruCode: 'ARU-099', aruName: '부동산 가격 하락 → 금융·소득 손실', moduleName: '주거·재산', elAmountManwon: 1.5, sharePct: 0.4, controllable: false },
  ],
  // 지수 분위 — 낮은 쪽이 안전하다
  safetyRank: 4609,
  peer: { group: '사무직 · 50-59세', p25: 95.1, p50: 101.3, p75: 118.4 },
};
