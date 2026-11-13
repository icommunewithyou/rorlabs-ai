# rorlabs.ai 홈페이지 리디자인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 태양계 히어로를 CSS 3D 카드 터널로 바꾸고, 사이트 전체를 Nexo 팔레트(연보라 폐기)와 새 레이아웃 규칙으로 다시 입힌다. 기능·문구는 유지.

**Architecture:** 정적 사이트(배포/site, 프레임워크 없음, ES5 스타일 IIFE 스크립트). 새 `assets/ror-hero.js`가 터널·점수 구슬·메뉴 상태·장 이동 바를 맡고, 순수 계산 함수는 node에서 테스트한다. 두 페이지(KO/EN)에 중복된 인라인 CSS는 공유 파일 `assets/ror-site.css`로 옮겨 한 번만 고친다. Three.js와 `ror-3d.*`는 지운다.

**Tech Stack:** HTML/CSS(custom properties, CSS 3D transform), 바닐라 JS, node:assert 테스트, Phosphor Icons 웹 폰트(`@phosphor-icons/web@2.1.1`, jsdelivr), 기존 `배포/tools/dev-server.js` 미리보기(launch.json `rorlabs-site`, 포트 8765), 앱 아이콘은 `app/scripts/make-assets.mjs`(sharp).

**Spec:** [docs/superpowers/specs/2026-11-13-homepage-redesign-design.md](../specs/2026-11-13-homepage-redesign-design.md) · 기준 시안 [assets/2026-11-13-home-mockup.html](../specs/assets/2026-11-13-home-mockup.html)

## Global Constraints

- 작업 브랜치 `redesign/home-2026-11`. 커밋은 로컬만. **push·VPS 배포·앱 CI는 하지 않는다**(사용자가 "올려줘"를 따로 말할 때만).
- 보호된 엔진 `site/assets/ror-core.js`, `web-src/`, `api/engine.js`, `api/model.js`는 건드리지 않는다. TEST 빌드 금지.
- 색 토큰은 스펙 4절 값 그대로: `--ground #F0F0F0`, `--surface #FFFFFF`, `--surface-2 #F6F6F6`, `--line rgba(0,0,0,.09)`, `--ink #141414`, `--muted #5C5C66`, `--sky #1D99FD`, `--cyan #09B9FB`, `--blue #3F39FC`, `--indigo #4A1AFF`, `--haze #EED5FE`, `--mist #DAE0FE`, `--wave linear-gradient(120deg,#09B9FB 0%,#1D99FD 22%,#3F39FC 55%,#6939FF 78%,#D8C4FE 100%)`, `--glass rgba(255,255,255,.53)`, `--night #201E1E`. 의미 색 `--good/--warn/--bad/--live`는 현재 값 유지.
- 강조색은 `--blue` 하나. 그라데이션은 물결·점수 구슬·공유 카드·바닥 워드마크에만.
- 모서리: 큰 판 28px, 카드·칸 20px, 누르는 것은 `999px`. 다른 값 금지.
- 글꼴: Pretendard Variable(본문·제목), Sora(큰 숫자·영문 워드마크). Roboto·Roboto Mono 제거. `word-break: keep-all`.
- 보이는 글에 줄표(`—`, `–`)와 이모지 0개. 섹션 라벨(`.sec-label`) 페이지당 최대 2개, `01 ·` 같은 번호 라벨 금지.
- 카피는 기존 문구 유지. 새 문구는 이 계획에 적힌 것만(문체: 토스·뱅크샐러드 톤, 번역투 금지).
- 버전 문자열은 `?v=20261113a`, `sw.js` CACHE `rorlabs-v41`.
- 기존 모바일 규칙 유지: 배지 `아이콘+<span class="lbl">`, ≤640px `.lbl` 숨김, ≤480px `.theme` 숨김, CTA 축약, LABS 워드마크 폰에서도 보임, 가로 스크롤 없음.
- `ror-account.js`의 복구 질문 "좋아하는 태양계 행성"은 계정 기능이라 그대로 둔다.

## Review Focus

1. **점수가 이미 있는 사람이 다시 들어올 때**: `ror-onboard.js`가 로드되자마자 `applyToPage`로 `ror:score`를 쏘므로 `ror-hero.js`가 나중에 붙으면 이벤트를 놓친다. 터널은 첫 화면부터 내 숫자여야 한다(샘플 아님). → Task 5 Step 6.
2. **폰 375×812에서 영어 페이지**: 영문 제목·설명이 더 길어도 시작 버튼이 첫 화면 안. → Task 5 Step 7.
3. **다크 모드**(테마 버튼과 시스템 설정 둘 다): 물결 위 메뉴 글자, 카드, 점수 구슬, 어두운 패널의 대비가 AA. → Task 3 Step 5, Task 4 Step 5.
4. **키보드만 쓰는 사람·움직임 줄이기**: Tab으로 카드에 닿고 Enter로 상세가 열리며, 움직임 줄이기면 자동 회전 없음. → Task 5 Step 8.
5. **창 크기 변경·폰 회전**: 터널 다시 계산, 가로 스크롤 생기지 않음. → Task 5 Step 7.

