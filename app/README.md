# ROR Labs 모바일 앱 (Android · iOS)

`배포/site/`의 웹 화면을 그대로 Android·iOS 앱으로 감싼 Capacitor 8 프로젝트입니다.
앱 안에서는 웹과 같은 HTML/JS가 돌고, 브라우저에만 있는 기능(푸시·알림·GPS·공유·다운로드·새 탭)은 `native/native.js`가 네이티브 기능으로 바꿔 줍니다.

| 경로 | 내용 |
|---|---|
| `native/native.js`, `native/native.css` | 앱 전용 브리지. 웹에는 없는 파일이며 앱에서만 로드됨 |
| `scripts/sync.mjs` | `배포/site` → `www/` 복사 + 앱용 패치(브리지 삽입, `/`·`/ko/` → 파일 경로, `viewport-fit=cover`, sw·manifest 제거, 글자 인식 언어 파일 압축 풀기) |
| `scripts/make-assets.mjs` | Orbit 로고 SVG → 앱 아이콘·스플래시 원본 PNG, 알림 상태바 아이콘, 웹 `icons/*.png` |
| `android/`, `ios/` | 네이티브 프로젝트 (앱 ID `ai.rorlabs.app`, 이름 "ROR Labs") |
| `../.github/workflows/app-android.yml`, `app-ios.yml` | GitHub Actions 빌드 |

## 웹을 고친 뒤 앱에 반영하기

```bash
cd app
npm install          # 처음 한 번
npm run cap:sync     # 배포/site → www → android/ios 로 복사
```

웹 코드에는 앱용 훅이 세 군데만 있습니다(웹에서는 아무 영향 없음).
`ror-onboard.js`·`ror-places.js`의 `API` 기본 경로가 `window.ROR_API_BASE`를 따르고, `ror-places.js`의 푸시 세 함수(`syncSub`·`enablePush`·`disablePush`)가 `window.RORNative.push`가 있으면 그쪽으로 넘깁니다.

## 빌드

**GitHub Actions(권장)** — `app/**` 또는 `배포/site/**`가 master에 올라가면 자동 실행. Actions 탭 → 실행 → Artifacts:
- `rorlabs-android-debug-apk`: 안드로이드 폰에 바로 설치해 볼 수 있는 APK
- `rorlabs-android-release-aab`: Play Console 업로드용. 서명 시크릿이 없으면 서명 없이 만들어지고 이름이 `rorlabs-android-release-aab-UNSIGNED`가 돼요(Play Console이 받지 않음)
- `rorlabs-ios-unsigned-app`: 컴파일 확인용. 실기기 설치·TestFlight는 아래 서명 시크릿 필요
- `rorlabs-ios-screen`: 가상 아이폰에서 앱을 켠 화면 사진(`screen.png`)과 앱 기록(`app.log`)

아이폰 검증(`app-ios.yml`)은 세 가지를 봐요. 실제 아이폰용으로 컴파일되는지, 가상 아이폰에서 앱이 켜지는지, 첫 화면이 스크립트 오류 없이 열리는지예요(`scripts/ios-check.mjs`). 하나라도 안 되면 실패로 끝나요.
컴파일은 `macos-26-intel`(앱 스토어가 요구하는 Xcode 26), 켜 보기는 `macos-15-intel`의 iOS 18 가상 아이폰에서 동시에 해요. iOS 26 가상 아이폰은 GitHub 기계에서 켜지다 멈췄어요. arm64 기계(`macos-15`, `macos-26`)는 GitHub에 모자라서 15분 안에 못 받으면 빌드를 시작도 못 하고 실패로 끝났어요(2026-12-22, 12-24). 새로 올리면 앞서 기다리던 실행은 취소돼요.

**로컬** — Android는 Android Studio(JDK 21)에서 `npx cap open android`, iOS는 Mac의 Xcode 15+에서 `npx cap open ios` (Swift Package Manager 방식이라 CocoaPods 불필요).

## 스토어 제출 전에 넣어야 하는 것

1. **Android 푸시(FCM)** — Firebase 프로젝트에 Android 앱 `ai.rorlabs.app` 등록 → `google-services.json`을 `android/app/`에(로컬) 또는 시크릿 `GOOGLE_SERVICES_JSON`(CI)으로. 서버 발송용 서비스 계정 JSON은 VPS `/root/rorlabs_site/api_data/fcm-service-account.json`.
2. **iOS 푸시(APNs)** — Apple Developer에서 Key(APNs) 생성 → `.p8`를 VPS `api_data/apns-key.p8`에, `.env`에 `APNS_KEY_ID`·`APNS_TEAM_ID`. Xcode에서 Signing & Capabilities → Push Notifications 추가(엔타이틀먼트 파일은 이미 있음). 배포 빌드는 `APNS_SANDBOX=0`.
3. **Android 서명** — 키스토어 생성 후 CI 시크릿 `ANDROID_KEYSTORE_BASE64`·`ANDROID_KEYSTORE_PASSWORD`·`ANDROID_KEY_ALIAS`·`ANDROID_KEY_PASSWORD`. 버전 코드는 CI 실행 번호가 자동으로 들어감.
4. **iOS 서명·TestFlight** — 시크릿 `IOS_P12_BASE64`·`IOS_P12_PASSWORD`·`IOS_PROFILE_BASE64`·`IOS_TEAM_ID`·`ASC_KEY_ID`·`ASC_ISSUER_ID`·`ASC_KEY_BASE64`. 있으면 워크플로가 IPA를 만들어 TestFlight에 올림.
5. 스토어 등록 정보: 개인정보 처리방침 URL(rorlabs.ai에 페이지 필요), 위치 권한 사용 목적 문구(이미 Info.plist에 있음), 스크린샷.

