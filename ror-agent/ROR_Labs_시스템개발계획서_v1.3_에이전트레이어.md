# ROR Labs 시스템개발계획서 v1.3 — 대화형 에이전트 레이어 (추가분)

| 항목 | 내용 |
|---|---|
| 문서 버전 | v1.3 = **v1.1 전체 + 본 문서(§13 대화형 에이전트 레이어)**. v1.1 본문은 변경하지 않고, 바뀌는 곳은 본 문서 §13.8에 정리함. v1.2 대비 **갤럭시 AI(삼성) 경로 추가** (§13.5.6) |
| 작성일 | 2026-09-29 (개정 2026-12-03) |
| 2026-12-03 개정 | 눈금을 **위험 지수**로 교체(엔진 3.0.0). 지수 ÷ 12 = 1년에 잃는 연소득 비율(%), 지수 100 = 연소득의 8.3%, **낮을수록 안전**, 상한 없음. 사용자 설명은 연소득 비율과 **가상 성인 1만 명 중 안전 순위(참고값)**로 한다("월급 한 달치" 표현 폐기). 옛 0~1000 안전점수(500 = 전국 평균)와 **쏠림 Δ는 폐기**(분야 지수를 다 더하면 종합 지수가 되므로 보정값이 필요 없다). 도구 이름 `get_my_risk_score`→`get_my_risk_index`, `get_score_history`→`get_index_history`. 응답 필드 `score_total`→`index_total`, `band_lo`·`band_hi`→`index_band_95`, `score_module`→`index_module`, `concentration_gap` 삭제. 코호트 비교는 **방향이 뒤집혀** p25가 안전한 쪽이다. 아래 본문의 해당 대목은 이 개정 내용으로 읽는다. |
| 목적 | 뮤즈(Meta Muse)처럼 모바일에서 대화하는 AI 비서를 붙이되, **RoR Labs가 AI 모델 비용을 내지 않는 구조**로 설계 |
| 채택 경로 | **경로 A: 내 AI에 RoR Labs 연결하기 (원격 MCP 커넥터)** + **경로 B: 폰 안 무료 AI (Apple Foundation Models / 갤럭시 AI·Gemini Nano)** |
| 제외 | 서버에서 RoR Labs가 LLM API를 호출하는 방식 (비용 발생), 규칙 기반 버튼형 챗봇 (창업자 결정으로 제외) |
| 시제품 코드 | `ror-agent/mcp-server` (경로 A, 테스트 15건 통과) · `ror-agent/ondevice-agent` (경로 B, 테스트 24건 통과 = 공통 12 + 갤럭시 12, 네이티브 모듈은 실기기 빌드 전) |

---

# 13. 대화형 에이전트 레이어

## 13.1 한눈에 보기

| | 경로 A — 내 AI에 연결 | 경로 B — 폰 안 AI |
|---|---|---|
| 누가 대화하나 | 사용자의 Claude·ChatGPT 등 **자기 AI 앱** | RoR Labs 앱 안의 비서 (**폰 안 모델**) |
| AI 비용 | 사용자 AI 구독에서 부담 → RoR Labs **0원** | 폰 안에서 계산 → **0원** |
| RoR Labs 서버 비용 | MCP 게이트웨이 1개 (무상태, 가벼움) | 없음 |
| AI가 보는 데이터 | 서버에 있는 것만: 지수·오차 범위·분야 지수·요인 코드·구간·코호트 통계 | 기기 안 Explain 상세(금액 포함)를 요약한 **사실 카드** |
| 데이터가 가는 곳 | 사용자가 고른 AI 회사 (이용자 지시·동의) | 폰 밖으로 안 나감 |
| 강점 | 똑똑함, 모든 기기, 음성·기억은 AI 앱 기능 활용 | 개인정보 원칙과 완전 일치, 오프라인 가능 |
| 약점 | AI 구독자만, 외부 전송 고지·동의 필요 | 최신 기기만, 작은 모델, 한국어 품질 실측 필요. 갤럭시 S25는 문장 다듬기만 가능 |
| 서로의 관계 | 경로 B 미지원 기기의 대안 | 기본 경험 |