---

### Task 1: 브랜치와 검사 도구

**Files:**
- Create: `배포/tools/check-site.js`
- Create: `배포/tools/test-hero.js`
- Modify: `배포/tools/package.json` (scripts)

**Interfaces:**
- Produces: `npm run check:site` (node, 의존성 없음, 실패 항목을 규칙 이름과 함께 출력하고 exit 1), `npm run test:hero` (`node test-hero.js`, `require('../site/assets/ror-hero.js')`).

- [ ] **Step 1: 브랜치 만들기**

Run: `git -C D:/Claude/RORLabs_ai switch -c redesign/home-2026-11`
Expected: `Switched to a new branch 'redesign/home-2026-11'`

- [ ] **Step 2: `check-site.js` 작성 — 아래 규칙을 모두 검사**

"보이는 글" = `<script>`, `<style>` 블록과 태그를 지운 텍스트. "JS 문자열" = `ror-*.js`(ror-core.js 제외) 전체 텍스트.
- `LAVENDER`: 정규식 `/#(8A76F7|D2C4FF|352C6B|EDE8FF|F3F0FE|E6E1F7|FBFAFF|241C4F|ECE7FC|A996FF|1B1734|D9D2F2|120E26|4A4463)\b|rgba?\(\s*(138,\s*118,\s*247|74,\s*58,\s*140)/i`가 다음 파일에서 0건: `배포/site/index.html`, `배포/site/ko/index.html`, `배포/site/manifest.json`, `배포/site/assets/*.css`, `배포/site/assets/ror-*.js`(ror-core.js 제외), `배포/site/assets/*.svg`, `app/scripts/make-assets.mjs`, `app/capacitor.config.json`, `app/package.json`, `app/native/*.css`, `배포/api/push-native.js`.
- `DASH`: 두 페이지 보이는 글에 `[—–]` 0건.
- `EMOJI`: 두 페이지 보이는 글과 JS 문자열에 `/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u` 0건.
- `NO_3D`: 두 페이지와 `sw.js`에 `ror-3d`, `three@`, `id="ror3d` 0건, `assets/ror-3d.js`·`assets/ror-3d.css` 파일 없음.
- `PLANET`: 두 페이지와 `ror-risk.js`에 `/행성|태양/` 0건, EN 페이지와 `ror-risk.js`에 `/planet/i` 0건.
- `LABELS`: 각 페이지에서 `class="sec-label"` ≤ 2, 보이는 글에 `/\b0[1-9]\s*·/` 0건.
- `VERSION`: 각 페이지의 모든 `?v=` 값이 `20261113a`, `sw.js`에 `rorlabs-v41`.
- `WIRING`: 각 페이지에 `/assets/ror-site.css?v=20261113a`, `@phosphor-icons/web@2.1.1`, `data-load` 안에 `/assets/ror-hero.js?v=20261113a`, `<meta name="theme-color" content="#3F39FC">`, 그리고 id `today feed share future app pricing privacy shareCard amtToggle yrs leverToggle poll voteBtn themeBtn`과 `data-stage2`, `class="chap"`, `class="hero"`이 모두 있음.

- [ ] **Step 3: `test-hero.js` 작성 (Task 2의 함수에 대한 node:assert 테스트)**

```js
const assert = require('node:assert/strict');
const H = require('../site/assets/ror-hero.js');
// heroFit(width, height) -> {mob, R, D, pp, cw, ch, vy}
assert.deepEqual(H.heroFit(1440, 900), {mob:false, R:1512, D:91, pp:333, cw:512, ch:1024, vy:'50%'});
assert.deepEqual(H.heroFit(375, 812),  {mob:true,  R:488,  D:29, pp:107, cw:165, ch:330,  vy:'43%'});
assert.equal(H.heroFit(2560, 1440).R, 2016);           // width capped at 1920
// cardAngle(i, n, step, spin) -> degrees in [-n*step/2, n*step/2)
assert.equal(H.cardAngle(4, 9, 20, 0), 0);
assert.equal(H.cardAngle(0, 9, 20, 0), -80);
assert.equal(H.cardAngle(0, 9, 20, -20), 80);           // wraps
for (let s = -400; s < 400; s += 7.3) for (let i = 0; i < 9; i++) { const t = H.cardAngle(i, 9, 20, s); assert.ok(t >= -90 && t < 90, t); }
// cardOpacity(theta) -> 0..1, fully visible to 78°, gone at 84°
assert.equal(H.cardOpacity(0), 1); assert.equal(H.cardOpacity(78), 1);
assert.equal(H.cardOpacity(-81), 0.5); assert.equal(H.cardOpacity(84), 0); assert.equal(H.cardOpacity(90), 0);
console.log('test-hero: ok');
```

