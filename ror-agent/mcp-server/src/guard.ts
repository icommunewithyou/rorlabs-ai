// 출력 가드 — AI(외부 LLM)로 나가는 모든 도구 응답은 여기를 통과한다.
// ------------------------------------------------------------
// ① 금지 필드: 개발계획서 §4.5 감사 규칙의 이름 패턴이 응답 키에 있으면 차단 (최소수집 원칙 ①)
// ② 고지 문구: 모든 응답에 "추정치·금융상품 권유 아님·상세는 앱에서" 안내를 붙인다 (정직성 원칙)

const FORBIDDEN_KEY_PATTERNS = [
  /income/i, /asset/i, /health/i, /birth/i, /phone/i, /address/i, /email/i,
  /sdi_raw/i, /el_amount/i, /debt/i, /balance/i, /transaction/i, /fin_feature/i,
  /account_id/i, /risk_token/i, // 식별 연결고리도 AI에 넘기지 않는다
];

// 이름 패턴(*name*)은 카탈로그 명칭 키에 한해 허용
const ALLOWED_KEYS = new Set(['name_ko', 'module_name', 'aru_name']);

export class ForbiddenFieldError extends Error {}

export function assertNoForbiddenFields(value: unknown, path = '$'): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoForbiddenFields(v, `${path}[${i}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (!ALLOWED_KEYS.has(k)) {
        if (/name/i.test(k) || FORBIDDEN_KEY_PATTERNS.some((re) => re.test(k))) {
          throw new ForbiddenFieldError(`forbidden_field:${path}.${k}`);
        }
      }
      assertNoForbiddenFields(v, `${path}.${k}`);
    }
  }
}

export const NOTICE =
  '안내: 이 지수는 공개 통계와 이용자 입력으로 계산한 추정치이며 오차 범위가 있습니다. ' +
  '지수를 12로 나누면 1년에 잃는 연소득 비율(%)이 되고(지수 100 = 연소득의 8.3%), 낮을수록 안전합니다. 안전 순위는 가상 인구와 비교한 참고값입니다. ' +
  '특정 보험·금융상품을 권유하지 않습니다. 금액 단위의 상세 설명은 RoR Labs 앱에서만 볼 수 있습니다.';

// MCP 도구 응답 형식으로 포장
export function toolResult(data: Record<string, unknown>) {
  assertNoForbiddenFields(data);
  return {
    content: [{ type: 'text' as const, text: JSON.stringify({ ...data, notice: NOTICE }, null, 2) }],
  };
}

export function toolError(message: string) {
  return { isError: true, content: [{ type: 'text' as const, text: message }] };
}