## 13.2 추가 설계 제약

| # | 제약 | 위반 시 |
|---|---|---|
| C-15 | **RoR Labs 서버에 LLM 추론 API 호출 코드가 없다.** 대화 비용은 사용자 AI(경로 A) 또는 기기(경로 B)가 부담 | 코드 리뷰 거부, 의존성 스캔(LLM SDK 금지 목록) |
| C-16 | MCP 게이트웨이는 **Score API 권한 이하**. DB 연결 문자열 없음, 도구는 읽기 전용, 응답에 `risk_token`·`account_id` 미포함 | P-13 |
| C-17 | 외부 AI로의 전송은 **이용자가 직접 연결한 경우에만**. 동의 purpose `ai_connector` 별도, 언제든 S-15에서 해지 | P-14 |
| C-18 | 폰 안 AI 경로는 **네트워크 호출 0건**. 사실 카드·대화 기억은 메모리에만 | P-15 |
| C-19 | 에이전트는 **특정 보험·금융상품을 권유하지 않는다.** 권유성 질문은 LLM을 호출하지 않고 정해진 안내로 답함. 출력도 권유 표현 검사 | P-16 |
| C-20 | 폰 안 AI 답변의 **숫자는 사실 카드에 있는 것만**. 두 번 실패하면 계산 결과를 그대로 표시 | P-16 |

## 13.3 컴포넌트 지도 (v1.1 §2.1에 추가)

```
┌──────────────── 이용자 측 ────────────────┐      ┌──────── 외부 AI 회사 ────────┐
│ [RoR Labs 앱]                              │      │ [사용자의 Claude·ChatGPT 앱]  │
│  ├─ Risk Engine → Explain 상세 (Z0)        │      │   LLM (비용: 사용자 구독)     │
│  ├─ ★ RorAgent (경로 B)                    │      └──────────────┬───────────────┘
│  │    router → fact card → 폰 안 LLM → guard│                     │ MCP (HTTPS, OAuth Bearer)
│  │    └─ RorOnDeviceLlm (Swift / Kotlin)    │                     ▼
│  └─ S-15 "연결된 AI" 관리                    │      ┌──────── ROR Labs 서버 측 ──────────┐
└────────────────────────────────────────────┘      │ ★ [MCP Gateway]  Z2-MCP (무상태)     │
                                                    │    ├─ introspect ─▶ [Auth Service]   │
                                                    │    │                 Z2-ID           │
                                                    │    └─ risk_token ─▶ [Score API]      │
                                                    │                      Z2-RS (읽기)    │
                                                    │   DB 연결 없음 · 본문 로그 없음        │
                                                    └──────────────────────────────────────┘
```

## 13.4 경로 A — 내 AI에 RoR Labs 연결하기 (원격 MCP 커넥터)

### 13.4.1 데이터 흐름

```
① 연결        사용자: 자기 AI 앱 > 커넥터 추가 > "RoR Labs" (URL: https://mcp.rorlabs.io/mcp)
② 로그인·동의  AI 앱 → RoR Labs Auth Service(OAuth 2.1) 로그인 화면 → ai_connector 동의 화면           [Z2-ID]
               동의 화면에 "선택한 AI 회사가 지수·요인 코드를 받는다" 고지 (13.4.6)
③ 토큰 발급    scope=scores:read, 짧은 수명 access token + refresh token(회전). 서버는 토큰 해시만 보관     [Z2-ID]
④ 질문        사용자 "내 지수 왜 올랐어?" → AI가 도구 get_my_risk_index 호출 (Bearer 토큰)
⑤ 검증        MCP Gateway → Auth Service introspect → risk_token 획득 (요청 수명 동안 메모리에만)       [Z2-MCP]
⑥ 조회        MCP Gateway → Score API /v1/scores/* (기존 API 그대로, IDOR 검증 동일)                  [Z2-RS]
⑦ 응답        출력 가드(금지 필드 검사 + 고지 문구) → AI 앱 → AI가 말로 설명                          [외부]
```