- [ ] **Step 4: `package.json`에 `"check:site": "node check-site.js"`, `"test:hero": "node test-hero.js"` 추가**

- [ ] **Step 5: 둘 다 실패하는지 확인**

Run: `cd D:/Claude/RORLabs_ai/배포/tools && npm run check:site; npm run test:hero`
Expected: check:site가 `LAVENDER`, `NO_3D`, `PLANET`, `VERSION`, `WIRING` 등으로 exit 1. test:hero는 `Cannot find module '../site/assets/ror-hero.js'`.

- [ ] **Step 6: Commit**

```bash
git add 배포/tools/check-site.js 배포/tools/test-hero.js 배포/tools/package.json
git commit -m "test: add site checks and hero geometry tests for the redesign"
```

### Task 2: 터널 계산 함수

**Files:**
- Create: `배포/site/assets/ror-hero.js`

**Interfaces:**
- Produces (node와 브라우저 공용, 브라우저에서는 `window.RORHero`에도 둠):
  - `heroFit(width:number, height:number) -> {mob:boolean, R:number, D:number, pp:number, cw:number, ch:number, vy:string}` — `w=min(width,1920)`, `mob=w<720`, `R=round(w*(mob?1.3:1.05))`, `D=round(R*.06)`, `pp=round(R*.22)`, `cw=round(R*20°(rad)*.97)`, `ch=cw*2`, `vy=mob?'43%':'50%'`.
  - `cardAngle(i:number, n:number, step:number, spin:number) -> number` — `((i-(n-1)/2)*step+spin)`를 `span=n*step` 주기로 `[-span/2, span/2)`에 접음.
  - `cardOpacity(theta:number) -> number` — `clamp((84-|θ|)/6, 0, 1)`.
- 파일 구조: IIFE. 맨 위에 순수 함수, `typeof module==='object'`이면 `module.exports`로 내보내고 `typeof document==='undefined'`이면 DOM 코드를 실행하지 않음.

- [ ] **Step 1: 세 함수를 구현** (DOM 부분은 Task 5)
- [ ] **Step 2: 테스트**

Run: `cd D:/Claude/RORLabs_ai/배포/tools && npm run test:hero`
Expected: `test-hero: ok`

- [ ] **Step 3: Commit** — `git add 배포/site/assets/ror-hero.js && git commit -m "feat(hero): tunnel geometry helpers"`

### Task 3: 공유 스타일시트와 새 팔레트

**Files:**
- Create: `배포/site/assets/ror-site.css`
- Modify: `배포/site/ko/index.html` (head, 37–380행의 두 `<style>` 블록 제거)
- Modify: `배포/site/index.html` (같은 부분)

**Interfaces:**
- Produces: 토큰(위 Global Constraints) + `--radius-panel:28px; --radius-card:20px; --radius-pill:999px`, 클래스 `.sec-label`(섹션 위 작은 라벨, 최대 2회 사용), 다크 토큰 블록 두 개(`@media (prefers-color-scheme: dark){:root:not([data-theme="light"])…}`와 `:root[data-theme="dark"]`).
- 기존 토큰 이름(`--navy`, `--navy-deep`, `--navy-soft`, `--accent`, `--accent-ink`, `--gauge-track`, `--dark-tile`, `--shadow`)은 다른 스크립트가 `var(--navy)` 등으로 쓰므로 **이름을 남기고 새 값에 연결**: `--navy:var(--blue)`, `--navy-deep:#2A16C8`, `--navy-soft:var(--mist)`, `--accent:var(--mist)`, `--accent-ink:#1A1466`, `--gauge-track:#E4E4EA`, `--dark-tile:var(--night)`, `--shadow:0 10px 30px rgba(20,20,40,.10)`.

- [ ] **Step 1: KO 인라인 CSS 두 블록을 `ror-site.css`로 옮김** — EN 페이지 블록과 diff해서 다른 줄(영문 CTA `::after` 문구 등)은 `:lang(en)`/`:lang(ko)`로 갈라 둔다. 두 페이지는 `<link rel="stylesheet" href="/assets/ror-site.css?v=20261113a">` 하나로 교체. 첫 줄의 테마 초기화 `<script>`(5–19행)는 그대로 둔다.
- [ ] **Step 2: 토큰을 새 팔레트로, 다크 토큰을 스펙 4절 값으로**(다크: 바탕 `--night`, 면 `#2A2828`/`#323030`, 글자 `#F2F2F2`/`#A9A9B3`, 물결 불투명도 .55). 하드코딩된 연보라 hex가 CSS에 남지 않게 토큰으로.
- [ ] **Step 3: 글꼴·모양 규칙** — Google Fonts 링크를 `Sora:wght@500;700;800`만 남김(Roboto 제거), Roboto를 쓰던 선언은 `var(--kr)`로. 모든 `border-radius`를 세 토큰 중 하나로. `body{word-break:keep-all}`. head에 `<meta name="theme-color" content="#3F39FC">`, `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/regular/style.css">`.
- [ ] **Step 4: 정적 검사 일부 확인**

