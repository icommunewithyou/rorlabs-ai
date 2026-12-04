// 공개 카탈로그 (모델 패키지와 같은 출처, 개인정보 없음 — 개발계획서 §3.4)
// ------------------------------------------------------------
// 시제품용 발췌본. 운영에서는 서명 검증된 모델 패키지(/packages/{cc}/{version}/package.json)를 읽는다.
// 행동 가이드는 "일반 정보"다. 개인별 금액·효과(Explain 상세)는 기기(Z0)에만 있으므로 여기 없다.

export const MODULES: Record<number, string> = {
  1: '건강·질병',
  2: '사고·상해',
  3: '교통',
  4: '재무·투자',
  5: '주거·재산',
  6: '범죄·보안',
  7: '자연재해·환경',
  8: '사회·관계',
  9: '법률·제도·인프라',
};

/** 위험 지수 등급. 기준값·이름은 엔진(배포/api/engine.js 의 GRADES)과 같아야 한다.
 *  지수 ÷ 12 = 1년 손해가 연소득에서 차지하는 비율(%). 지수 100 = 연소득의 8.3%. 낮을수록 안전하고 상한은 없다. */
export const GRADES: [number, string, string][] = [
  [50, 'safe+', '매우 안전'],
  [75, 'safe', '안전'],
  [100, 'ok', '양호'],
  [150, 'watch', '주의'],
  [300, 'risk', '위험'],
  [Infinity, 'risk+', '매우 위험'],
];

export function gradeOf(index: number): { grade: string; label: string } {
  for (const [ceil, grade, label] of GRADES) if (index < ceil) return { grade, label };
  return { grade: 'risk+', label: '매우 위험' };
}

/** 분야 지수가 15 이상(그 분야만으로 연소득의 1.25% 이상)이면 "무거운 분야"로 표시한다.
 *  앱 상세 화면(ror-onboard.js)이 막대를 붉게 칠하는 기준과 같은 값이다. */
export const MODULE_HEAVY_INDEX = 15;

/** 지수 → 1년 손해가 연소득에서 차지하는 비율(%). 지수는 연소득 대비 손해율 × 1,200 이다. */
export const yearlyLossSharePct = (index: number) => Math.round((index / 12) * 10) / 10;

/** 안전 순위의 기준 — 공개 통계 분포로 만든 가상 성인 10만 명(배포/tools/scale/population.js, 시드 20261203)의
 *  지수 분위수(0~100%, 1% 간격). 실제 사용자 순위가 아니다. 사이트 ror-onboard.js 의 RANK_Q(한국)와 같은 표이고,
 *  엔진 눈금이 바뀌면 둘 다 다시 만든다. */
export const RANK_Q_KR: number[] = [63,74.1,75.9,77.1,78.2,79,79.8,80.5,81.2,81.8,82.4,83,83.5,84.1,84.7,85.2,85.8,86.3,86.8,87.4,87.9,88.4,89,89.6,90.1,90.7,91.2,91.8,92.4,93,93.7,94.3,95,95.6,96.3,97,97.7,98.4,99.1,99.8,100.6,101.4,102.2,103.1,104,105,106.1,107.2,108.3,109.5,110.8,112,113.4,114.7,116,117.2,118.4,119.7,120.9,122.2,123.4,124.6,125.9,127.2,128.5,129.9,131.5,133.2,134.9,136.7,138.6,140.4,142.2,144.2,146.3,148.4,150.4,152.6,154.8,157.1,159.4,161.9,164.4,167.2,170.4,173.9,177.8,181.8,186.1,191.2,197,203.9,212,221.6,233.5,249.2,268.9,297.9,346,441.8,896.5];

/** 가상 성인 1만 명 중 안전 순위. 1위가 가장 안전하다. */
export function safetyRank(index: number): number {
  const q = RANK_Q_KR, n = q.length - 1;
  if (!(index > q[0])) return 1;
  if (index >= q[n]) return 10000;
  for (let i = 1; i <= n; i++) {
    if (index < q[i]) {
      const f = (i - 1 + (index - q[i - 1]) / (q[i] - q[i - 1])) / n;
      return Math.max(1, Math.min(10000, Math.round(f * 10000)));
    }
  }
  return 10000;
}

export const RANK_BASIS = '공개 통계 분포로 만든 가상의 성인 1만 명과 비교한 참고값 (실제 사용자 순위 아님)';

export interface AruEntry {
  code: string;
  module_id: number;
  name_ko: string;
  generic_actions: string[]; // 일반 행동 가이드 (특정 금융상품·보험상품 권유 없음)
}

// ARU 카탈로그 v1.1 발췌 (명칭은 카탈로그 §6.2 표 기준, 행동 가이드는 초안)
export const ARU: Record<string, AruEntry> = {
  'ARU-099': {
    code: 'ARU-099',
    module_id: 5,
    name_ko: '부동산 가격 하락 → 금융·소득 손실',
    generic_actions: [
      '자산 중 부동산 비중이 어느 정도인지 확인해 보세요.',
      '대출이 낀 부동산이라면 금리 상승 시 상환 부담을 미리 계산해 두세요.',
    ],
  },
  'ARU-069': {
    code: 'ARU-069',
    module_id: 4,
    name_ko: '시장 급락 → 금융·소득 손실',
    generic_actions: [
      '당장 필요한 돈(1~2년 내 지출)은 가격 변동 자산과 분리해 두세요.',
      '한 자산군에 몰린 비중이 있는지 점검해 보세요.',
    ],
  },
  'ARU-079': {
    code: 'ARU-079',
    module_id: 4,
    name_ko: '부채 증가·연체 → 금융·소득 손실',
    generic_actions: [
      '월 소득 대비 부채 상환액 비율을 확인해 보세요.',
      '금리가 높은 부채부터 상환 순서를 정해 보세요.',
    ],
  },
  'ARU-075': {
    code: 'ARU-075',
    module_id: 4,
    name_ko: '실업·해고 → 금융·소득 손실',
    generic_actions: [
      '고정지출 기준으로 몇 개월을 버틸 수 있는지(비상자금 개월 수) 확인해 보세요.',
      '현재 직무 밖에서도 쓸 수 있는 역량·자격을 점검해 보세요.',
    ],
  },
};

export function aruName(code: string): string {
  return ARU[code]?.name_ko ?? `${code} (카탈로그 발췌본에 없음)`;
}