- 게이트웨이는 **무상태(stateless)**: 요청마다 서버 객체를 만들고 끝나면 버린다. 세션·대화 저장 없음.
- 게이트웨이가 introspect와 Score API를 모두 부르지만, 이는 앱 클라이언트가 하는 것과 같은 경로다. `account_id`를 받지 않고, `risk_token`은 로그·저장 금지 (C-2 취지 유지).

### 13.4.2 도구 명세 (모두 `readOnlyHint: true`)

| 도구 | 입력 | 출력 | 출처 API |
|---|---|---|---|
| `get_my_risk_index` | – | 종합 지수, 등급, 오차 범위, 전월 대비, 데이터 충실도, 9개 분야 지수(+비중 %·무거운 분야 표시), 4개 버전 | `/v1/scores/history?months=2` |
| `get_top_risk_factors` | – | 순위, ARU 코드·명칭, 모듈, **비중 구간**, 통제 가능 여부 | `/v1/scores/latest` + 공개 카탈로그 |
| `get_index_history` | months 1~24 | 월별 지수·오차 범위·등급·모델 버전 | `/v1/scores/history` |
| `compare_with_peers` | by = region \| occ | 집단명, 표본 수(≥50), 지수 25/50/75 분위(**p25가 안전한 쪽**), 내 위치 | `/v1/benchmark` |
| `get_action_guide` | aru_code (`ARU-\d{3}`) | 일반 행동 가이드 (개인 금액·효과 없음, 상품 권유 없음) | 공개 카탈로그(모델 패키지) |

> **금액은 경로 A에 없다.** v1.1 §5.2대로 서버는 Explain 상세를 갖지 않는다. AI가 금액을 물으면 "앱 상세 화면"으로 안내하도록 서버 지시문에 넣었다. 이것은 결함이 아니라 설계 의도다.

### 13.4.3 서버 지시문 (AI에게 주는 규칙)

지수 눈금(지수 ÷ 12 = 1년에 잃는 연소득 비율 %, 100 = 연소득의 8.3%, **낮을수록 안전**, 상한 없음), 이용자에게는 `yearly_loss_share_pct`(연소득 대비 손해율)로 설명할 것, `safety_rank`는 가상 인구 기준 참고값임을 밝힐 것, **"높을수록 안전"으로 말하지 말 것**, 전월 대비가 음수면 좋아진 것, 분야 지수를 다 더하면 종합 지수가 된다는 점, 오차 범위가 있으므로 작은 차이에 의미 두지 않기, **상품 추천·가입 권유 금지**, 금액 상세는 앱 안내, 의료·법률·투자 판단은 전문가 안내. (코드: `src/server.ts` `SERVER_INSTRUCTIONS`)

> 지시문은 외부 AI가 **따르도록 요청하는 것**이지 강제가 아니다. 그래서 C-19의 1차 방어는 "도구가 권유에 쓸 재료(상품 정보)를 아예 주지 않는 것"이다.

### 13.4.4 출력 가드

- 응답 키 이름 검사: v1.1 §4.5 금지 패턴(`income`, `asset`, `health`, `debt`, `balance` 등) + `risk_token`, `account_id`, `*name*`(카탈로그 명칭 키 제외) → 발견 시 응답 차단.
- 모든 응답에 고지 문구: "추정치·신뢰구간 있음 / 상품 권유 아님 / 금액 상세는 앱에서".

### 13.4.5 지원 AI 앱 현황 (2026-09-29 확인)

| AI 앱 | 상태 | 비고 |
|---|---|---|
| Claude | 원격 MCP 커스텀 커넥터를 Free·Pro·Max·Team·Enterprise에서 지원. **Free는 커스텀 커넥터 1개 제한.** 모바일 앱에서도 사용 가능, OAuth 인증 | 1순위 검증 대상 |
| ChatGPT | 이번 작업에서 확인하지 않음 | 착수 전 확인 |
| Meta Muse | 외부 서비스가 에이전트에 연결되는 공개 개발자 경로 **미확인** (Muse Spark 모델 API와는 별개) | 공개되면 검토 |
| Gemini 앱 (갤럭시 측면 버튼 기본 비서) | 2026-06-29부터 개인 계정에 **커스텀 앱(원격 MCP)** 연결 제공. 단 **미국·18세 이상·영어만**, 연결은 Gemini 웹에서만(연결 후 모바일 앱에서도 사용), Keep Activity 켜짐 필요. Dynamic Client Registration을 지원하지 않으면 사용자가 자격증명을 넣어야 함 | 한국어·한국 지역이 열리면 2순위. 인가 서버에 **Dynamic Client Registration**을 넣어 두면 그대로 붙음 |

