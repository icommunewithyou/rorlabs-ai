// 갤럭시 AI 경로 테스트 — 가짜 네이티브 모듈로 기기별 흐름과 안전장치를 검증한다.
//   S26·Z Fold7 등 : Prompt API 가능 → 폰 안 AI가 답을 직접 씀 (mode 'prompt')
// 눈금은 위험 지수(지수 ÷ 12 = 1년에 잃는 연소득 비율 %, 낮을수록 안전)다.
//   S25 등         : Rewriting API만 가능 → 앱 초안을 갤럭시 AI가 다듬음 (mode 'rewrite')
import assert from 'node:assert/strict';
import {
  RorAgent, createNativeLlm, composeDraft, buildFactCard, checkAnswer, DRAFT_MAX_CHARS,
  type NativeLlmModule, type LocalRiskSnapshot, type Intent,
} from '../src/index.js';
import { snap } from './fixture.js';

let pass = 0;
const ok = (n: string) => { pass++; console.log('  ✔', n); };

type Out = string | Error;
type RwOut = Out | ((t: string) => string);

/** 가짜 갤럭시: 기종마다 Prompt API·Rewriting API 상태가 다르다 */
function fakeGalaxy(o: { maker?: string; model?: string; prompt: string; rewrite: string; gen?: Out[]; rw?: RwOut[] }) {
  const gen = o.gen ?? [''], rw: RwOut[] = o.rw ?? [(t: string) => t];
  const log = { gen: 0, rw: [] as string[] };
  const m: NativeLlmModule = {
    deviceInfo: () => ({ maker: o.maker ?? 'samsung', model: o.model ?? 'SM-S931N' }),
    availability: async () => o.prompt,
    generate: async () => {
      const x = gen[Math.min(log.gen, gen.length - 1)];
      log.gen++;
      if (x instanceof Error) throw x;
      return x;
    },
    rewriteAvailability: async () => o.rewrite,
    rewrite: async (t: string) => {
      const x = rw[Math.min(log.rw.length, rw.length - 1)];
      log.rw.push(t);
      if (x instanceof Error) throw x;
      return typeof x === 'function' ? x(t) : x;
    },
  };
  return { m, log };
}
/** 갤럭시 AI의 "친근하게" 다듬기 흉내: 숫자는 두고 말투만 바꾼다 */
const friendly = (t: string) => t.replace(/이에요\./g, '이랍니다.').replace(/예요\./g, '랍니다.');

// 1. 기기 판별
{
  const g = createNativeLlm(fakeGalaxy({ prompt: 'available', rewrite: 'available' }).m, 'android');
  assert.equal(g.engine, 'galaxy_ai');
  assert.equal(g.device?.maker, 'samsung');
  assert.ok(g.rewrite && g.rewriteAvailability);
  const px = createNativeLlm(fakeGalaxy({ maker: 'Google', model: 'Pixel 10', prompt: 'available', rewrite: 'available' }).m, 'android');
  assert.equal(px.engine, 'gemini_nano');
  const ip = createNativeLlm(fakeGalaxy({ maker: 'apple', prompt: 'available', rewrite: 'available' }).m, 'ios');
  assert.equal(ip.engine, 'apple');
  assert.equal(ip.rewrite, undefined); // iOS 에는 다듬기 경로가 없다
  ok('제조사로 AI 종류 판별 (삼성 → 갤럭시 AI, 픽셀 → Gemini Nano, 아이폰 → Apple)');
}

// 2. 갤럭시 S26: 자유 답변
{
  const { m, log } = fakeGalaxy({ model: 'SM-S942N', prompt: 'available', rewrite: 'available', gen: ['종합 위험 지수는 106.2예요. 추정 범위는 85.7~131.7이에요.'] });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('내 지수 어때?', snap);
  assert.ok(r.kind === 'answer' && r.engine === 'galaxy_ai' && r.mode === 'prompt');
  assert.equal(log.rw.length, 0);
  ok('갤럭시 S26 → 갤럭시 AI가 답을 직접 씀');
}

// 3. 갤럭시 S25: Prompt API 없음 → 초안 다듬기
{
  const { m, log } = fakeGalaxy({ model: 'SM-S931N', prompt: 'unsupported_device', rewrite: 'available', rw: [friendly] });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('지수를 낮추려면 뭘 하면 돼?', snap);
  assert.ok(r.kind === 'answer' && r.mode === 'rewrite' && r.engine === 'galaxy_ai');
  assert.equal(log.gen, 0);
  assert.ok(log.rw[0].includes('3개월분 비상자금 확보') && log.rw[0].includes('14만원'));
  assert.ok(r.kind === 'answer' && r.text.includes('14만원') && r.text !== log.rw[0]);
  ok('갤럭시 S25 → 앱 초안을 갤럭시 AI가 다듬음 (자유 답변 호출 없음)');
}

// 4. 다듬다가 숫자를 바꾸면 차단 → 계산 결과 그대로
{
  const { m } = fakeGalaxy({ prompt: 'unsupported_device', rewrite: 'available', rw: [(t) => t.replace('14만원', '40만원')] });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('어떻게 하면 지수를 낮출 수 있어?', snap);
  assert.ok(r.kind === 'facts' && r.reason === 'rewrite_invented_numbers:40');
  ok('다듬은 문장에 카드에 없는 숫자(40) → 차단, 계산 결과 표시');
}

