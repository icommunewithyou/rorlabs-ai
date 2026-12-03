// 폰 안 AI 비서 테스트 — 실제 모델 대신 가짜 모델(Mock)로 흐름과 안전장치를 검증한다.
import assert from 'node:assert/strict';
import { RorAgent, classify, buildFactCard, checkAnswer, type OnDeviceLlm, type LlmStatus } from '../src/index.js';

import { snap } from './fixture.js';

class MockLlm implements OnDeviceLlm {
  engine = 'apple' as const;
  calls: { i: string; p: string }[] = [];
  constructor(private status: LlmStatus, private outputs: string[]) {}
  async availability() { return this.status; }
  async generate(i: string, p: string) {
    this.calls.push({ i, p });
    return this.outputs[Math.min(this.calls.length - 1, this.outputs.length - 1)];
  }
}

let pass = 0;
const ok = (n: string) => { pass++; console.log('  ✔', n); };

// 1. 질문 분류
assert.equal(classify('내 점수 어때?'), 'score_overview');
assert.equal(classify('내 지수 어때?'), 'score_overview'); // '지수'라고 물어도 같은 길
assert.equal(classify('왜 이번 달에 떨어졌어?'), 'why_changed');
assert.equal(classify('뭐가 제일 위험해?'), 'top_factors');
assert.equal(classify('지수를 낮추려면 뭘 하면 돼?'), 'action_plan');
assert.equal(classify('또래랑 비교하면 어때?'), 'compare');
assert.equal(classify('교통 지수 알려줘'), 'module_detail');
assert.equal(classify('무슨 보험 들어야 해?'), 'out_of_scope_product');
assert.equal(classify('암보험 추천해줘'), 'out_of_scope_product');
assert.equal(classify('병원 가봐야 할까?'), 'out_of_scope_expert');
assert.equal(classify('요약해줘'), 'score_overview'); // '요약'의 '약'을 의약으로 오인하지 않음
ok('질문 분류 11가지');

// 2. 사실 카드: 필요한 것만, 짧게
const card = buildFactCard('action_plan', snap, '뭘 하면 좋아져?');
assert.ok(card.includes('3개월분 비상자금 확보') && card.includes('14만원'));
assert.ok(!card.includes('ARU-099')); // 통제 불가 요인은 행동 카드에 없음
assert.ok(card.includes('연소득의 8.9%') && card.includes('지수 100이면 연소득의 8.3%') && card.includes('낮을수록 안전')); // 내 지수를 연소득 비율로, 눈금도 연소득으로 설명
assert.ok(!card.includes('월급')); // 월급 한 달치 설명은 쓰지 않음
assert.ok(card.includes('1만 명 중 4,609위') && card.includes('가상의 성인 1만 명')); // 안전 순위는 참고값임을 밝힘
assert.ok(!/0~1000|500점|쏠림/.test(card)); // 옛 점수 눈금 흔적 없음
assert.ok(card.length < 800);
ok(`사실 카드 ${card.length}자 (연소득 기준 눈금·안전 순위 포함, 행동 카드에 통제 가능한 요인만)`);
{
  const noRank = buildFactCard('score_overview', { ...snap, safetyRank: undefined }, '내 지수 어때?');
  assert.ok(!noRank.includes('안전 순위'));
  const mod = buildFactCard('module_detail', snap, '건강 분야 알려줘');
  assert.ok(mod.includes('건강·질병 분야 지수: 34 (1년에 연소득의 2.8%) — 무거운 분야'), mod);
  ok('순위가 없으면 줄을 뺌 · 분야 지수도 연소득 비율로');
}

// 2-1. 지수가 내려간 건 좋아진 것이라고 카드가 말해준다
{
  const over = buildFactCard('score_overview', snap, '내 지수 어때?');
  assert.ok(over.includes('지수 5.3 내려감 (좋아짐)'), over);
  assert.ok(over.includes('가장 큰 위험 분야: 건강·질병 34, 재무·투자 25.4'), over);
  const worse = buildFactCard('score_overview', { ...snap, changeVsPrevMonth: 5.3 }, '내 지수 어때?');
  assert.ok(worse.includes('올라감 (나빠짐)'));
  ok('변화 방향을 글로 밝힘 (내려감 = 좋아짐) · 위험한 분야부터 나열');
}

// 2-2. 비교는 낮은 쪽이 안전 (옛 눈금과 방향이 반대)
{
  const cmp = buildFactCard('compare', snap, '또래랑 비교하면?');
  assert.ok(cmp.includes('안전한 쪽 25% 95.1') && cmp.includes('위험한 쪽 25% 118.4'), cmp);
  ok('코호트 분위를 안전/위험 쪽으로 표시');
}

