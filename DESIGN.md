---
name: ROR Labs
description: 내 위험, 점수 하나로. 흩어진 일상의 위험을 1,000점 만점 점수 하나와 1년 예상 손해(원)로 보여주는 한국어 홈페이지
colors:
  ground: "#FAF9FE"
  surface: "#FFFFFF"
  surface-2: "#F3F1FC"
  line: "#E7E3F5"
  line-strong: "#D6D0EE"
  ink: "#120E26"
  muted: "#4A4463"
  quiet: "#5B5577"
  action: "#6B55E8"
  action-hover: "#5F48DE"
  brand: "#8A76F7"
  brand-soft: "#EEEAFE"
  accent: "#D2C4FF"
  up: "#13774A"
  down: "#C63B3B"
  soon-bg: "#FBF1DE"
  soon-ink: "#7A4E0B"
  night: "#1B1734"
  night-ink: "#F4F1FF"
  night-muted: "#B8AEEA"
  glass: "rgba(255,255,255,.80)"
  glass-line: "rgba(138,118,247,.22)"
typography:
  display:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "clamp(40px, 4vw, 58px)"
    fontWeight: 780
    lineHeight: 1.16
    letterSpacing: "-0.045em"
  numeral:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "104px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.04em"
    fontFeature: "\"tnum\""
  headline:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "clamp(30px, 3.4vw, 46px)"
    fontWeight: 750
    lineHeight: 1.18
    letterSpacing: "-0.035em"
  figure:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 780
    lineHeight: 1.1
    letterSpacing: "-0.04em"
    fontFeature: "\"tnum\""
  title:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 750
    lineHeight: 1.18
    letterSpacing: "-0.03em"
  lead:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "-0.01em"
  body:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "-0.01em"
    fontFeature: "\"ss06\""
  label:
    fontFamily: "\"Pretendard Variable\", Pretendard, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 650
    lineHeight: 1.6
    letterSpacing: "-0.01em"
rounded:
  option: "14px"
  panel: "20px"
  card: "24px"
  pill: "999px"
spacing:
  page-margin: "32px"
  page-margin-mobile: "20px"
  gutter: "24px"
  column-gap: "72px"
  section-head-gap: "56px"
  section-top: "72px"
  section-bottom: "120px"
  panel-padding: "32px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.surface}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-primary-hover:
    backgroundColor: "{colors.action-hover}"
  button-small:
    backgroundColor: "{colors.action}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  chip:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.quiet}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "5px 12px"
  chip-soon:
    backgroundColor: "{colors.soon-bg}"
    textColor: "{colors.soon-ink}"
    rounded: "{rounded.pill}"
    padding: "5px 12px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel-padding}"
  poll-option:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.option}"
    padding: "0 18px"
    height: "52px"
  share-card:
    backgroundColor: "{colors.night}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.card}"
    padding: "32px"
  nav:
    textColor: "{colors.muted}"
    height: "72px"
---

# Design System: ROR Labs

## Overview

**Creative North Star: "숫자가 먼저 오는 장부"**

이 디자인은 흔히 보는 핀테크 홈페이지 형식을 정직하게, 다만 완성도 높게 만든 것입니다. 첫 화면에서 주장보다 먼저 숫자가 보입니다. 점수(542), 오차 범위(507 ~ 577), 1년 예상 손해(₩2,800,000)가 제목 바로 아래에 놓이고, 증거는 움직이는 3D 위험 태양계와 실제 앱처럼 생긴 점수 화면이 맡습니다. 모든 숫자에는 「예시」 표시가 붙습니다.

바탕은 로고의 보라색이 아주 살짝 섞인 거의 흰색이고, 글자는 보랏빛이 도는 짙은 남색 잉크입니다. 색은 아껴 씁니다. 누를 수 있는 것과 "나" 표시만 진한 보라색을 쓰고, 행성의 알록달록한 색은 3D 장면 안에만 있습니다. 1px 가는 선으로 정보를 나누고, 패널은 20px로 둥글게, 버튼은 완전히 둥글게 만듭니다. 그림자는 부드럽고 옅습니다. 반투명 유리 효과는 글이 움직이는 장면 위에 떠 있는 곳에서만 씁니다.

