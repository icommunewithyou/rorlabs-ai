// Score API 클라이언트
// ------------------------------------------------------------
// MCP 서버는 DB에 직접 붙지 않는다. 기존 Score API(/v1/scores/*, /v1/benchmark)를
// 이용자 본인의 risk_token 으로 "대신 호출"하는 얇은 어댑터일 뿐이다.
// → 서버가 원래 가진 것(지수·요인 코드·구간·코호트 통계) 이상은 AI에 줄 수 없다. (개발계획서 §5.2)
//
// 눈금: 위험 지수 (엔진 3.0.0, 2026-12-03) — 지수 ÷ 12 = 1년에 잃는 연소득 비율(%), 100 = 연소득의 8.3%, 낮을수록 안전.
//       옛 0~1000 안전점수(500 = 전국 평균)는 쓰지 않는다. 필드 이름은 엔진이 서버로 보내는
//       페이로드(api/engine.js serverPayload: index_total·index_modules·index_band_95)와 맞춘다.
//
// 시제품에서는 MockScoreApi(샘플 데이터)를 쓴다. 운영에서는 HttpScoreApi로 교체한다.

export interface Versions {
  catalog: string;
  model: string;
  param: string;
  data: string;
}

export interface ScoreRun {
  run_month: string; // 'YYYY-MM-01'
  source_mode: 'local' | 'secure' | 'wasm';
  index_total: number; // 위험 지수. ÷12 = 연소득 대비 1년 손해율(%). 낮을수록 안전. 상한 없음
  index_band_95: [number, number]; // 오차 범위(95%)
  data_completeness: number; // 0~1
  modules: { module_id: number; index_module: number }[]; // 전부 더하면 index_total 과 같다
  factors: {
    rank: number;
    aru_code: string;
    share_bucket: '<5%' | '5-10%' | '10-20%' | '20-30%' | '>30%';
    controllable: boolean;
  }[];
  versions: Versions;
}

export interface BenchmarkCell {
  by: 'region' | 'occ';
  cell_label: string; // 예: '서울 · 50-59세'
  n: number; // 표본 수 (항상 ≥ 50)
  // 지수 분위. 낮은 쪽이 안전하므로 p25 가 "안전한 쪽" 경계다.
  p25: number;
  p50: number;
  p75: number;
}

export interface ScoreApi {
  latest(riskToken: string): Promise<ScoreRun | null>;
  history(riskToken: string, months: number): Promise<ScoreRun[]>;
  benchmark(riskToken: string, by: 'region' | 'occ'): Promise<BenchmarkCell | null>;
}

// ---------------- 시제품용 샘플 데이터 ----------------
// 아래 숫자는 손으로 쓴 것이 아니라 엔진 3.0.0 을 실제로 돌려 얻었다.
// 대상: 서울 중구 · 55세 · 사무직 · 월 소득 363만원 · 자가 · 예금 1,000만 / 주식 500만.
// 달마다 다른 값은 주식 보유액만 바꾼 결과다(200만 → 900만 → 500만).
const V: Versions = { catalog: '1.1', model: '3.0.0', param: '2026.09', data: '2026.09' };

function run(
  month: string,
  total: number,
  band: [number, number],
  mods: number[],
  factors: ScoreRun['factors'],
): ScoreRun {
  return {
    run_month: month,
    source_mode: 'local',
    index_total: total,
    index_band_95: band,
    data_completeness: 0.62,
    modules: mods.map((x, i) => ({ module_id: i + 1, index_module: x })),
    factors,
    versions: V,
  };
}

// ARU 단위 비중은 모듈 지수를 쪼갠 값이다(M4 재무·투자 25.4 → 시장 급락 13.6 + 부채 6.8 + 실업 3.2 + 그 외).
const SAMPLE_FACTORS: ScoreRun['factors'] = [
  { rank: 1, aru_code: 'ARU-069', share_bucket: '10-20%', controllable: false },
  { rank: 2, aru_code: 'ARU-079', share_bucket: '5-10%', controllable: true },
  { rank: 3, aru_code: 'ARU-075', share_bucket: '<5%', controllable: true },
  { rank: 4, aru_code: 'ARU-099', share_bucket: '<5%', controllable: false },
];

// 모듈 순서: 1 건강·질병 … 9 법률·제도. 합이 index_total 과 같다.
const SAMPLE_HISTORY: Record<string, ScoreRun[]> = {
  // risk_token → 최근 순
  'rt-sample-0001': [
    run('2026-09-01', 106.2, [85.7, 131.7], [34, 11.4, 8, 25.4, 0.4, 18.9, 2.3, 4, 1.8], SAMPLE_FACTORS),
    run('2026-08-01', 111.5, [87.4, 142.1], [34, 11.4, 8, 30.6, 0.4, 18.9, 2.3, 4, 1.8], SAMPLE_FACTORS),
    run('2026-07-01', 102.3, [83.7, 125.1], [34, 11.4, 8, 21.5, 0.4, 18.9, 2.3, 4, 1.8], SAMPLE_FACTORS),
  ],
};

// 분위도 엔진으로 뽑았다: 같은 코호트 안에서 지역·나이·소득·건강·주거·투자액을 바꿔 돌린 분포.
const SAMPLE_BENCH: Record<string, BenchmarkCell> = {
  region: { by: 'region', cell_label: '서울 · 50-59세', n: 1240, p25: 93.3, p50: 99.3, p75: 116.3 },
  occ: { by: 'occ', cell_label: '사무직 · 50-59세', n: 860, p25: 95.1, p50: 101.3, p75: 118.4 },
};

export class MockScoreApi implements ScoreApi {
  async latest(riskToken: string) {
    return SAMPLE_HISTORY[riskToken]?.[0] ?? null;
  }
  async history(riskToken: string, months: number) {
    return (SAMPLE_HISTORY[riskToken] ?? []).slice(0, months);
  }
  async benchmark(_riskToken: string, by: 'region' | 'occ') {
    const cell = SAMPLE_BENCH[by] ?? null;
    // k≥50 미만 셀은 절대 내보내지 않는다 (개발계획서 §3.5)
    return cell && cell.n >= 50 ? cell : null;
  }
}

// ---------------- 운영용 (골격) ----------------
// Score API 를 그대로 호출한다. 인증 헤더는 Auth Service 가 발급한 내부 서비스 토큰 + risk_token 위임.
export class HttpScoreApi implements ScoreApi {
  constructor(private baseUrl: string, private serviceToken: string) {}

  private async get<T>(path: string, riskToken: string): Promise<T | null> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        authorization: `Bearer ${this.serviceToken}`,
        'x-risk-token': riskToken, // 서버 측 IDOR 검증: authenticated_token == resource.risk_token
      },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`score_api_error:${res.status}`); // 내부 정보는 AI에 노출하지 않음
    return (await res.json()) as T;
  }
  latest(rt: string) {
    return this.get<ScoreRun>('/v1/scores/latest', rt);
  }
  async history(rt: string, months: number) {
    return (await this.get<ScoreRun[]>(`/v1/scores/history?months=${months}`, rt)) ?? [];
  }
  benchmark(rt: string, by: 'region' | 'occ') {
    return this.get<BenchmarkCell>(`/v1/benchmark?by=${by}`, rt);
  }
}