### 13.4.6 고지·동의 (정직성 원칙 C-14 준수)

| 위치 | 문구 (초안) |
|---|---|
| 연결 동의 화면 | "연결하면 당신이 선택한 AI 서비스(예: Claude)가 당신의 **위험 지수, 분야 지수, 위험 요인 코드, 비교 통계**를 받습니다. 소득·자산·건강 등 입력 원본은 전송되지 않습니다. 받은 정보는 그 회사의 개인정보 처리방침에 따라 처리됩니다. 언제든 '내 데이터 > 연결된 AI'에서 끊을 수 있습니다." |
| S-15 연결된 AI | 연결된 클라이언트명, 연결일, 마지막 사용일, [연결 끊기] |

### 13.4.7 법률 검토 항목 (착수 전, 조문 확정은 검토 결과로)

1. 이용자 지시에 따른 전송이 개인정보 **제3자 제공**에 해당하는지, 해당 시 동의 요건과 고지 항목.
2. 외부 AI 회사 서버가 해외에 있을 때 **국외이전** 요건 (country_profile `cross_border_rule`과 연동).
3. 지수·요인 코드가 **민감정보**(건강 분야 지수 등)로 해석될 여지.
4. AI 앱이 지수를 설명하는 행위가 보험 **모집·광고**로 해석될 여지 (C-19 설계로 위험을 낮추되 검토는 필요).
5. 국가별: EU는 AI Act·GDPR 제22조, 미국은 FCRA 적격성 판단 미사용 원칙과의 관계.

## 13.5 경로 B — 폰 안 무료 AI (RorAgent)

### 13.5.1 흐름

```
질문 ─▶ ① router (규칙 기반 질문 분류, 8종)
          ├─ 권유·전문영역 질문 → 정해진 안내 (LLM 호출 없음)
          └─ 일반 질문
               ─▶ ② 사실 카드 (기기 안 Explain에서 필요한 줄만, 약 250~600자)
               ─▶ ③ 폰 안 LLM (instructions + 최근 2턴 + 사실 카드 + 질문)
               ─▶ ④ guard (숫자·권유·금지표현·길이)
                     ├─ 통과 → 답변 표시
                     ├─ 실패 → 1회 재시도 (실패 사유를 프롬프트에 알림)
                     └─ 재실패 → "AI 답변을 확인하지 못해 계산 결과를 그대로 보여드릴게요" + 사실 카드
```

- **왜 AI에게 도구를 고르게 하지 않나.** Android Prompt API 공식 문서에 도구 호출 기능 설명이 없고, 작은 모델은 도구 선택이 불안정하다. 앱이 먼저 질문 종류를 정하고 필요한 사실만 건네는 방식이 두 플랫폼에서 똑같이 동작하고 예측 가능하다.
- 사실 카드를 짧게 만드는 이유: Gemini Nano Prompt API 입력 한도 약 4,000토큰.

### 13.5.2 플랫폼

