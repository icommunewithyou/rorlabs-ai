// RoR Labs MCP 서버 — 도구 정의
// ------------------------------------------------------------
// 사용자가 자기 Claude/ChatGPT 앱에 "RoR Labs 커넥터"를 추가하면,
// 그 AI가 아래 도구를 불러 사용자 본인의 위험 지수를 읽고 말로 설명한다.
// AI 모델 비용은 사용자의 AI 구독에서 나간다 → RoR Labs 모델 비용 0원.
//
// 원칙
//  - 모든 도구는 읽기 전용 (readOnlyHint). 쓰기 도구는 법률·보안 검토 후 추가.
//  - Score API 가 주는 것 이상은 줄 수 없다 (지수·요인 코드·구간·코호트 통계).
//  - 응답은 guard.toolResult() 를 거쳐 금지 필드 검사 + 고지 문구가 붙는다.
//  - 눈금은 위험 지수다(엔진 3.0.0). 낮을수록 안전하고, 분야 지수를 다 더하면 종합 지수가 된다.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ScoreApi, ScoreRun } from './scoreApi.js';
import { ARU, MODULES, MODULE_HEAVY_INDEX, RANK_BASIS, aruName, gradeOf, safetyRank, yearlyLossSharePct } from './catalog.js';
import { toolResult, toolError } from './guard.js';

export const SCALE_NOTE =
  '지수를 12로 나누면 1년에 연소득의 몇 %를 잃는지가 된다. 지수 100 = 연소득의 8.3%. 낮을수록 안전하고 상한은 없다.';

export const SERVER_INSTRUCTIONS = `
당신은 RoR Labs 개인 위험 지수를 설명하는 도우미입니다.
- ${SCALE_NOTE} 이 기준선은 이용자 본인의 소득으로 정해지므로 다른 사람이 어떻든 움직이지 않습니다.
- 점수가 아니라 지수입니다. "높을수록 안전"이라고 말하지 마세요. 지수가 내려가면 좋아진 것입니다.
- change_vs_prev_month 가 음수면 지수가 내려갔다는 뜻이고, 이는 좋아진 것입니다.
- yearly_loss_share_pct 는 1년 예상 손해가 연소득에서 차지하는 비율(%)입니다. 이용자에게는 "1년에 연소득의 8.9%를 잃을 수 있는 수준"처럼 이 값으로 설명하세요. 소득 금액 자체는 서버에 없습니다.
- safety_rank 는 공개 통계로 만든 가상의 성인 1만 명 중 몇 번째로 안전한지(1위가 가장 안전)입니다. 실제 사용자 순위가 아니라 참고값이라고 함께 말하세요.
- 분야별 지수(modules)는 다 더하면 종합 지수가 됩니다. 그래서 "어느 분야가 몇 %를 차지한다"를 바로 말할 수 있습니다.
- 지수에는 항상 오차 범위(index_band_95)가 있습니다. 1점 차이에 의미를 두지 마세요.
- 특정 보험상품·금융상품·회사를 추천하거나 가입을 권하지 마세요. 일반적인 행동 가이드만 전하세요.
- 금액 단위 상세(1년 예상 손해액 등)는 서버에 없습니다. 궁금해하면 RoR Labs 앱의 상세 화면을 안내하세요.
- 의료·법률·투자 판단이 필요한 질문은 해당 전문가 상담을 권하세요.
`.trim();

// 인증된 요청에서 risk_token 을 꺼내는 함수 (index.ts 에서 주입)
export type TokenResolver = (extra: unknown) => string | null;

const r1 = (x: number) => Math.round(x * 10) / 10;

/** 분야별 지수 + 그 분야가 종합 지수에서 차지하는 비중 */
function moduleView(latest: ScoreRun) {
  return latest.modules.map((m) => ({
    module_id: m.module_id,
    module_name: MODULES[m.module_id],
    index: m.index_module,
    share_pct: latest.index_total > 0 ? r1((m.index_module / latest.index_total) * 100) : 0,
    yearly_loss_share_pct: yearlyLossSharePct(m.index_module), // 이 분야만의 손해가 연소득에서 차지하는 비율
    heavy: m.index_module >= MODULE_HEAVY_INDEX, // 분야 지수 15 이상 = 이 분야만으로 연소득의 1.25% 이상
  }));
}