글자는 Pretendard Variable 한 가지로 통일하고, 숫자는 굵고 촘촘하게(자간을 줄여) 크게 씁니다. 큰 그라디언트 배너와 같은 크기의 아이콘 카드 줄은 쓰지 않습니다.

**Key Characteristics:**
- 숫자가 먼저, 그다음 이유, 마지막에 할 일 하나.
- 거의 흰 보랏빛 바탕 위의 짙은 잉크, 그리고 행동에만 쓰는 진한 보라 하나.
- 모든 숫자는 고정폭 숫자(tabular figures)로 정렬.
- 1px 가는 선, 20px 둥근 패널, 완전히 둥근 버튼, 부드러운 그림자.
- 유리 효과는 3D 장면 위에서만.

## Colors

로고 보라를 아주 옅게 깐 밝은 바탕에, 잉크색 글자와 진한 보라 하나로 끝나는 절제된 팔레트입니다.

### Primary
- **행동 보라 (Action Violet)** (`action`): 누르는 모든 것의 색입니다. 주 버튼 「질문 8개로 시작하기」, 상단 작은 버튼, 점수 막대 위의 "나" 동그라미, 켜진 스위치, 슬라이더 손잡이 테두리, 키보드 초점 테두리, 그리고 제목의 「점수 하나로」 강조. 마우스를 올리면 `action-hover`로 한 단계 더 진해집니다.
- **로고 보라 (Orbit Violet)** (`brand`): 정체성의 색입니다. 궤도 로고, 공유 카드와 마무리 영역의 궤도 그림, 그리고 3D 장면이 읽는 `--navy` 별칭(행성 이름표 강조, 캡션 점). 챕터 메뉴의 선택된 칸은 `nav.chap a.on`에서 잉크(`ink`)로 덮어씁니다에만 씁니다. 흰 글자를 얹는 버튼 바탕으로는 쓰지 않습니다.
- **연보라 (Soft Violet)** (`brand-soft`): 3D 캡션 점 둘레의 은은한 링(`--navy-soft`).
- **라일락 (Lilac Moon)** (`accent`): 로고 오른쪽 위 작은 달, 그리고 3D 장면 버튼의 초점 테두리(`--accent`).

### Secondary
- **오름 초록 (Gain Green)** (`up`): 점수가 오른 숫자(+14, +18~31)와 「말합니다」·「카드에 들어가는 것」 체크 아이콘.
- **내림 빨강 (Loss Red)** (`down`): 점수가 내린 숫자(−12, −9), 「전부 삭제」, 「말하지 않습니다」·「들어가지 않는 것」 X 아이콘.
- **준비 중 호박색** (`soon-bg` 바탕, `soon-ink` 글자): 「준비 중」 칩에만 씁니다.

### Neutral
- **보랏빛 바탕 (Violet-Tinted Ground)** (`ground`): 페이지 전체 바탕이자 모든 본문 구역의 바탕.
- **흰 면 (Surface)** (`surface`): 패널, 상단 띠(티커), 데이터 영수증 띠의 바탕.
- **옅은 라벤더 (Surface 2)** (`surface-2`): 칩, 아바타, 아이콘 타일, 투표 막대와 슬라이더 홈.
- **가는 선 (Hairline)** (`line`): 모든 구분선과 패널 테두리.
- **진한 선 (Hairline Strong)** (`line-strong`): 링크 밑줄, 꺼진 스위치, 마우스를 올린 선택지 테두리, 스크롤바.
- **잉크 (Ink)** (`ink`): 제목과 숫자, 그리고 목록·표 맨 윗줄의 1px 선.
- **보조 글자 (Muted)** (`muted`): 리드 문장, 설명 문단, 메뉴 글자.
- **조용한 글자 (Quiet)** (`quiet`): 칩 글자, 단위, 눈금, 메모, 푸터.
- **밤 패널 (Night)** (`night`, `night-ink`, `night-muted`): 공유 카드 한 곳에만 쓰는 어두운 면과 그 위의 글자색.
- **유리 (Glass)** (`glass`, `glass-line`): 3D 장면 위에 뜨는 챕터 소개 상자, 캡션 알약, 챕터 메뉴.

