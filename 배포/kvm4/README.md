# KVM4 배포 구성 (Hostinger VPS srv2202475, 2.25.243.236, 미국 보스턴)

**staywith.tech(영어) 전용**이다. 2026-11-27에 rorlabs.ai(한국어)도 이 서버로 옮겼다가, 2026-11-28에 다시 KVM2로 되돌렸다. rorlabs.ai는 KVM2(srv1905567, 187.52.118.77)에서 Traefik + 도커로 운영하며, 구성은 상위 `../docker-compose.yml`·`../nginx.conf`다 (서버 경로 `/root/rorlabs_site/`, 컨테이너 `rorlabs_ai_web`/`rorlabs_ai_api`).

| 사이트 | 도메인 | 서버 | 정적 폴더 | API 데이터 |
|---|---|---|---|---|
| 영어 | staywith.tech | KVM4 | `site_en` | `data_en` |
| 한국어 | rorlabs.ai | KVM2 | `site` | `api_data` |

KVM4 서버 경로는 `/root/ror_sites/`.

## 서버 위치 이전 이력

- 2026-11-29: 말레이시아(쿠알라룸푸르, 구 IP 187.127.119.188)에서 **미국 보스턴(Boston 2)**으로 이전했다. Hostinger는 VPS 위치를 제자리에서 바꾸지 못해 hPanel의 서버 위치 변경 = **재설치**였다 (데이터·스냅샷 삭제, IP 변경). 백업을 KVM2로 받아 두었다가 새 서버(Ubuntu 26.10, Docker 29.7.2 + compose v2, Ubuntu 패키지)에 `/root/ror_sites`와 Caddy 볼륨(`ror_sites_caddy_data`, `ror_sites_caddy_config`)을 복원하고 `docker compose up -d`로 올린 뒤 DNS를 바꿨다.
- 미국 서부(피닉스)는 선택할 수 없다. Hostinger 답변상 피닉스는 OpenVZ라 KVM 플랜과 호환되지 않고, KVM에서 선택 가능한 미국은 보스턴뿐이다.
- **위치 변경은 마지막 변경일로부터 30일 뒤에 다시 가능하다** (2026-11-29 기준 다음 변경 가능일: 2026-12-29 이후). 재설치 때마다 이 절차를 반복해야 하니 위치는 신중히 정한다.

## 파일

| 파일 | 내용 |
|---|---|
| `docker-compose.yml` | caddy + nginx + node (영어 사이트) |
| `Caddyfile` | 현재 운영 설정. 자동 HTTPS(Let's Encrypt), `www`는 루트로 영구 리다이렉트 |
| `nginx.conf` | 정적 사이트 설정 |
| `setup.py` | 사본에서 두 사이트(영어·한국어) 구성을 한 번에 만드는 스크립트. 한국어 부분은 이전 이력용이라 지금은 영어 사이트만 쓴다 |

## 환경변수 (`/root/ror_sites/.env`, 저장소에 넣지 않는다, 권한 600)

- 영어 API: `PUSH_ADMIN_KEY_EN`, `RESEND_API_KEY_EN`, `MAIL_FROM_EN`
- `RESEND_API_KEY_EN`은 staywith.tech 도메인 전용 "발송 전용" 키를 쓴다. 비어 있으면 메일 발송이 꺼진다.
- KVM4 `.env`에는 한국어 API 값(`PUSH_ADMIN_KEY`, `RESEND_API_KEY` 등)이 남아 있지만 쓰이지 않는다. 한국어 API의 실제 값은 KVM2 `/root/rorlabs_site/.env`에 있다.

## DNS · 메일

- staywith.tech: Hostinger DNS. `@` A → 2.25.243.236 (TTL 300), `www` CNAME → staywith.tech, Resend 인증용 `resend._domainkey`(TXT)·`send`(MX, TXT)·`rsend`(CNAME)
- rorlabs.ai: Porkbun DNS. `@`, `*` A → 187.52.118.77 (KVM2, TTL 600). Resend 인증 레코드는 기존 그대로
- Resend 도메인: rorlabs.ai(ap-northeast-1), staywith.tech(us-east-1) 둘 다 verified

## 참고

- 안드로이드 앱의 API 주소는 `https://rorlabs.ai`이며 이전과 무관하게 그대로 동작한다.
- rorlabs.ai를 옮길 때 데이터(`accounts.json`, `server-key.json`, `vapid.json` 등)를 통째로 같이 옮겨야 한다. 두 서버의 API를 동시에 켜 두면 기상특보 푸시가 중복되므로, 옮길 때는 한쪽 API를 먼저 멈춘다.
- 2026-11-29 재설치 이후 KVM4의 `/root/backup/`은 이전 백업에서 복원한 사본이다. 위치 이전 직전 전체 백업은 KVM2 `/root/kvm4_backup_20261129/`(`ror_sites.tgz`, `caddy_data.tgz`, `caddy_config.tgz`, `SHA256SUMS`)에 있다. `/root/backup/`에 이전 당시 KVM2 사이트 백업, 한국어 데이터 최종본(`rorlabs_ai_data_ko_final_20261128.tgz`), 배포 스크립트가 있다. 서버의 `site_ko/`, `data_ko/`, `docker-compose.yml.bak_20261128`, `Caddyfile.bak_20261128`도 남아 있다.
- **도메인 잠금**: `site/assets/ror-core.js`는 난독화 시 `domainLock`(`배포/tools/build-public.js`)에 적힌 도메인에서만 동작하고, 그 밖의 도메인에서는 `about:blank`로 이동해 화면이 하얗게 된다. 새 도메인을 붙이면 목록에 추가하고 다시 빌드한다 (2026-11-27 staywith.tech 추가). 배포본 재현: `cd 배포/tools && SEED=20261127 npm run build:public` (sha256 `7e8ab9cf…`). 파일 이름의 `?v=`를 올려 브라우저 캐시를 갱신한다.