export function buildServer(api: ScoreApi, resolveToken: TokenResolver): McpServer {
  const server = new McpServer(
    { name: 'rorlabs', version: '0.2.0' },
    { instructions: SERVER_INSTRUCTIONS },
  );

  const readOnly = { readOnlyHint: true, openWorldHint: false } as const;

  const needToken = (extra: unknown) => {
    const t = resolveToken(extra);
    if (!t) throw new Error('unauthenticated');
    return t;
  };

  // ① 최신 지수
  server.registerTool(
    'get_my_risk_index',
    {
      title: '내 위험 지수 보기',
      description:
        '사용자의 최신 위험 지수(지수 ÷ 12 = 1년에 잃는 연소득 비율 %, 100 = 연소득의 8.3%, 낮을수록 안전), 연소득 대비 손해율, 등급, 오차 범위, 가상 성인 1만 명 중 안전 순위(참고), 전월 대비 변화, 9개 분야별 지수를 돌려준다. 분야별 지수를 다 더하면 종합 지수가 된다.',
      inputSchema: {},
      annotations: readOnly,
    },
    async (_args, extra) => {
      const rt = needToken(extra);
      const [latest, prev] = await api.history(rt, 2);
      if (!latest) return toolError('아직 계산된 지수가 없습니다. RoR Labs 앱에서 먼저 계산해 주세요.');
      const change = prev ? r1(latest.index_total - prev.index_total) : null;
      const g = gradeOf(latest.index_total);
      return toolResult({
        month: latest.run_month,
        scale: SCALE_NOTE,
        index_total: latest.index_total,
        yearly_loss_share_pct: yearlyLossSharePct(latest.index_total), // 1년 손해 ÷ 연소득 (%)
        index_band_95: latest.index_band_95,
        grade: g.grade,
        grade_label: g.label,
        safety_rank: { rank: safetyRank(latest.index_total), out_of: 10000, basis: RANK_BASIS }, // 1위가 가장 안전
        change_vs_prev_month: change, // 음수 = 지수가 내려감 = 좋아짐
        data_completeness: latest.data_completeness,
        modules: moduleView(latest),
        versions: latest.versions,
      });
    },
  );

  // ② 상위 위험 요인
  server.registerTool(
    'get_top_risk_factors',
    {
      title: '내 지수를 끌어올리는 요인',
      description:
        '지수에 가장 크게 기여한 위험 요인(ARU) 순위를 돌려준다. 비중은 구간(예: 5-10%)으로만 제공되고, 본인이 통제 가능한 요인인지 표시한다.',
      inputSchema: {},
      annotations: readOnly,
    },
    async (_args, extra) => {
      const latest = await api.latest(needToken(extra));
      if (!latest) return toolError('아직 계산된 지수가 없습니다.');
      return toolResult({
        month: latest.run_month,
        factors: latest.factors.map((f) => ({
          rank: f.rank,
          aru_code: f.aru_code,
          aru_name: aruName(f.aru_code),
          module_name: MODULES[ARU[f.aru_code]?.module_id ?? 0] ?? '미상',
          share: f.share_bucket,
          controllable: f.controllable,
        })),
      });
    },
  );

  // ③ 지수 이력
  server.registerTool(
    'get_index_history',
    {
      title: '지수 변화 추이',
      description:
        '최근 N개월(1~24) 위험 지수와 오차 범위 이력을 돌려준다. 지수가 내려간 달이 좋아진 달이다.',
      inputSchema: { months: z.number().int().min(1).max(24).default(12) },
      annotations: readOnly,
    },
    async ({ months }, extra) => {
      const runs = await api.history(needToken(extra), months);
      return toolResult({
        scale: SCALE_NOTE,
        history: runs.map((r) => ({
          month: r.run_month,
          index_total: r.index_total,
          yearly_loss_share_pct: yearlyLossSharePct(r.index_total),
          index_band_95: r.index_band_95,
          grade: gradeOf(r.index_total).grade,
          model_version: r.versions.model, // 모델이 바뀌면 지수 비교에 주의
        })),
      });
    },
  );

  // ④ 비슷한 사람들과 비교 (참고용 — 지수 자체는 남과 무관하게 정해진다)
  server.registerTool(
    'compare_with_peers',
    {
      title: '비슷한 사람들과 비교 (참고)',
      description:
        '같은 지역(region) 또는 같은 직종(occ) · 연령대 사람들의 지수 분포(25/50/75 분위)와 비교한다. 표본 50명 이상인 집단만 제공된다. 지수는 낮은 쪽이 안전하므로 p25 가 안전한 쪽 경계다. 이 비교는 참고일 뿐이고, 본인 지수의 의미는 연소득 기준선 하나로 이미 정해져 있다.',
      inputSchema: { by: z.enum(['region', 'occ']).default('region') },
      annotations: readOnly,
    },
    async ({ by }, extra) => {
      const rt = needToken(extra);
      const [latest, cell] = await Promise.all([api.latest(rt), api.benchmark(rt, by)]);
      if (!latest) return toolError('아직 계산된 지수가 없습니다.');
      if (!cell) return toolError('비교할 수 있을 만큼 큰 집단(50명 이상)이 아직 없습니다.');
      const i = latest.index_total;
      const pos =
        i <= cell.p25 ? '안전한 쪽 25% 이내'
        : i <= cell.p50 ? '중앙보다 안전한 쪽'
        : i <= cell.p75 ? '중앙보다 위험한 쪽'
        : '위험한 쪽 25% 이내';
      return toolResult({
        scale: SCALE_NOTE,
        group: cell.cell_label,
        group_size: cell.n,
        group_quartiles: { p25: cell.p25, p50: cell.p50, p75: cell.p75 }, // 낮을수록 안전
        my_index: i,
        my_position: pos,
        my_safety_rank: { rank: safetyRank(i), out_of: 10000, basis: RANK_BASIS },
      });
    },
  );

  // ⑤ 행동 가이드 (공개 카탈로그)
  server.registerTool(
    'get_action_guide',
    {
      title: '위험 요인별 행동 가이드',
      description:
        '위험 요인 코드(예: ARU-079)에 대한 일반 행동 가이드를 돌려준다. 개인 맞춤 금액·효과는 앱에서만 제공된다. 특정 상품 권유는 포함하지 않는다.',
      inputSchema: { aru_code: z.string().regex(/^ARU-\d{3}$/) },
      annotations: readOnly,
    },
    async ({ aru_code }) => {
      const e = ARU[aru_code];
      if (!e) return toolError(`${aru_code} 에 대한 가이드가 아직 없습니다.`);
      return toolResult({
        aru_code: e.code,
        aru_name: e.name_ko,
        module_name: MODULES[e.module_id],
        actions: e.generic_actions,
      });
    },
  );

  return server;
}