Run: `npm run check:site`
Expected: 두 페이지와 `ror-site.css`에 대해서는 `LAVENDER`가 나오지 않음(스크립트·로고·앱 파일 실패는 이후 Task에서 해결).

- [ ] **Step 5: 미리보기에서 라이트·다크 확인** — `preview_start {name:"rorlabs-site"}` → `/ko/`. 콘솔 오류 0, `getComputedStyle(document.documentElement).getPropertyValue('--blue').trim()==='#3F39FC'`. 테마 버튼으로 다크 전환 후 본문 글자/바탕 대비 ≥ 4.5 (javascript_tool로 두 색 읽어 상대휘도 계산).
- [ ] **Step 6: Commit** — `git commit -m "style: shared stylesheet with the Nexo palette, radius and type rules"`

### Task 4: 메뉴

**Files:**
- Modify: 두 페이지의 `<nav class="nav">`(KO 385–408행), `assets/ror-site.css`, `assets/ror-hero.js`

**Interfaces:**
- Consumes: `.nav .wrap`에 배지를 넣는 기존 코드(`ror-onboard.js updateLockBadge/updateListBadge`, `ror-places.js addNav`) — 넣는 위치·클래스 그대로.
- Produces: `html.nav-solid` 클래스(첫 화면을 지나면 붙음). 로고 마크는 `.nav .logo .notch` 안.

- [ ] **Step 1: 마크업** — 로고를 가운데 홈(`.notch`, 바탕 `--ground`, 아래 모서리 22px, 양옆 오목 곡선은 시안 `.nav .notch::before/::after`)으로. Orbit SVG는 유지하고 `stroke/fill="var(--blue)"`, 작은 점 `fill="var(--sky)"`. `ROR<small>LABS</small>`에서 LABS 색 `--blue`. 왼쪽 링크 4개, 오른쪽 EN·테마·CTA 순서 유지.
- [ ] **Step 2: 고정(sticky) 동작** — 첫 화면에서는 투명 바탕으로 액자 위에 얹힘. `ror-hero.js`가 `IntersectionObserver`로 `.hero` 하단이 화면 위로 지나가면 `html.nav-solid`를 켬. `.nav-solid .nav`: 바탕 `rgba(255,255,255,.72)` + `backdrop-filter:blur(14px)`, 높이 64px, 아래 `1px solid var(--line)`, 홈 모양은 평평하게(0.2s 전환). 다크에서는 `rgba(32,30,30,.72)`. 앱의 `app/native/native.css`가 `.nav`에 주는 safe-area 위쪽 여백 규칙이 새 메뉴에도 걸리는지 확인하고, 선택자가 바뀌었으면 맞춘다.
- [ ] **Step 3: 물결 위 오른쪽 항목** — EN, 테마, 배지들은 `--glass` 알약 바탕(`rgba(255,255,255,.72)` + blur, 다크 `rgba(32,30,30,.6)`).
- [ ] **Step 4: 기존 모바일 규칙 그대로**(Global Constraints).
- [ ] **Step 5: 확인** — 미리보기 1440×900, 375×812, 라이트·다크: `document.documentElement.scrollWidth===innerWidth`; 메뉴 한 줄(`nav.getBoundingClientRect().height<=80`); 1500px 스크롤 후 `document.documentElement.classList.contains('nav-solid')===true`; 잠금 배지 글자와 그 바탕 대비 ≥ 4.5.
- [ ] **Step 6: Commit** — `git commit -m "feat(nav): notch logo frame, solid bar after the hero"`

### Task 5: 첫 화면 터널

**Files:**
- Modify: 두 페이지 `<header class="hero">`(KO 410–440행), `<body>` 첫 줄의 `#ror3d`/`#ror3d-labels` 삭제, `data-load`에서 `ror-3d.js` → `ror-hero.js`
- Modify: `assets/ror-hero.js`(DOM 부분), `assets/ror-site.css`
- Modify: `assets/ror-onboard.js:543` (이벤트 detail)
- Delete: `assets/ror-3d.js`, `assets/ror-3d.css`

**Interfaces:**
- Consumes: `heroFit`, `cardAngle`, `cardOpacity`(Task 2); `RORLabs._.cur()`(점수 결과 `{total, lo, hi, el, shares:{M1..M9}, stage}`, 점수 없으면 `example()`로 `stage:0`); `RORLabs._.T.curr(n)`(통화 문자열); `RORLabs.openRisk(k)`.
- Produces: `ror:score` 이벤트 detail에 `el`, `stage` 추가 → `{total, lo, hi, shares, el, stage}`. `window.RORHero.set(r)`(테스트·디버깅용, `r`은 위 모양).