// 5. 다듬기 오류 → 계산 결과 그대로
{
  const { m } = fakeGalaxy({ prompt: 'unsupported_device', rewrite: 'available', rw: [new Error('quota')] });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('내 지수 어때?', snap);
  assert.ok(r.kind === 'facts' && r.reason === 'rewrite_error');
  ok('다듬기 오류(배터리 할당량 등) → 계산 결과 표시');
}

// 6. 자유 답변이 두 번 실패(앱이 화면 뒤로 가서 ML Kit가 거부 등) → 다듬기로 한 번 더
{
  const { m, log } = fakeGalaxy({ prompt: 'available', rewrite: 'available', gen: [new Error('not foreground'), '실손보험에 가입하세요.'] });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('뭐가 제일 위험해?', snap);
  assert.ok(r.kind === 'answer' && r.mode === 'rewrite');
  assert.equal(log.gen, 2);
  ok('자유 답변 2회 실패 → 다듬기 경로로 답함');
}

// 7. 초안: 모든 질문 종류에서 카드에 있는 숫자만, 300자 안쪽
{
  const variants: LocalRiskSnapshot[] = [
    snap,
    { ...snap, changeVsPrevMonth: null, peer: undefined },
    { ...snap, changeVsPrevMonth: 7.5, indexTotal: 310.5, grade: 'risk+', band: [250.4, 385.2], explain: snap.explain.map((e) => ({ ...e, controllable: false })) },
  ];
  const cases: [Intent, string][] = [
    ['score_overview', '내 지수 어때?'], ['why_changed', '왜 올랐어?'], ['top_factors', '뭐가 제일 위험해?'],
    ['action_plan', '뭘 하면 좋아져?'], ['compare', '또래랑 비교하면?'], ['module_detail', '교통 지수 알려줘'], ['module_detail', '재무 지수 알려줘'],
  ];
  let n = 0;
  for (const v of variants) for (const [intent, q] of cases) {
    const d = composeDraft(intent, v, q), c = buildFactCard(intent, v, q), g = checkAnswer(d, c);
    assert.ok(g.ok, `${intent} ${q}: ${g.ok ? '' : g.reason} — ${d}`);
    assert.ok(d.length <= DRAFT_MAX_CHARS, `${intent}: ${d.length}자`);
    n++;
  }
  ok(`초안 ${n}가지 모두 카드 숫자만 사용, ${DRAFT_MAX_CHARS}자 이하`);
}

// 8. 받침에 맞는 조사
{
  assert.ok(composeDraft('score_overview', snap, '내 지수 어때?').startsWith('종합 위험 지수는 106.2예요. 1년에 연소득의 8.9%를 잃을 수 있는 수준이고, 등급은 주의예요.'));
  assert.ok(composeDraft('score_overview', snap, '내 지수 어때?').includes('안전 순위는 4,609위예요'));
  assert.ok(composeDraft('module_detail', snap, '건강 분야 알려줘').includes('1년에 연소득의 2.8% 정도 되는 손해예요'));
  assert.ok(!/월급/.test(composeDraft('score_overview', snap, '내 지수 어때?')));
  assert.ok(composeDraft('action_plan', snap, '뭘 하면 좋아져?').includes('3개월분 비상자금 확보예요.'));
  ok('초안 조사 (106.2예요 · 확보예요) · 연소득 비율과 안전 순위로 설명');

  // 방향을 글로 밝히는지 — 다듬기 모델이 숫자만 보고 뜻을 뒤집지 못하게
  assert.ok(composeDraft('score_overview', snap, '내 지수 어때?').includes('내려가서 좋아졌어요'));
  assert.ok(composeDraft('score_overview', { ...snap, changeVsPrevMonth: 5.3 }, '내 지수 어때?').includes('올라서 나빠졌어요'));
  assert.ok(composeDraft('compare', snap, '또래랑 비교하면?').includes('중앙보다 위험한 쪽이에요'));
  ok('초안이 변화·비교 방향을 글로 밝힘');
}

// 9. 갤럭시 AI가 없는 갤럭시 → 갤럭시에 맞는 안내 + 내 AI 연결
{
  const { m } = fakeGalaxy({ model: 'SM-A566N', prompt: 'unsupported_device', rewrite: 'unsupported_device' });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('내 지수 어때?', snap);
  assert.ok(r.kind === 'unavailable' && r.text.includes('갤럭시 AI(Gemini Nano)') && r.text.includes('RoR Labs 연결하기'));
  ok('미지원 갤럭시 → 갤럭시 안내 + 내 AI에 연결하기');
}

// 10. 다듬기 모델을 받을 수 있으면 그 안내를 먼저
{
  const { m } = fakeGalaxy({ prompt: 'unsupported_device', rewrite: 'downloadable' });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('내 지수 어때?', snap);
  assert.ok(r.kind === 'unavailable' && r.status === 'downloadable' && r.text.startsWith('갤럭시 AI 모델을 내려받아야'));
  ok('다듬기 모델 내려받기 필요 → 모델 받기 안내');
}

// 11. 경계 질문은 갤럭시에서도 AI에 보내지 않음
{
  const { m, log } = fakeGalaxy({ prompt: 'available', rewrite: 'available' });
  const r = await new RorAgent(createNativeLlm(m, 'android')).ask('무슨 보험 들어야 해?', snap);
  assert.ok(r.kind === 'boundary' && log.gen === 0 && log.rw.length === 0);
  ok('보험 추천 질문 → 갤럭시 AI 호출 없이 정해진 안내');
}

console.log(`\n갤럭시 통과 ${pass}건`);