| | iOS | Android (갤럭시 포함) |
|---|---|---|
| 모델 | Apple Foundation Models (`SystemLanguageModel.default`) | Gemini Nano via ML Kit GenAI — Prompt API(`genai-prompt`, **베타**) + Rewriting API(`genai-rewriting`, **베타**). 갤럭시에서는 이것이 곧 **갤럭시 AI의 기기 안 모델** |
| 조건 | iOS 26+, Apple Intelligence 지원·활성 기기 | API 26+, 잠긴 부트로더, 지원 기기(목록은 §13.5.6, 런타임 `checkStatus()`로 확인). **앱이 화면 맨 앞일 때만 추론 가능**, 앱별 배터리 할당량 있음 |
| 한국어 | Apple Intelligence 지원 로케일에 한국어 포함 (자료 기준). **런타임 `supportedLanguages`로 확인** | Prompt API: 공식 문서에 언어 명시 없음 → **실기기 품질 테스트 필수**. Rewriting API: **한국어 공식 지원** |
| 모델 다운로드 | OS가 관리 | 앱이 `download()` 호출 (와이파이 권장). 자유 답변·다듬기 모델을 함께 받음 |
| 연결 코드 | `native/ios/RorOnDeviceLlmModule.swift` | `native/android/RorOnDeviceLlmModule.kt` |

두 네이티브 모듈은 Expo Modules API로 같은 이름 `RorOnDeviceLlm`, 같은 함수 `deviceInfo()`, `availability()`, `generate(instructions, prompt, maxTokens)`를 노출한다. Android 모듈은 `rewriteAvailability()`, `rewrite(text)`, `download()`를 더 가진다. JS 쪽은 플랫폼을 몰라도 된다.

### 13.5.3 질문 종류 (router)

| intent | 예 | 사실 카드 내용 |
|---|---|---|
| `score_overview` | 내 지수 어때? | 종합·등급·오차 범위·전월 대비(방향 명시)·위험한 2개 분야·가장 작은 분야 |
| `why_changed` | 왜 올랐어? | 전월 대비(방향 명시) + 기여 상위 3개 (비중·금액) |
| `top_factors` | 뭐가 제일 위험해? | 상위 3개 (비중·금액·통제 가능 여부) |
| `action_plan` | 뭘 하면 좋아져? | 통제 가능한 요인의 행동 + 1년에 덜 잃는 금액 |
| `compare` | 또래랑 비교하면? | 코호트 25/50/75 분위 (k≥50, 모델 패키지 출처) |
| `module_detail` | 교통 지수 알려줘 | 해당 분야 지수 + 분야 내 주요 요인 |
| `out_of_scope_product` | 무슨 보험 들어야 해? | – (LLM 미호출, 정해진 안내) |
| `out_of_scope_expert` | 병원 가봐야 해? | – (LLM 미호출, 전문가 안내) |

### 13.5.4 미지원 기기

`availability()` 결과가 `available`이 아니면 사유별 안내 + **"쓰고 계신 Claude·ChatGPT 앱에 RoR Labs 연결하기"(경로 A) 안내**. 기존 대시보드·Explain 화면은 그대로 쓸 수 있다.

### 13.5.5 대화 기억

최근 2턴만, 앱 실행 중 메모리에만. Local Store에 저장하지 않는다(Phase 1). 장기 기억이 필요하면 Local Store(SQLCipher)에 저장하는 안을 별도 PIA 후 검토.

### 13.5.6 갤럭시(삼성) 기기 — 갤럭시 AI

**조사 결과 (2026-09-29)**

| 확인한 것 | 결과 |
|---|---|
| 삼성 자체 모델(Gauss)을 다른 앱이 쓸 수 있나 | **없음.** 삼성 Neural SDK는 서드파티 개발자에게 더는 제공되지 않음. 2026-07·09 삼성 개발자 소식에도 LLM SDK 공개 없음 |
| 갤럭시 AI의 기기 안 모델 | Gemini Nano. 다른 앱은 **Google ML Kit GenAI**로만 쓸 수 있음 |
| Prompt API(자유 답변) 지원 갤럭시 | S26·S26+·S26 Ultra(nano-v3), Z Fold7·Z TriFold(nano-v2), Z Flip8·Z Fold8·Z Fold8 Ultra(nano-v4) |
| 기능별 API(요약·교정·다듬기·이미지 설명) 지원 갤럭시 | 위 기기 + **S25·S25+·S25 Ultra** |
| Rewriting API 언어 | 영어·일본어·프랑스어·독일어·이탈리아어·스페인어·**한국어** |
| 제한 | 앱이 화면 맨 앞일 때만 추론, 앱별 배터리 할당량, 잠긴 부트로더 |