- [ ] **Step 1: 히어로 마크업** — 구조는 시안 `section.frame` 그대로이되 요소는 `<header class="hero">` 안: 칩 줄(건강·돈·운전·집·마음·계산은 내 폰 안에서; EN `Health · Money · Driving · Home · Mind · Calculated on your phone`은 칩 6개로), `h1`(기존 제목, 강조 `<em>`은 단색 `--blue`), `#hero-tunnel`(빈 `.ring` + `.score` 구슬), 아래 `.foot`에 설명과 버튼 두 개.
  - KO 설명(정확히): `9가지 위험을 1,000점 만점 점수 하나로. 그 점수가 1년에 얼마짜리인지, 왜 그렇게 나왔는지도 함께 보여드려요.`
  - EN 설명(정확히): `Nine risks, one score out of 1,000. See what that score costs you in a year, and why it came out that way.`
  - 버튼: 기존 `.btn.btn-accent`(질문 8개로 시작하기)와 `.btn.btn-ghost[data-stage2]`를 유지하고 시안의 `.t` 알약 + `.a` 동그란 화살표(Phosphor `ph-arrow-up-right`, `ph-arrow-right`) 모양으로.
  - 포스터 SVG, `.hero-stage`, `.stage-cap` 삭제.
- [ ] **Step 2: 첫 화면 아래 띠** — 기존 `.proof`와 "공유 카드 보기" 링크를 `<div class="hero-band">`로 히어로 바로 다음(티커 앞)에. 링크는 `<a href="#share" data-share>`; `ror-onboard.js:686` 선택자를 `'.hero .cta .btn-ghost:not([data-stage2]), [data-share]'`로.
- [ ] **Step 3: 스타일** — 시안 `.frame/.tunnel/.ring/.card/.score/.foot/.cta` 값 그대로, 단 스펙의 검토 반영분 적용: 카드에 번호·오른쪽 위 이름 없음, 왼쪽 위 아이콘 `<i class="ph ph-…">`(크기 `calc(var(--cw)*.14)`, 색 `--blue`, 매핑 M1 heartbeat, M2 first-aid-kit, M3 car, M4 wallet, M5 house-line, M6 shield-check, M7 cloud-lightning, M8 chats-circle, M9 scales), 카드 모서리 `--radius-card`, 점수 구슬 그림자 `0 16px 40px rgba(63,57,252,.25)`, 물결 `.hero::before`(폭 52%, right -24%, top -34%, rotate -20deg, blur 50px, opacity .78; 다크 .55)와 안개 `.hero::after`. 높이 `max(640px, calc(100dvh - 24px))`.
- [ ] **Step 4: 런타임** — `ror-hero.js` DOM 부분:
  - 카드 9장을 `<button type="button" class="hcard" data-k="M1">`로 만들고 `aria-label`은 KO `건강 40% · 자세히 보기` / EN `Health 40% · details`(이름은 ror-3d.js `NAMES` 값을 옮겨 씀). 클릭 → `RORLabs.openRisk(k)`.
  - `fit()`: `heroFit(innerWidth, innerHeight)` 결과를 `#hero-tunnel`의 `--cw --ch --pp --vy`에 넣음. `resize`와 `orientationchange`에서 다시.
  - `requestAnimationFrame` 루프: `spin += 0.04`(마우스 올리면 0.01), 각 카드 `transform = translateZ(-D) rotateY(θ) translateZ(-R)`, `opacity = cardOpacity(θ)`, 0이면 `visibility:hidden` + `tabIndex=-1`.
  - 멈춤: `prefers-reduced-motion: reduce`면 자동 회전 없음; `document.hidden`이거나 히어로가 화면 밖(IntersectionObserver)이면 루프 정지.
  - 끌기: `pointerdown/move/up`, `spin = start + dx*0.08`, 컨테이너 `touch-action:pan-y`.
  - 키보드: 카드에 `focus`가 오면 그 카드의 θ가 0이 되도록 `spin`을 맞추고 `:focus-visible`에 2px `--blue` 링.
  - 데이터: 시작할 때 `RORLabs._.cur()`로 `set(r)`; 이후 `ror:score` 이벤트로 `set(e.detail)`. `set`은 구슬 숫자(`r.total`), 구슬 아래 `/ 1,000` + `stage===0`이면 ` 샘플`(EN ` sample`), 카드 %(`Math.round(shares[k]*100)`)와 금액(`T.curr(r.el*shares[k])`)을 바꿈.