서버 쪽은 이미 준비돼 있습니다: `/api/push/subscribe`가 `{native:{platform,token}}`를 받고, 발송은 `배포/api/push-native.js`(FCM HTTP v1 · APNs HTTP/2, 의존성 없음). 키가 없으면 등록만 되고 발송은 `unconfigured`로 남습니다. `/api/push/stats`에 `native_configured`로 상태가 보입니다.

## 앱에서 웹과 다르게 동작하는 것

- **API**: `https://rorlabs.ai/api`로 직접 호출(서버가 `https://localhost`·`capacitor://localhost` 출처에 CORS 허용).
- **`/api/…` 요청**: 웹 코드가 기본 주소 없이 `/api/…`를 불러도 `native.js`가 서버로 보냄(피드, 도로 날씨).
- **글자 인식 언어 파일**: 안드로이드 빌드가 `.gz`를 풀고 이름에서 떼어 내므로, `sync.mjs`가 미리 풀어 넣고 앱의 `ror-ocr.js`는 `gzip:false`로 찾음.
- **저장소**: `ror-*` localStorage 키를 네이티브 저장소(Preferences)에 미러링. WebView 저장소가 비워져도 첫 실행 때 복구 후 한 번 새로고침.
- **푸시**: Web Push 대신 FCM/APNs 토큰. 저장 형식은 같고 endpoint가 `native:<platform>:<token>`.
- **알림·GPS**: `Notification`은 로컬 알림 플러그인으로, `navigator.geolocation`·`permissions.query`는 Geolocation 플러그인으로 대체(권한 창은 OS 기본).
- **다운로드**(백업 JSON, 공유 카드 PNG): 캐시에 쓴 뒤 OS 공유 시트로 넘김(파일 앱·사진·드라이브에 저장 가능).
- **새 탭**(기관 사이트 열기, 외부 링크): 앱 안 브라우저 탭(Custom Tabs / SFSafariViewController).
- **뒤로 가기**(Android): 모달이 열려 있으면 페이지의 history 처리로 모달 안에서 한 단계, 루트에서는 종료.
- **없는 것**: 서비스 워커·manifest(앱이라 불필요), 데스크톱 전용 폴더 연결(File System Access API)은 폰에서는 원래 없음.

## 알려진 한계

- 앱이 꺼진 상태의 위치 학습은 하지 않음(웹과 동일하게 앱이 열려 있을 때만 샘플링). 백그라운드 위치는 스토어 심사 부담이 커서 일부러 넣지 않음.
- iOS는 실기기·TestFlight 테스트를 Mac 또는 위 서명 시크릿으로만 할 수 있음. 이 저장소만으로는 컴파일 확인까지.
- Android 앱은 Android 7.0(API 24)+, iOS는 15+.

## 숙박시설 안전 알림 (native geofences, 2026-09-29)

- 웹 `배포/site/assets/ror-building.js`가 알림을 켜면 `window.RORNative.geofence.enable(list, 60)`을 부른다.
  list = `/assets/lodging/alerts.json`(스프링클러 없음·대형화재 취약대상 숙박시설, 좌표 있는 곳만)에서 만든 `{id, lat, lon, title, body}`.
- **Android** `app/android/app/src/main/java/ai/rorlabs/app/`: `RorGeofencePlugin`(권한: 위치 → 백그라운드 위치 → 알림),
  `GeofenceStore`(가까운 90곳 + 2 km 갱신 영역, 후보는 `files/ror-geofence.json`), `GeofenceReceiver`(진입 알림, 건물당 하루 1회·하루 3회,
  갱신 영역 이탈 시 다시 고름), `GeofenceBootReceiver`(재부팅·업데이트 후 재등록). 의존성 `play-services-location:21.3.0`.
- **iOS** `app/ios/App/App/RorGeofence.swift`: `RorGeofenceManager`(가까운 19곳 + 갱신 영역, 앱이 꺼져 있어도 지역 이벤트로 깨어남 —
  `AppDelegate`에서 시작 시 생성), `RorGeofencePlugin`, `MainViewController`(플러그인 등록, `SceneDelegate`가 사용).
  Info.plist에 "항상 허용" 위치 권한 문구 추가.
