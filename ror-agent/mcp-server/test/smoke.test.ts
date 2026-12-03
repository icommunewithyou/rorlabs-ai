// 스모크 테스트: 실제 HTTP 서버를 띄우고 MCP 클라이언트로 도구를 호출한다.
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createApp } from '../src/index.js';
import { assertNoForbiddenFields, ForbiddenFieldError } from '../src/guard.js';
import { gradeOf } from '../src/catalog.js';

const PORT = 18787;
const http = createApp().listen(PORT);
const url = new URL(`http://localhost:${PORT}/mcp`);

async function connect(token?: string) {
  const client = new Client({ name: 'smoke', version: '0' });
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
  });
  await client.connect(transport);
  return client;
}
const text = (r: any) => JSON.parse(r.content[0].text);
let pass = 0;
const ok = (name: string) => { pass++; console.log('  ✔', name); };

try {
  // 1. 인증 없으면 거부
  await assert.rejects(connect());
  ok('토큰 없으면 연결 거부 (401)');
  await assert.rejects(connect('wrong-token'));
  ok('잘못된 토큰 거부');

  const c = await connect('dev-token-0001');
  ok('개발 토큰으로 연결');

  // 2. 도구 목록
  const { tools } = await c.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['compare_with_peers', 'get_action_guide', 'get_index_history', 'get_my_risk_index', 'get_top_risk_factors']);
  assert.ok(tools.every((t) => t.annotations?.readOnlyHint === true));
  ok('도구 5개, 모두 읽기 전용');

  // 3. 지수 — 눈금은 절대 지수(지수 ÷ 12 = 연소득 대비 1년 손해율, 낮을수록 안전)
  const s = text(await c.callTool({ name: 'get_my_risk_index', arguments: {} }));
  assert.equal(s.index_total, 106.2);
  assert.deepEqual(s.index_band_95, [85.7, 131.7]);
  assert.equal(s.grade, 'watch');
  assert.equal(s.grade_label, '주의');
  assert.equal(s.change_vs_prev_month, -5.3); // 지수가 내려감 = 좋아짐
  assert.equal(s.modules.length, 9);
  assert.ok(s.notice.includes('권유하지 않습니다'));
  assert.ok(s.scale.includes('연소득의 8.3%') && !s.scale.includes('월급'));
  assert.equal(s.yearly_loss_share_pct, 8.9); // 106.2 / 12
  assert.deepEqual([s.safety_rank.rank, s.safety_rank.out_of], [4609, 10000]);
  assert.ok(s.safety_rank.basis.includes('실제 사용자 순위 아님'));
  assert.equal(s.modules[0].yearly_loss_share_pct, 2.8); // 건강·질병 34 / 12
  assert.ok(!JSON.stringify(s).includes('score_total'), '옛 0~1000 점수 필드가 남아 있음');
  ok(`지수 ${s.index_total} ${s.grade_label} = 연소득의 ${s.yearly_loss_share_pct}% · 안전 순위 ${s.safety_rank.rank}/1만 (전월 대비 ${s.change_vs_prev_month}), 분야 9개, 고지 문구 포함`);

  // 3-1. 분야 지수를 다 더하면 종합 지수와 같다 → "쏠림 Δ" 같은 보정값이 필요 없다
  const sum = s.modules.reduce((a: number, m: any) => a + m.index, 0);
  assert.ok(Math.abs(sum - s.index_total) < 0.05, `분야 합 ${sum} ≠ 종합 ${s.index_total}`);
  assert.ok(!JSON.stringify(s).includes('concentration_gap'));
  ok(`분야 지수 합 ${Math.round(sum * 10) / 10} = 종합 지수 ${s.index_total} (쏠림 보정값 없음)`);

  // 3-2. 큰 분야는 heavy, 비중 합은 100%
  const heavy = s.modules.filter((m: any) => m.heavy).map((m: any) => m.module_name);
  assert.deepEqual(heavy, ['건강·질병', '재무·투자', '범죄·보안']);
  const shareSum = s.modules.reduce((a: number, m: any) => a + m.share_pct, 0);
  assert.ok(Math.abs(shareSum - 100) < 0.5, `비중 합 ${shareSum}%`);
  ok(`무거운 분야: ${heavy.join(', ')} · 비중 합 ${Math.round(shareSum)}%`);

  // 3-3. 등급 경계
  assert.equal(gradeOf(49.9).grade, 'safe+');
  assert.equal(gradeOf(100).grade, 'watch');
  assert.equal(gradeOf(99.9).grade, 'ok');
  assert.equal(gradeOf(4000).grade, 'risk+'); // 상한이 없다
  ok('등급 경계 (50/75/100/150/300, 상한 없음)');

  const f = text(await c.callTool({ name: 'get_top_risk_factors', arguments: {} }));
  assert.equal(f.factors[0].aru_code, 'ARU-069');
  ok(`상위 요인 1위: ${f.factors[0].aru_name}`);

  const h = text(await c.callTool({ name: 'get_index_history', arguments: { months: 3 } }));
  assert.equal(h.history.length, 3);
  assert.deepEqual(h.history.map((x: any) => x.index_total), [106.2, 111.5, 102.3]);
  ok('이력 3개월 (지수 106.2 ← 111.5 ← 102.3)');

  // 비교 방향이 뒤집혔는지: 지수가 낮은 쪽이 안전하다
  const b = text(await c.callTool({ name: 'compare_with_peers', arguments: { by: 'occ' } }));
  assert.ok(b.group_size >= 50);
  assert.equal(b.my_index, 106.2);
  assert.ok(b.group_quartiles.p25 < b.group_quartiles.p75);
  assert.equal(b.my_position, '중앙보다 위험한 쪽'); // 106.2 > 중앙 101.3, ≤ 118.4
  ok(`비교: ${b.group} → ${b.my_position} (중앙 ${b.group_quartiles.p50})`);

  const a = text(await c.callTool({ name: 'get_action_guide', arguments: { aru_code: 'ARU-079' } }));
  assert.ok(a.actions.length > 0);
  ok('행동 가이드 반환');

  const bad = await c.callTool({ name: 'get_action_guide', arguments: { aru_code: 'DROP TABLE' } });
  assert.equal(bad.isError, true);
  ok('잘못된 입력은 오류 처리');

  // 4. 응답 전체에 식별자·원값이 없는지
  const all = JSON.stringify([s, f, h, b, a]);
  assert.ok(!all.includes('rt-sample-0001'));
  ok('risk_token 이 AI 응답에 노출되지 않음');

  // 5. 가드 단위 테스트
  assert.throws(() => assertNoForbiddenFields({ monthly_income: 1 }), ForbiddenFieldError);
  assert.throws(() => assertNoForbiddenFields({ a: [{ risk_token: 'x' }] }), ForbiddenFieldError);
  assert.throws(() => assertNoForbiddenFields({ user_name: 'x' }), ForbiddenFieldError);
  assert.doesNotThrow(() => assertNoForbiddenFields({ aru_name: 'x', module_name: 'y' }));
  ok('금지 필드 가드 동작');

  await c.close();
  console.log(`\n통과 ${pass}건`);
} finally {
  http.close();
}