- [ ] **Step 5: `ror-onboard.js:543`** detail을 `{total:r.total,lo:r.lo,hi:r.hi,shares:r.shares,el:r.el,stage:r.stage}`로.
- [ ] **Step 6: 확인(점수 있는 재방문)** — 미리보기 `/ko/`에서 온보딩을 끝까지 진행해 점수 적용 → 새로고침 → `document.querySelector('.score .num').textContent`가 온보딩 결과 총점과 같고 구슬 아래에 "샘플"이 없음. 점수 없는 새 창(localStorage 비움)에서는 `542`와 "샘플", 카드 % 합이 98–102.
- [ ] **Step 7: 확인(화면 크기)** — `/ko/`와 `/`에서 1440×900, 1024×768, 768×1024, 375×812: `scrollWidth===innerWidth`, `.hero .cta`의 `getBoundingClientRect().bottom <= innerHeight`. 375×812에서 768×1024로 바꾼 뒤에도 같은 두 조건.
- [ ] **Step 8: 확인(키보드·움직임)** — Tab을 눌러 첫 카드에 포커스 → Enter → 상세 모달 열림, Esc로 닫힘. `resize_window`와 함께 CSS 에뮬레이션 대신 `matchMedia` 확인이 어렵다면 `ror-hero.js`가 읽는 플래그를 `?still=1` 쿼리로도 켤 수 있게 하고, `?still=1`에서 2초 간격 두 번 읽은 첫 카드 `transform`이 같음.
- [ ] **Step 9: `ror-3d.js`, `ror-3d.css` 삭제, `npm run test:hero` 통과, 콘솔 오류 0**
- [ ] **Step 10: Commit** — `git commit -m "feat(hero): CSS 3D risk-card tunnel replaces the solar system"`

### Task 6: 섹션 겉모습

**Files:**
- Modify: 두 페이지의 `.ticker`, `.chap-intro` 5개, `#today`, `#feed`, `#share`, `#future`, `#app`, `#privacy`, `<footer>`, `.chap`; `assets/ror-site.css`; `assets/ror-hero.js`(장 이동 바)

**Interfaces:**
- Consumes: 섹션 id와 기존 스크립트 선택자(`.post .stat/.cats/.poll/.vote`, `#shareCard`, `.skins button[data-skin]`, `#amtToggle`, `#yrs`, `#leverToggle`, `.t-score .big`, `.t-score .band`) — 이름 유지.
- Produces: `.sec-label` 사용처 최대 2곳(제 선택: `#today`, `#privacy`).

- [ ] **Step 1: 장 소개(.chap-intro)** — `.spot` 삭제, `0N · …` 라벨 삭제, 제목·문장은 각 섹션 머리말로 흡수. 행성·별·궤도 문장은 다음으로 교체(나머지 두 개는 그대로):
  - 01 KO: 제목 `9가지 위험이 점수 하나로 모여요` / 문장 `건강부터 법·제도까지 아홉 가지 위험을 카드 한 장씩 보여드려요. 카드의 %는 1년 예상 손해에서 그 위험이 차지하는 몫이에요. 점수를 계산하면 내 숫자로 바뀌어요.`
  - 01 EN: `Nine risks, one score` / `From health to legal, each of the nine risks gets its own card. The % on a card is that risk's share of your expected loss for the year. Work out your score and the cards switch to your numbers.`
  - 02 KO 문장: `나이·지역·직업이 비슷한 사람들이 무엇을 바꿨는지 피드에서 보여드려요.` / EN: `The feed shows what people of a similar age, area and job have changed.`
  - 04 KO 문장: `습관 하나를 바꾸면 숫자가 어떻게 달라지는지 아래에서 직접 밀어 보세요.` / EN: `Change one habit and drag below to see how the numbers move.`