### Named Rules
**The Two-Violet Rule.** 보라는 두 단계뿐입니다. 로고 보라(`brand`)는 "누구인지"를, 행동 보라(`action`)는 "무엇을 누를지"를 말합니다. 버튼, "나" 표시, 초점 테두리는 언제나 `action`입니다.

**The Planets Stay Home Rule.** 행성 아홉 개의 색(파랑, 살구, 분홍, 초록 등)은 3D 장면과 그 대체 그림 안에만 있습니다. 페이지의 글자, 칩, 패널로 새어 나오지 않습니다.

**The Direction-Only Rule.** 초록과 빨강은 숫자가 오르고 내린 방향, 그리고 "한다/안 한다"의 구분에만 씁니다. 꾸밈이나 분위기용으로 쓰지 않습니다.

## Typography

**Display Font:** Pretendard Variable (대체: Pretendard, system-ui, sans-serif)
**Body Font:** Pretendard Variable (같은 글꼴)

**Character:** 한 가지 가변 글꼴의 굵기만으로 위계를 만듭니다. 문장 제목은 750, 숫자는 780~800으로 더 무겁게 놓고, 둘 다 자간을 좁혀 단단하게 보이게 합니다. 한국어는 단어 중간에서 줄이 바뀌지 않도록(`word-break: keep-all`) 하고 제목은 줄 길이를 고르게 맞춥니다(`text-wrap: balance`).

### Hierarchy
- **Display** (780, clamp(40px, 4vw, 58px), 1.16): 첫 화면 큰 제목 하나. 데스크톱에서는 세 줄(흩어져 있던 / 내 위험, / 점수 하나로 봅니다.), 960px 이하에서는 두 줄이며 크기는 clamp(30px, 8.4vw, 40px). 강조 구절은 굵기를 바꾸지 않고 `action` 색만 입힙니다. 마무리 제목은 같은 성격으로 clamp(34px, 4.4vw, 60px).
- **Numeral** (800, 104px, 1): 점수 화면의 542처럼 "주인공 숫자". 공유 카드에서는 120px, 첫 화면 점수 줄은 44px, 데이터 영수증 숫자는 64px. 휴대폰에서는 88px로 줄입니다.
- **Headline** (750, clamp(30px, 3.4vw, 46px), 1.18): 각 구역의 제목. 챕터 소개 유리 상자의 제목은 한 단계 작게 clamp(28px, 3.2vw, 42px).
- **Figure** (780, 36px, 1.1): 목록 오른쪽의 변화량(−12, +18~31), 미래의 나 결과값(40px), 피드 통계(28px).
- **Title** (750, 24px): 목록 한 줄의 제목, 작은 패널 제목.
- **Lead** (400, 19px, 1.65): 첫 화면 소개 문장. 최대 폭 30em, 휴대폰에서는 16px.
- **Body** (400, 17px, 1.6): 기본 본문. 설명 문단은 `muted` 색, 폭은 34~36em 안쪽. 480px 이하에서는 16px.
- **Label** (650, 13px): 칩, 목록 위 작은 분류("이번 주 요약"), 눈금, 메모. 대문자 변환이나 넓은 자간은 쓰지 않습니다.