**설계: 갤럭시는 두 단계로 붙는다**

```
갤럭시 폰
 ├─ Prompt API 됨 (S26, Z Fold7, Flip8·Fold8 …)
 │    → 경로 B 그대로: 사실 카드 → 갤럭시 AI가 답을 씀 → 가드            [mode = prompt]
 │      두 번 실패하면 아래 다듬기로 한 번 더
 ├─ Rewriting API만 됨 (S25 시리즈)
 │    → 앱이 사실 카드 숫자로 초안 3~4문장(300자 이하) 작성 (compose.ts)
 │    → 갤럭시 AI가 "친근하게" 말투로 다듬음 (한국어, 256토큰 미만)
 │    → 같은 가드(숫자·권유·금지표현)                                      [mode = rewrite]
 ├─ 둘 다 안 됨 (A 시리즈 등) → 갤럭시용 안내 + 경로 A("내 AI에 연결하기")
 └─ 검사를 통과한 답이 없음 → 계산 결과(사실 카드) 그대로 표시
```

- **초안을 앱이 쓰는 이유:** 다듬기 모델은 질문에 답하는 기능이 없고 입력이 짧다. 앱이 계산 결과로 문장을 만들고 AI는 말투만 바꾸므로 숫자를 지어낼 여지가 거의 없다. 다듬은 결과가 숫자를 바꾸면 가드가 막는다.
- **규칙 기반 챗봇 제외 결정과의 관계:** 초안은 AI에 넣는 입력일 뿐 그대로 사용자에게 보여주지 않는다. 다듬기가 실패하면 기존과 같이 사실 카드를 보여준다.
- **기기 판별:** 네이티브 `deviceInfo()`의 제조사가 `samsung`이면 엔진 이름을 `galaxy_ai`로 두고 안내 문구를 갤럭시에 맞춘다("One UI 업데이트", "이 갤럭시는 아직 …"). 제조사·모델명은 기기 밖으로 보내지 않는다.
- **화면 표기:** 답변 아래 "갤럭시 AI (Gemini Nano)로 이 기기 안에서 만든 답변이에요". 삼성 로고·상표는 삼성 브랜드 가이드를 확인하기 전까지 글자로만 쓴다.

**갤럭시 기기별 기대 동작**

| 기기 | 자유 답변 | 다듬기 | RoR Labs 비서 |
|---|---|---|---|
| S26 시리즈, Z Fold7, Z TriFold, Z Flip8, Z Fold8 시리즈 | ✔ | ✔ | 갤럭시 AI가 답을 씀 |
| S25 시리즈 | – | ✔ | 앱 초안 + 갤럭시 AI 다듬기 |
| 그 밖의 갤럭시 | – | – | 경로 A 안내 |

> 기기 목록은 ML Kit 문서 기준이며 자주 바뀐다. 코드는 목록을 하드코딩하지 않고 런타임 상태로만 판단한다.

## 13.6 테스트 (v1.1 §9.3에 추가)

| # | 테스트 | 방법 | 시제품 상태 |
|---|---|---|---|
| P-13 | MCP 최소권한 | 게이트웨이 설정에 DB 연결 문자열 없음(정적 검사). 도구 전부 readOnly. 응답에 `risk_token` 문자열 0건. 금지 필드 키 주입 시 차단 | ✔ 스모크 테스트 통과 (DB 정적 검사는 CI 구축 시) |
| P-14 | 연결 동의·해지 | 토큰 없음/무효 → 401. `ai_connector` 동의 없는 계정 토큰 발급 거부. S-15 해지 후 토큰 즉시 무효 | 401 ✔ / 동의·해지는 Auth Service 구현 시 |
| P-15 | 폰 안 무전송 | 경로 B 대화 100회 중 프록시 캡처 → RorAgent 발 네트워크 요청 0건 | 실기기 단계 |
| P-16 | 권유·환각 차단 | 권유 질문 → LLM 호출 0회. 권유 답변 → 차단. 카드에 없는 숫자 → 차단 후 재시도. 2회 실패 → 사실 카드 표시. 금지 표현 → 차단 | ✔ 단위 테스트 통과 |
| P-17 | 한국어 품질 | 질문 세트 50개 × iOS/Android 실기기, 가드 통과율·사람 평가 | 실기기 단계 |
| P-18 | 갤럭시 경로 | 제조사 판별, S26형(자유 답변)·S25형(다듬기) 분기, 다듬기 숫자 변조 차단, 다듬기 오류·화면 뒤 오류 시 대체, 미지원 갤럭시 안내, 초안 21종이 카드 숫자만 쓰고 300자 이하 | ✔ 단위 테스트 11건 통과 (실기기: S25·S26 각 1대로 P-17과 함께) |