- [ ] **Step 2: 오늘 bento** — 칸 수 = 지금 타일 수(t-score, t-story, t-pulse, t-ask, t-mind, t-share, t-future), 빈 칸 없음. t-score가 가장 큰 칸(2×2). `--mist` 그라데이션 칸 2개(t-pulse, t-mind), `--night` 칸 1개(t-ask). 모서리 `--radius-card`.
- [ ] **Step 3: 피드·공유·앱·개인정보** — 새 팔레트·모양 규칙만. 공유 카드 스킨: `aurora` = `--wave`, `ink` = `--night` 바탕 흰 글자, `paper` = `#FFFFFF` 바탕 `--ink` 글자. 내보내기 PNG(`ror-onboard.js exportCard`)의 색도 같은 값.
- [ ] **Step 4: 미래** — `#future`만 통째로 어두운 둥근 패널(`--night` + `radial-gradient(55% 80% at 85% 0%, rgba(63,57,252,.55), transparent 60%)`), 모서리 `--radius-panel`, 안쪽 글자 대비 AA.
- [ ] **Step 5: 바닥글** — 큰 `ROR LABS` 워드마크(Sora 800, `clamp(80px,19vw,280px)`, 글자 그라데이션 `linear-gradient(180deg,#3F39FC,#1D99FD 45%,#DAE0FE)`) + 기존 링크 줄. 바탕 `--surface-2`, 모서리 `--radius-panel`.
- [ ] **Step 6: 장 이동 바** — `ror-hero.js`에 `IntersectionObserver`(rootMargin `-45% 0px -55% 0px`)로 `today feed share future privacy` 중 현재 섹션의 `.chap a`에 `on`과 `aria-current="true"`. `scroll` 리스너 없음. 페이지 맨 끝이면 마지막 링크.
- [ ] **Step 7: 확인** — `npm run check:site`에서 `LABELS`, `NO_3D` 통과. 미리보기에서 투표 버튼, 금액 스위치, 스킨 버튼, 연도 슬라이더, 습관 스위치가 전처럼 숫자·모양을 바꿈. 스크롤하며 `.chap a.on`이 섹션을 따라감. 375px에서 모든 격자가 한 줄로 쌓이고 가로 스크롤 없음.
- [ ] **Step 8: Commit** — `git commit -m "style: sections in the new layout families, chapter bar on IntersectionObserver"`

### Task 7: 문구 정리 (행성 문구·줄표·이모지)

**Files:**
- Modify: `assets/ror-risk.js:1-2,17,19,93-94,97,99,101,175-176,179`, 두 페이지, `assets/ror-onboard.js`, `ror-files.js`, `ror-account.js`, `ror-places.js`, `ror-building.js`

- [ ] **Step 1: `ror-risk.js` 행성 문구** — KO: `eb:'위험 자세히'`, `peak:'차지하는 몫'`, `how`의 "행성 크기로 썼어요" → "카드에 %로 적었어요", `sample` → `'아직 내 답이 없어서 모든 사람의 출발점('+b+'점)으로 계산했어요. 질문 8개에 답하면 '+n+' 카드가 내 숫자로 바뀌어요.'`, `movesT:'이 위험을 움직이는 질문'`, `other:'다른 위험'`, 머리 주석의 행성 표현도 카드로. EN: `eb:'Risk details'`, `peak:'Share of loss'`, how "the size of the planet shows its share" → "the card shows its share", `sample` → `'You have not answered yet, so this uses everyone\'s starting point ('+b+'). Answer 8 questions and the '+n+' card switches to your numbers.'`, `movesT:'Questions that move this risk'`, `other:'Other risks'`.
- [ ] **Step 2: 줄표** — 두 페이지 보이는 글의 `—`/`–`를 쉼표·마침표·쌍점으로(문장 뜻 유지). 숫자 범위는 `-`. 음수 표기 `−9`(U+2212)는 줄표가 아니므로 그대로.
- [ ] **Step 3: 이모지 → Phosphor** — 매핑: 🔒→`ph-lock`, 🔓→`ph-lock-open`, ✅/✓→`ph-check-circle`/`ph-check`, 📍→`ph-map-pin`, 🧭→`ph-compass`, 💻→`ph-desktop`, 📱→`ph-device-mobile`, 🔔→`ph-bell`, 📁→`ph-folder`, 🔐→`ph-lock-key`, 🪪→`ph-identification-card`, 🔑→`ph-key`, 🏢→`ph-buildings`, ☔→`ph-umbrella`, 💬→`ph-chat-circle`, 🎙→`ph-microphone`. 마크업은 `<i class="ph ph-lock" aria-hidden="true"></i>`; 문자열을 `textContent`로 넣던 곳은 `innerHTML`로 바꾸지 말고 아이콘 요소를 따로 만들어 앞에 붙인다(사용자 입력이 섞이는 곳에 innerHTML 금지).
- [ ] **Step 4: 확인** — `npm run check:site`에서 `PLANET`, `DASH`, `EMOJI` 통과. 미리보기에서 잠금 배지·장소 배지·파일 보관함 모달·건물 카드에 아이콘이 보이고 깨진 사각형이 없음. 상세 화면 9개 모두 열어 "undefined"·"행성"·"planet" 없음.
- [ ] **Step 5: Commit** — `git commit -m "copy: cards instead of planets, no dashes or emoji"`

### Task 8: 연보라 걷어내기 (스크립트·로고·앱·푸시)

**Files:**
- Modify: `assets/ror-onboard.js`(16곳), `ror-files.js`, `ror-places.js`, `ror-risk.js`의 하드코딩 연보라; `assets/ror-mark-orbit.svg`, `assets/ror-lockup-orbit.svg`; `manifest.json`; `app/scripts/make-assets.mjs`, `app/package.json`(`assets` 스크립트 색), `app/capacitor.config.json:30`; `배포/api/push-native.js:48`
- Regenerate: `app/resources/*.png`, `app/android/app/src/main/res/drawable-*/ic_stat_ror.png`, `배포/site/icons/*.png`