### Named Rules
**The Tabular Figures Rule.** 화면에 나오는 모든 숫자에는 고정폭 숫자(`font-variant-numeric: tabular-nums`, `"tnum"`)를 씁니다. 점수, 금액, 퍼센트, 표 수 모두 예외가 없습니다.

**The Heavy Number Rule.** 숫자는 문장보다 무겁습니다(780~800 대 750). 숫자에는 언제나 자간 -0.04em을 줍니다.

## Layout

최대 폭 1200px의 가운데 정렬 컨테이너에 좌우 여백 32px(960px 이하에서 20px)를 둡니다. 12칸을 비율로 나누는 방식이라, 첫 화면은 왼쪽 5칸(글)과 오른쪽 7칸(3D 장면), 구역 제목은 5:6, 피드와 데이터 영수증은 7:5, 미래의 나와 앱 소개는 5:7로 나눕니다. 점수 화면과 공유 카드처럼 "물건"이 있는 구역은 고정 폭 열(420px, 440px)과 나머지로 나눕니다.

구역 사이 리듬은 위 72px, 아래 120px이고, 구역 제목과 내용 사이는 56px입니다. 열 사이는 기본 24px, 넓게 벌릴 때 72px(1100px 이하에서 48px)입니다. 데이터 영수증 띠는 위아래 96px, 마무리 구역은 120px/140px로 더 넉넉합니다.

반응형 기준은 1100px, 960px, 480px 세 개입니다. 960px 이하에서는 모든 2단 구성이 한 줄로 쌓이고, 메뉴 링크는 숨겨지며(EN과 작은 버튼은 남음), 주 버튼은 폭 전체로 늘어납니다. 첫 화면에서는 3D 장면이 위(270px)로 올라가고, 그 아래 제목, 버튼, 점수 줄, 리드 문장 순서로 놓입니다. 375px에서 가로 넘침은 없어야 합니다.

### Named Rules
**The Solid Ground Rule.** 3D 장면은 챕터 소개 띠에서만 보입니다. 본문 구역은 언제나 단단한 `ground` 바탕 위에 위쪽 1px 선을 두고 놓이므로, 글자가 궤도를 가로지르는 일이 없습니다.

## Elevation & Depth

평평한 면과 가는 선이 기본이고, 그림자는 "손에 쥘 수 있는 물건"에만 옅게 겹칩니다. 그림자 색은 모두 잉크(rgba(18,14,38, …))에서 나오며, 짧은 그림자와 넓게 퍼지는 그림자 두 겹으로 만듭니다. 딱딱한 오프셋 그림자는 없습니다. 깊이감의 나머지는 3D 장면과 그 위의 유리 상자(흰색 80%, 흐림 10~14px, 보라 22% 테두리)가 맡습니다. 상단 메뉴도 바탕색 86% 반투명에 흐림 14px를 쓰고, 스크롤을 내리면 아래 선이 나타납니다.

### Shadow Vocabulary
- **패널 (shadow-1)** (`box-shadow: 0 1px 2px rgba(18,14,38,.06), 0 4px 12px rgba(18,14,38,.06)`): 점수 화면, 피드 글, 미래의 나, 개인정보 패널.
- **떠 있는 유리 (shadow-2)** (`box-shadow: 0 2px 6px rgba(18,14,38,.06), 0 18px 40px rgba(18,14,38,.10)`): 3D 장면 위의 챕터 소개 상자와 챕터 메뉴(`--shadow`로 전달).
- **주 버튼** (`box-shadow: 0 1px 2px rgba(18,14,38,.16), 0 8px 20px rgba(18,14,38,.14)`), 마우스를 올리면 (`0 2px 4px rgba(18,14,38,.16), 0 14px 28px rgba(18,14,38,.18)`)로 커지며 1px 떠오릅니다. 작은 버튼은 그림자가 없습니다.
- **공유 카드** (`box-shadow: 0 30px 60px -20px rgba(18,14,38,.45), 0 10px 20px rgba(18,14,38,.14)`): 화면에서 가장 높이 떠 있는 물건 하나.