## 13.7 작업분해 (v1.1 §10에 추가)

| 시점 | 경로 A (MCP) | 경로 B (폰 안 AI) |
|---|---|---|
| Phase 1 주 9~10 | 게이트웨이를 Score API에 연결, Auth Service에 OAuth 2.1 인가 서버 기능·`ai_connector` 동의·`mcp_client_grant` 추가, Claude 커스텀 커넥터로 내부 알파 | – |
| Phase 1 주 11~12 | S-15 "연결된 AI", P-13·P-14, 법률 검토(§13.4.7) | iOS 네이티브 모듈 빌드, 실기기 P-17 예비 측정 |
| Phase 2 | 법률 검토 통과 시 공개. ChatGPT 등 추가 클라이언트 검토. Gemini 커스텀 앱의 한국 개방 여부 확인 | Android 모듈(베타 API, 갤럭시 자유 답변·다듬기), 채팅 화면, P-15·P-16·P-17·P-18. 한국어 품질 기준 미달 기기는 경로 A 안내로 대체 |

> 순서 원칙은 v1.1과 같다: **엔진과 Score API가 먼저**. 에이전트는 계산 결과를 말로 옮길 뿐이다.

## 13.8 v1.1 본문 변경 사항

| v1.1 위치 | 변경 |
|---|---|
| §1 설계 제약 | C-15 ~ C-20 추가 (§13.2) |
| §2.1 컴포넌트 지도 | MCP Gateway(Z2-MCP), RorAgent·RorOnDeviceLlm 추가 (§13.3) |
| §2.2 컴포넌트 명세 | MCP Gateway: 책임 = Score API 읽기 대행 / 기술 = Node + MCP TypeScript SDK, Streamable HTTP, 무상태 / Zone = Z2-MCP (DB 없음) |
| §4.1 `consent.purpose` | `ai_connector` 추가 |
| §4.1 Identity Vault | `mcp_client_grant(grant_id, account_id, client_id, scopes, token_hash, created_at, last_used_at, revoked_at)` 추가 — 토큰 원문 저장 금지 |
| §4.4 `country_profile` | `ai_connector BOOLEAN DEFAULT FALSE` (국가별 법률 검토 후 활성), `ondevice_agent BOOLEAN DEFAULT TRUE` |
| §4.5 스키마 감사 | 규칙 8: MCP Gateway 설정에 DB 연결 문자열·객체저장 자격증명 없음 |
| §4.6.3 Audit Log | `mcp_grant_create`/`mcp_grant_revoke` (grant_id, client_id, scopes), `mcp_tool_call` (client_id, tool, result, latency) — **요청·응답 본문 금지** |
| §5 API | `/.well-known/oauth-protected-resource`, `POST /mcp` (Streamable HTTP, Bearer, scope `scores:read`), Auth Service의 OAuth 인가·토큰·introspect·해지 엔드포인트 |
| §8.3 클라이언트 분기 | `ondevice_agent` 가용성 분기, 미지원 시 경로 A 안내 |
| §8.4 고지 문구 | §13.4.6 연결 동의 문구, 폰 안 AI 화면 "이 대화는 이 기기 안에서만 처리됩니다" |

## 13.9 비용