- 위치와 방문 기록은 기기 밖으로 나가지 않는다. 스토어 심사에서 백그라운드 위치 사용 사유(숙박시설 화재 안전 알림)를 적어야 한다.
- 로컬 Android 빌드: 한글 경로·구글 드라이브 폴더에서는 Capacitor/Gradle이 폴더를 못 지워 실패할 수 있다.
  `D:\Claude\.tools\appbuild\`로 복사 → `attrib -R /S /D` → `npx cap sync android` → `gradlew assembleDebug`로 빌드함.
- **2026-09-29 꺼 둠**: 사용자 요청으로 숙박시설 자료와 알림을 뺐다. 네이티브 코드(플러그인·Store·Receiver·Swift)와 `RORNative.geofence` 브리지는 남겨 두었지만
  AndroidManifest의 receiver 등록·`ACCESS_BACKGROUND_LOCATION`·`RECEIVE_BOOT_COMPLETED`와 iOS Info.plist의 "항상 허용" 문구는 지웠다(심사 대비).
  다시 쓰려면 이 세 가지를 되살리고 웹에서 후보 목록을 넘기면 된다.

## 마음·관계 (SNS)

안드로이드 앱은 웹의 마음·관계 화면을 돕는 네 가지를 해요. `rorlabs/sns` 폴더 연결(SAF), 다른 앱에서 내보낸 파일 공유 받기, SNS 이용시간 모으기, 내보내기 알림이에요.

### 이용 기록 접근을 쓰는 이유

- `PACKAGE_USAGE_STATS`(휴대폰 설정의 "이용 기록 접근")로 SNS 앱 9개(`SnsPackages.java`)의 하루 이용 분과 밤 이용 분(23시 이후, 5시 전)만 읽어요. 다른 앱, 화면 내용, 메시지는 읽지 않아요. `QUERY_ALL_PACKAGES`와 접근성 서비스는 쓰지 않아요.
- 읽은 숫자는 내가 고른 폴더의 `sns/screentime/YYYY-MM-<기기>.json`에 적고, 우리 서버로 보내지 않아요. 다른 기기와 맞추기를 켠 경우에만 비밀구절로 잠가 서버가 열 수 없는 사본으로 맡겨요.
- 동의 화면에서 이 서비스를 끄면 모으기를 멈춰요. 설정에서 권한을 끄면 앱은 더 읽지 못해요.
- 블로그는 이용자가 직접 적은 네이버 블로그·티스토리의 공개 RSS 주소만 30일마다 받아 `sns/blog/`에 저장해요. 우리 서버를 거치지 않아요.

### Play Console, 데이터 보안(Data safety) 양식

- 앱 활동(앱 이용시간)과 파일: 기기에서만 처리해요. 수집으로 보내는 항목이 없어요.
- 동기화(다른 기기와 맞추기)를 켠 경우에만, 이용자 비밀구절로 암호화한 덩어리(서버가 열 수 없음)를 서버에 보관해요. 열쇠는 서버로 가지 않아요.
- 제3자와 공유하지 않아요.
- 블로그 받기는 이용자가 직접 적은 네이버 블로그·티스토리의 공개 주소로 휴대폰이 보내는 요청이에요. 이용자가 주소를 적은 경우에만 해요.
- 삭제할 수 있어요. 이용자가 동기화를 끄고 삭제하면 서버의 칸이 지워지고, 폴더의 파일은 이용자가 직접 지워요.
- 전송 중 암호화: 예(HTTPS). 이용자가 삭제를 요청하는 방법: 앱 안에서 삭제.

### 권한 선언 문구(PACKAGE_USAGE_STATS)

> 이용자가 직접 켠 마음·관계 기록을 위해, SNS 앱 9개의 하루 이용 시간과 밤 이용 시간만 읽어요. 읽은 숫자는 이용자의 휴대폰 폴더에 저장하고 서버로 보내지 않아요. 다른 기기와 맞추기를 켠 경우에만 비밀구절로 잠가 서버가 열 수 없는 사본으로 맡겨요. 이용자가 동의 화면이나 휴대폰 설정에서 언제든 끌 수 있어요.

### 로컬 빌드(Gradle)

한글 사용자 폴더 경로가 Gradle 테스트 작업자를 깨뜨려서, 아래처럼 영문 경로에서 빌드해요.

1. `app/`을 `D:\Claude\.tools\appbuild\`로 복사하고 `attrib -R /S /D`로 읽기 전용을 풀어요.
2. `npx cap sync android`
3. 환경 변수를 정하고 `gradlew assembleDebug testDebugUnitTest`를 실행해요: `GRADLE_USER_HOME=D:\Claude\.tools\gradle`, `TEMP`·`TMP=D:\Claude\.tools\tmp`, `ANDROID_HOME`, `JAVA_HOME`.
4. 끝나면 `gradlew --stop`으로 데몬을 멈춰요.