### Named Rules
**The Ink Shadow Rule.** 그림자는 언제나 잉크색으로, 두 겹으로, 부드럽게. 검은 그림자나 테두리처럼 딱 떨어지는 그림자는 쓰지 않습니다.

## Shapes

누르는 것은 완전히 둥글고(999px: 버튼, 칩, 스위치, 투표·점수 막대, 캡션 알약, 챕터 메뉴), 담는 것은 20px로 둥급니다(패널). 공유 카드와 3D 장면 위의 유리 상자는 한 단계 더 둥근 24px, 투표 선택지와 앱 소개의 아이콘 타일은 14px입니다. 아바타, "나" 동그라미, 개인정보 아이콘 배지는 원입니다.

선은 언제나 1px입니다. 목록과 표는 맨 윗줄을 1px 잉크 선으로 굵게 시작하고, 안쪽 줄은 1px `line`으로 나눕니다. 예외는 점수 막대 위 오차 범위 표시(2px 잉크 테두리)와 슬라이더 손잡이(3px `action` 테두리)뿐입니다. 아이콘은 24×24 격자의 선 아이콘(선 굵기 1.75, 둥근 끝)이며 20px, 링크 옆에서는 16px로 씁니다.

### Named Rules
**The Round-to-Press Rule.** 완전히 둥근 모양은 누를 수 있거나 값을 보여주는 작은 요소의 것입니다. 내용을 담는 상자는 20px(또는 24px)이고, 알약 모양이 되지 않습니다.

## Components

### Buttons
손에 쥐는 듯 묵직하고 분명합니다.
- **Shape:** 완전히 둥근 알약 (999px).
- **Primary:** `action` 바탕에 흰 글자, 굵기 700, 17px, 높이 56px, 좌우 28px, 화살표 아이콘을 10px 간격으로 붙입니다.
- **Hover / Focus:** `action-hover`로 진해지고 1px 떠오르며 그림자가 커집니다(0.3초, `cubic-bezier(.16,1,.3,1)`). 누르면 제자리로. 키보드 초점은 3px `action` 테두리를 3px 띄워 둘러줍니다.
- **Small:** 상단 메뉴의 「내 안전점수 보기」. 높이 44px, 좌우 20px, 15px, 그림자 없음.
- **Text link (보조 행동):** 「나의 모든 정보로 찐위험 보기」처럼 두 번째 행동은 버튼이 아니라 잉크색 650 굵기 글자에 `line-strong` 밑줄(1.5px, 5px 아래)을 둡니다. 마우스를 올리면 밑줄이 잉크색이 되고 화살표가 3px 오른쪽으로 움직입니다.