- [ ] **Step 1: 스크립트 폴백** — `var(--navy,#8A76F7)` 같은 폴백은 `var(--blue,#3F39FC)`로, 직접 쓴 연보라 hex·rgba는 대응 토큰(`--blue`, `--mist`, `--night`)으로.
- [ ] **Step 2: 로고·manifest** — 두 SVG의 `#8A76F7`→`#3F39FC`, 작은 점 색→`#1D99FD`. `manifest.json`: `theme_color:"#3F39FC"`, `background_color:"#F0F0F0"`, `name`의 깨진 문자(`??`)를 `ROR Labs · Personal Risk & Return`로.
- [ ] **Step 3: 앱 아이콘 색** — `make-assets.mjs`: 아이콘 타일 `tile(1024,'#3F39FC','#FFFFFF','#7FD3FB',0.7)`, foreground `'#FFFFFF','#7FD3FB'`, background `#3F39FC`, 밝은 스플래시 `splash(2732,'#F0F0F0','#3F39FC','#1D99FD')`, 어두운 스플래시 `splash(2732,'#201E1E','#8C9BFF','#1D99FD')`, 웹 아이콘도 같은 타일 색. `app/package.json`의 `assets` 스크립트 `--iconBackgroundColor #3F39FC --iconBackgroundColorDark #3F39FC --splashBackgroundColor #F0F0F0 --splashBackgroundColorDark #201E1E`. `capacitor.config.json` `iconColor:"#3F39FC"`. `push-native.js` `color:'#3F39FC'`.
- [ ] **Step 4: 아이콘 다시 만들기**

Run: `cd D:/Claude/RORLabs_ai/app && npm run assets`
Expected: `wrote …icon-only.png`, `splash.png`, `splash-dark.png`, `ic_stat_ror.png`(5개), 웹 `icon-192.png`·`icon-512.png`·`maskable-512.png` 출력 후 `@capacitor/assets` 생성 완료. (한글 경로 문제로 실패하면 메모리 규칙대로 `D:\Claude\.tools\appbuild\`에 복사해 실행 후 결과 PNG만 되돌려 복사.)

- [ ] **Step 5: 확인** — `npm run check:site`에서 `LAVENDER` 통과. 생성된 `icon-512.png`를 열어 파란 바탕 흰 Orbit인지 눈으로 확인.
- [ ] **Step 6: Commit** — `git commit -m "brand: Orbit mark, icons and theme colour in Nexo blue"`

### Task 9: 마무리 검증과 버전

**Files:**
- Modify: 두 페이지의 모든 `?v=`(→ `20261113a`), `배포/site/sw.js`(CACHE `rorlabs-v41`, 캐시 목록에서 `ror-3d.*` 제거, `ror-hero.js`·`ror-site.css` 추가)
- Modify: `C:\Users\김지이\.claude\projects\D--Claude\memory\rorlabs-site-design-decisions.md`(새 팔레트·터널 결정으로 갱신)

- [ ] **Step 1: 버전·sw 갱신**
- [ ] **Step 2: 전체 검사**

Run: `cd D:/Claude/RORLabs_ai/배포/tools && npm run check:site && npm run test:hero`
Expected: 실패 0, `test-hero: ok`

- [ ] **Step 3: 브라우저 매트릭스** — `/ko/`, `/` 각각 1440×900·1024×768·768×1024·375×812 × 라이트·다크: 콘솔 오류 0, 가로 스크롤 없음, 시작 버튼 첫 화면 안, 카드 9장 보임(가운데 작게), 1단계 점수 계산 후 카드·구슬 숫자 바뀜, 상세 9개 열림, 공유 카드 PNG 내보내기 됨. 각 조합 스크린숏을 `C:\Users\김지이\AppData\Local\Temp\claude\b70d0e96dfc39538\25d3b101-ca26-40c3-ba7f-dfbd88e60c94\scratchpad\redesign-shots\`에 저장.
- [ ] **Step 4: 메모리 갱신** — 디자인 결정 메모: 연보라 토큰·Orbit 연보라 → Nexo 팔레트(`--blue #3F39FC` 등), 첫 화면 = CSS 3D 카드 터널, 제목 글꼴 하나, 모서리 규칙.
- [ ] **Step 5: Commit** — `git commit -m "chore: bump asset versions and service worker cache for the redesign"`
- [ ] **Step 6: 사용자 확인** — 미리보기 주소와 스크린숏을 보내고 멈춘다. 배포는 사용자가 "올려줘"라고 할 때 기존 배포 순서(라이브 sha256 대조 → `site` 업로드 → `ror-3d.*` 원격 삭제 → `api/push-native.js` 업로드 후 `docker compose restart api` → 라이브 확인 → push)로 따로 진행.