// 3. 정상 답변
{
  const llm = new MockLlm('available', [
    '가장 효과가 큰 행동은 3개월분 비상자금 확보예요. 이렇게 하면 1년에 약 14만원을 덜 잃을 것으로 추정돼요. 다만 지수는 추정치라서 85.7~131.7 사이일 수 있어요.',
  ]);
  const r = await new RorAgent(llm).ask('지수를 낮추려면 뭘 하면 돼?', snap);
  assert.ok(r.kind === 'answer' && r.mode === 'prompt');
  assert.ok(llm.calls[0].p.includes('[사실 카드]'));
  ok('정상 답변 통과 → 사용자에게 표시');
}

// 4. 숫자 지어내기 → 재시도 → 통과
{
  const llm = new MockLlm('available', [
    '비상자금을 확보하면 1년에 약 80만원을 덜 잃어요.', // 80은 카드에 없음
    '3개월분 비상자금을 확보하면 1년에 약 14만원을 덜 잃을 것으로 추정돼요.',
  ]);
  const r = await new RorAgent(llm).ask('어떻게 하면 지수를 낮출 수 있어?', snap);
  assert.equal(r.kind, 'answer');
  assert.equal(llm.calls.length, 2);
  assert.ok(llm.calls[1].p.includes('invented_numbers'));
  ok('지어낸 숫자(80) 차단 → 재시도 후 통과');
}

// 5. 상품 권유 두 번 → 계산 결과만 표시
{
  const llm = new MockLlm('available', ['실손보험에 가입하세요.', '종신보험 가입을 추천드려요.']);
  const r = await new RorAgent(llm).ask('뭐가 제일 위험해?', snap);
  assert.equal(r.kind, 'facts');
  assert.ok(r.kind === 'facts' && r.reason === 'product_push' && r.text.includes('시장 급락'));
  ok('상품 권유 답변 2회 차단 → 계산 결과 그대로 표시');
}

// 6. 경계 질문은 AI에 보내지도 않음
{
  const llm = new MockLlm('available', ['...']);
  const r = await new RorAgent(llm).ask('무슨 보험 들어야 해?', snap);
  assert.equal(r.kind, 'boundary');
  assert.equal(llm.calls.length, 0);
  ok('보험 추천 질문 → AI 호출 없이 정해진 안내');
}

// 7. 기기 미지원 → "내 AI에 연결하기" 안내
for (const st of ['unsupported_device', 'disabled', 'unsupported_language'] as LlmStatus[]) {
  const r = await new RorAgent(new MockLlm(st, [''])).ask('내 점수 어때?', snap);
  assert.equal(r.kind, 'unavailable');
  assert.ok(r.kind === 'unavailable' && r.suggest === 'connect_my_ai' && r.text.includes('RoR Labs 연결하기'));
}
ok('미지원 기기 3가지 → ①(내 AI에 연결하기)로 안내');

// 8. 대화 기억: 최근 2턴만
{
  const llm = new MockLlm('available', ['종합 위험 지수는 106.2예요.']);
  const agent = new RorAgent(llm);
  for (const q of ['내 지수 어때?', '요약해줘', '상태 알려줘', '지수 다시 알려줘']) await agent.ask(q, snap);
  const last = llm.calls.at(-1)!.p;
  assert.ok(last.includes('사용자: 요약해줘') && last.includes('사용자: 상태 알려줘') && !last.includes('사용자: 내 지수 어때?'));
  ok('대화 기억은 최근 2턴만 (메모리 안에서만)');
}

// 9. 가드 단위
assert.equal(checkAnswer('종합 위험 지수는 106.2예요.', card).ok, true); // 카드에 있는 숫자
assert.equal(checkAnswer('종합 위험 지수는 777이에요.', card).ok, false); // 카드에 없는 숫자
assert.equal(checkAnswer('지수 100이면 연소득의 8.3%예요.', card).ok, true); // 눈금 설명 숫자는 카드에 있음
assert.equal(checkAnswer('1년에 연소득의 8.9%를 잃을 수 있어요. 안전 순위는 4,609위예요.', card).ok, true);
assert.equal(checkAnswer('1년에 연소득의 12.5%를 잃어요.', card).ok, false); // 카드에 없는 비율은 차단
assert.equal(checkAnswer('기준 코호트 중앙은 500점이에요.', card).ok, false); // 옛 눈금 숫자는 더 이상 통과하지 않음
assert.equal(checkAnswer('이건 완전 익명이라 안전해요.', card).ok, false); // C-14 금지 표현
ok('가드: 카드 기준 숫자 검사 동작 (100 허용, 옛 500 차단)');

console.log(`\n통과 ${pass}건`);