### Chips
- **Style:** `surface-2` 바탕, `quiet` 글자, 13px 650, 좌우 12px, 완전히 둥근 모양, 테두리 없음.
- **State:** 버튼인 칩은 마우스를 올리면 `line` 바탕과 잉크 글자. 「준비 중」은 호박색(`soon-bg`/`soon-ink`). 「샘플 화면」처럼 살아 있는 화면을 뜻하는 칩은 앞에 초록 점(#22C48B, 3px 옅은 링)을 둡니다. 모든 예시 숫자 옆에는 「예시」 칩을 둡니다.

### Cards / Containers
- **Corner Style:** 20px.
- **Background:** `surface`.
- **Shadow Strategy:** 패널 그림자(shadow-1).
- **Border:** 1px `line`.
- **Internal Padding:** 32px(점수 화면), 28px(피드 글), 36px(개인정보), 40px(미래의 나). 휴대폰에서는 22px 안팎.

### Inputs / Fields
- **스위치:** 52×32px 알약, 꺼지면 `line-strong`, 켜지면 `action`. 흰 손잡이 26px가 0.35초에 미끄러집니다.
- **슬라이더:** 8px `surface-2` 홈, 28px 흰 손잡이에 3px `action` 테두리.
- **투표 선택지:** 높이 52px, 모서리 14px, 1px `line` 테두리. 투표하면 결과 비율만큼 `surface-2`가 왼쪽에서 차오르고(0.7초), 고른 항목은 잉크 테두리가 됩니다.

### Navigation
- 높이 72px(960px 이하 64px)의 상단 고정 메뉴. 바탕은 `ground` 86% 반투명 + 흐림. 왼쪽 궤도 로고와 "ROR LABS", 15px 550 `muted` 링크(마우스를 올리면 잉크), 오른쪽에 EN과 작은 주 버튼.
- 3D 장면용 챕터 메뉴는 유리 알약 안에 13px 700 링크, 선택된 칸만 진한 바탕에 흰 글자.

### Score Card (signature)
실제 앱 화면처럼 생긴 점수 패널입니다. 위에 작은 분류 줄과 「샘플 화면」 칩, 가운데 104px 점수와 "/ 1,000", 그 아래 10px 높이의 점수 막대(옅은 빨강→노랑→초록 그라디언트) 위에 2px 잉크 테두리의 오차 범위와 `action` 색 "나" 동그라미, 그리고 오차 범위·1년 예상 손해·쏠림 세 줄을 1px 선으로 나눕니다.

### Data Receipt (signature)
흰 띠 위의 영수증입니다. 제목 줄 아래를 1px 잉크 선으로 끊고, 왼쪽에는 "폰 밖으로 나간 것"을 64px 숫자로, 오른쪽에는 "나가지 않은 것"을 취소선으로 적습니다.

### Share Card (signature)
4:5 비율의 어두운 카드 하나. `night`에서 시작해 더 밝은 남보라로 160도 기울어지는 그라디언트, 오른쪽 위로 잘려 나가는 궤도 로고, 아래쪽에 120px 점수. 페이지에서 유일하게 어두운 면입니다.

### Chapter Reveal (motion)
챕터마다 한 번, 이미 보이는 상태에서 24px 아래에서 올라오며 나타납니다(0.9초, `cubic-bezier(.16,1,.3,1)`). 움직임을 줄이도록 설정한 사람에게는 처음부터 그대로 보입니다.

## Do's and Don'ts

### Do:
- **Do** 버튼, "나" 표시, 켜진 스위치, 초점 테두리에는 `action`을, 로고와 3D 이름표에는 `brand`를 쓰세요.
- **Do** 모든 숫자에 고정폭 숫자를 쓰고, 780~800 굵기와 -0.04em 자간을 주세요.
- **Do** 샘플 숫자 옆에는 항상 「예시」 칩이나 「예시」 문구를 붙이세요.
- **Do** 목록과 표는 1px 잉크 선으로 시작하고 안쪽은 1px `line`으로 나누세요.
- **Do** 본문 구역은 `ground` 위에 두고, 유리 효과는 3D 장면 위에 뜨는 요소에만 쓰세요.
- **Do** 두 번째 행동은 버튼이 아니라 밑줄 글자 링크로 두세요.

### Don't:
- **Don't** 제목 글자나 첫 화면 바탕에 그라디언트를 쓰지 마세요. 그라디언트는 공유 카드의 밤 패널과 점수 막대 두 곳에만 있습니다.
- **Don't** 같은 크기의 아이콘 카드를 한 줄로 늘어놓지 마세요. 아이콘은 목록 줄 앞의 작은 타일로만 씁니다.
- **Don't** 제목 위에 작은 머리말(eyebrow)이나 구역 번호를 달지 마세요.
- **Don't** 행성 색을 3D 장면 밖의 글자, 칩, 패널에 쓰지 마세요.
- **Don't** `brand` 위에 흰 글자를 얹어 버튼을 만들지 마세요. 글자가 흐려집니다.
- **Don't** 딱딱한 오프셋 그림자나 검은 그림자를 쓰지 마세요.
