# ROR Labs — rorlabs.ai

Personal Risk & Return 플랫폼의 웹 프론트엔드, 점수 엔진, 최소 API.

## 구성

| 경로 | 내용 |
|---|---|
| `배포/site/` | 정적 사이트 (`index.html` 영문, `ko/index.html` 한글, PWA manifest·sw) |
| `배포/site/assets/engine.js` | 점수 엔진 (브라우저·서버 공용, UMD). 1단계 8문항 → 안전점수, 2단계 연결 정보 → 정밀 점수 |
| `배포/site/assets/ror-onboard.js` | 화면 동작: 1·2단계 온보딩, 암호화 저장(Encrypted Vault), 공유 카드, 피드, 영수증 |
| `배포/site/assets/ror-files.js` | 내 파일 보관함: 기관 파일을 기기에서 파싱 → 암호화 → OPFS 기본 저장 + 지정 폴더 |
| `배포/api/server.js` | Node API: `/api/compute`(무저장 계산), `/api/scores`(점수만 저장), `/api/cohort`, 삭제 |
| `배포/docker-compose.yml`, `배포/nginx.conf` | 현재 운영 구성 (KVM2): rorlabs.ai(한국어), nginx + node, Traefik 라벨 라우팅 |
| `배포/kvm4/` | 현재 운영 구성 (KVM4): staywith.tech(영어) 전용, Caddy 자동 HTTPS — [배포/kvm4/README.md](배포/kvm4/README.md) |
| `사이트_시안/` | 디자인 시안 3종, 로고 시안, 로고 SVG |
| `app/` | Android·iOS 앱(Capacitor 8). 웹 화면을 그대로 담고 푸시·GPS·공유 등만 네이티브로 — [app/README.md](app/README.md) |
| `배포/api/push-native.js` | 앱 푸시 발송(FCM HTTP v1 · APNs), 키 없으면 비활성 |
| `.github/workflows/` | 앱 빌드(Android APK/AAB, iOS) — `app/**`·`배포/site/**` 변경 시 자동 |

## 원칙

- 소득·자산·건강 입력값은 서버에 저장하지 않는다. 서버에는 가명 토큰·점수·오차 범위·위험 구간만 남는다.
- 2단계 계산은 기기에서 하는 것이 기본이며, 파일과 값은 비밀구절 키(PBKDF2 → AES-256-GCM)로 기기 안에 암호화된다.
- 점수 척도: 500점 = 제 몫만큼의 위험, 손해가 두 배가 될 때마다 −100점, 1,000점 상한.

## 배포

**현재 운영(2026-11-28~)**: rorlabs.ai(한국어)는 KVM2(Traefik), staywith.tech(영어)는 KVM4(Caddy)에서 운영한다. KVM4 구성은 [`배포/kvm4/README.md`](배포/kvm4/README.md).

rorlabs.ai(KVM2) 배포 방법: `배포/site/`를 VPS의 `/root/rorlabs_site/site/`로, `배포/api/`를 `/root/rorlabs_site/api/`로 올리고 `docker compose up -d`.
**첫 페이지 주의**: 서버의 `site/index.html`(주소 `/`)은 `ko/index.html`을 복사한 한국어판이다. 저장소의 `배포/site/index.html`은 앱에 들어가는 영어판이라 rorlabs.ai 서버에는 올리지 않는다. 올린 뒤 `curl -s https://rorlabs.ai/ | head -3`에 `lang="ko"`가 보이는지 확인한다.
정적 스크립트는 페이지의 `?v=` 버전 문자열을 올려야 브라우저가 새 파일을 받는다. `engine.js`는 `site/assets`와 `api` 두 곳에 같은 파일을 둔다.