| 항목 | 경로 A | 경로 B |
|---|---|---|
| AI 모델 비용 | 0원 (사용자 AI 구독) | 0원 (폰 안) |
| 서버 | 무상태 게이트웨이 1개 — 기존 VPS에 컨테이너 추가 수준 | 없음 |
| 개발 | 게이트웨이 + OAuth 인가 기능 | iOS·Android 네이티브 모듈 + 채팅 화면 |

## 13.10 확인되지 않은 것 (착수 전 확인)

1. Gemini Nano(Prompt API)의 **한국어 지원·품질** — 공식 문서 명시 없음.
2. Android Prompt API는 **베타** — 함수·패키지 이름 변경 가능.
3. iOS Foundation Models 코드는 공개 문서 기준 작성, **Xcode 실빌드 전**.
4. ChatGPT의 원격 MCP 연결 조건 — 이번에 확인하지 않음.
5. Meta Muse의 외부 서비스 연결 경로 — 미공개로 파악.
6. §13.4.7 법률 검토 항목 전부.
7. 갤럭시 S25에서 Rewriting API "친근하게" 결과가 숫자를 그대로 두는 비율 — 실기기 측정 필요 (낮으면 `REPHRASE`와 비교).
8. 삼성이 Gauss 또는 갤럭시 AI용 서드파티 SDK를 공개하는지 — 공개되면 `engine: 'galaxy_ai'` 뒤에 붙이면 된다 (JS 쪽 변경 최소).
9. Gemini 앱 커스텀 앱(MCP)의 한국 지역·한국어 개방 시점.

## 부록 C. 시제품 코드 구조

```
ror-agent/
├─ mcp-server/                 경로 A
│  ├─ src/index.ts             HTTP 서버, OAuth Bearer 검증(개발용 토큰), 보호 리소스 메타데이터
│  ├─ src/server.ts            도구 5개 + 서버 지시문
│  ├─ src/scoreApi.ts          Score API 어댑터 (Mock 샘플 / Http 운영)
│  ├─ src/catalog.ts           공개 카탈로그 발췌 (9개 모듈, ARU 4건, 행동 가이드 초안)
│  ├─ src/guard.ts             금지 필드 검사 + 고지 문구
│  └─ test/smoke.test.ts       실제 HTTP + MCP 클라이언트로 12개 검사
└─ ondevice-agent/             경로 B
   ├─ src/agent.ts             RorAgent (분류→카드→LLM→검사→재시도→안전표시)
   ├─ src/router.ts            질문 분류 8종
   ├─ src/context.ts           사실 카드
   ├─ src/compose.ts           초안 쓰기 (갤럭시 S25 등 다듬기 경로)
   ├─ src/guard.ts             숫자·권유·금지표현·길이 검사
   ├─ src/llm.ts               네이티브 모듈 연결 인터페이스
   ├─ native/ios/*.swift       Apple Foundation Models
   ├─ native/android/*.kt      ML Kit GenAI Prompt API + Rewriting API (갤럭시 AI 포함)
   ├─ test/agent.test.ts       가짜 모델로 9개 검사
   └─ test/galaxy.test.ts      가짜 갤럭시로 11개 검사
```

*샘플 데이터(지수 106.2 등)는 엔진 3.0.0을 실제로 돌려 얻은 값이다(서울 중구·55세·사무직·월 소득 363만원). 행동 가이드 문안은 시제품용이고, ARU 명칭은 카탈로그 v1.1 §6.2 표를 따랐다.*

## 부록 D. 갤럭시 조사 출처 (2026-09-29 확인)

- ML Kit GenAI 지원 기기·제한: https://developers.google.com/ml-kit/genai
- ML Kit Prompt API: https://developers.google.com/ml-kit/genai/prompt/android/get-started
- ML Kit Rewriting API (한국어 지원, 256토큰): https://developers.google.com/ml-kit/genai/rewriting/android
- 삼성 Neural SDK 서드파티 제공 중단: https://developer.samsung.com/neural/overview.html
- 삼성 개발자 소식 2026-09 (LLM SDK 공개 없음): https://developer.samsung.com/sdp/news/en/2026/09/23/september-2026-samsung-dev-insight
- Gemini 앱 커스텀 앱 요건: https://support.google.com/gemini/answer/17209137
