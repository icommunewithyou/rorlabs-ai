# KVM4 배포 구성 (Hostinger VPS srv2202475, 187.127.119.188)

2026-11-27부터 두 사이트를 이 서버 한 대에서 도커로 운영한다. 기존 KVM2(Traefik)의 rorlabs.ai는 이전 후 삭제했다.

| 사이트 | 도메인 | 정적 폴더 | API 데이터 |
|---|---|---|---|
| 영어 | staywith.tech | `site_en` | `data_en` |
| 한국어 | rorlabs.ai (`/`, `/ko/` 모두 한국어) | `site_ko` | `data_ko` |

서버 경로는 `/root/ror_sites/`. 같은 `api/` 코드를 두 API 컨테이너가 읽기 전용으로 공유한다.

## 파일

| 파일 | 내용 |
|---|---|
| `docker-compose.yml` | caddy + (nginx, node) × 2 |
| `Caddyfile` | 현재 운영 설정. 두 도메인 모두 자동 HTTPS(Let's Encrypt), `www`는 루트로 영구 리다이렉트 |
| `nginx.conf` | 정적 사이트 공통 설정 |
| `setup.py` | 이 저장소의 `배포/`(또는 KVM2에서 받은 사본)에서 위 구성을 만드는 스크립트 |

## 환경변수 (`/root/ror_sites/.env`, 저장소에 넣지 않는다, 권한 600)

- 한국어 API: `PUSH_ADMIN_KEY`, `RESEND_API_KEY`, `MAIL_FROM`, `DATA_GO_KR_KEY`, `JUSO_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `APNS_SANDBOX`
- 영어 API: `PUSH_ADMIN_KEY_EN`, `RESEND_API_KEY_EN`, `MAIL_FROM_EN`
- 영어 API의 `RESEND_API_KEY_EN`은 staywith.tech 도메인 전용 "발송 전용" 키를 쓴다. 비어 있으면 메일 발송이 꺼진다.

## 처음부터 다시 만들 때

1. 서버에 이 저장소의 `배포/` 사본(`site/`, `api/`, `api_data/`, `.env`)을 둔다. 예: `/root/kvm2_src`
2. `SRC=/root/kvm2_src R=/root/ror_sites python3 setup.py` (이 폴더의 `docker-compose.yml`·`Caddyfile`·`nginx.conf`를 함께 복사한다)
3. `cd /root/ror_sites && docker compose up -d` (DNS가 이 서버를 가리키면 인증서가 자동 발급된다)

`setup.py`가 하는 일: 영어 사이트의 언어 자동 이동 제거와 canonical/hreflang·sitemap·robots를 staywith.tech 기준으로 수정, 한국어 사이트는 루트(`/`)와 `/ko/` 모두 한국어로 만들고 canonical을 rorlabs.ai로 수정, 두 사이트의 서비스워커 캐시 이름 분리, API `SITES`에 staywith.tech 허용 추가(이미 반영돼 있으면 건너뜀).

## DNS · 메일

- staywith.tech: Hostinger DNS. `@` A → 187.127.119.188, `www` CNAME → staywith.tech, Resend 인증용 `resend._domainkey`(TXT)·`send`(MX, TXT)·`rsend`(CNAME)
- rorlabs.ai: Porkbun DNS. `@`, `*` A → 187.127.119.188 (TTL 600). Resend 인증 레코드는 기존 그대로
- Resend 도메인: rorlabs.ai(ap-northeast-1), staywith.tech(us-east-1) 둘 다 verified

## 참고

- 안드로이드 앱의 API 주소는 `https://rorlabs.ai`이며 이전 후에도 그대로 동작한다.
- 상위 `../docker-compose.yml`(Traefik 라벨, 컨테이너 `rorlabs_ai_web`/`rorlabs_ai_api`)은 이전 KVM2용이다.
- **도메인 잠금**: `site/assets/ror-core.js`는 난독화 시 `domainLock`(`배포/tools/build-public.js`)에 적힌 도메인에서만 동작하고, 그 밖의 도메인에서는 `about:blank`로 이동해 화면이 하얗게 된다. 새 도메인을 붙이면 목록에 추가하고 다시 빌드한다 (2026-11-27 staywith.tech 추가). 배포본 재현: `cd 배포/tools && SEED=20261127 npm run build:public` (sha256 `7e8ab9cf…`). 파일 이름의 `?v=`를 올려 브라우저 캐시를 갱신한다.
