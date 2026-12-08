# Legal Cleanup (location on the device only, privacy officer line) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rorlabs.ai stops sending location coordinates anywhere. The district is found on the device from a boundary file, the GPS building button goes, the CSP blocks OpenStreetMap, and the privacy policy matches (privacy officer line, location wording, a dated notice). A KISA inquiry draft is written for the operator to send.

**Architecture:**
- A build script turns an open boundary dataset into one generated browser file, `site/assets/kr-districts.js`. It is a UMD module that holds simplified 시·군·구 polygons and a `find(lat, lon)` lookup.
- `ror-places.js` loads that file only on first use and calls `find` instead of OpenStreetMap.
- The CSP list in `tools/csp.js` drops OpenStreetMap, and `--write` rewrites both nginx files.

**Tech Stack:** plain browser JS (ES5 style, as in the existing files), Node build scripts, `node:test`.

**Spec:** `배포/docs/superpowers/specs/2026-12-08-legal-cleanup-design.md`

## Global Constraints

- **No coordinates leave the device.** After this plan:
  - no file under `배포/site/` contains `nominatim` or `openstreetmap`;
  - no request built from `latitude`/`longitude` remains;
  - `tools/csp.js` `connect-src` is exactly `["'self'"]`.
- **District names** must equal `api/engine.js` `KR_REGIONS` exactly:
  - every 시·도 key and every 시·군·구 from `regionList(sido)`, with the `*` removed;
  - cities marked `*` (수원시, 고양시, 용인시, 화성시, 창원시) and other cities that have 구 appear as the city, with their 구 merged.
  - The set of (sido, sgg) pairs in the data must equal the set in `KR_REGIONS`: no missing pairs, no extra pairs.
- **The boundary file is never loaded on first paint.**
  - It is not referenced by `site/index.html`, `site/ko/index.html` or the `SHELL` list in `site/sw.js`.
  - It is loaded at most once per page, on the first location lookup.
- **Section 11 line**, exactly: `개인정보 보호 담당(대표) · rorlabs@naver.com`.
- **Top notice date:** 2026년 12월 8일.
- **Versions:** bump `20261208f` → `20261208g` and `rorlabs-ko-v48` → `rorlabs-ko-v49` everywhere, including the tests that pin them. If master already uses those values, take the next free ones.
- **Don't touch:** never `api/model.js`, `.claude/` or `.superpowers/`.
- **Commits:** conventional commits with no attribution lines. No push, no deploy.
- **Network:** downloading the public boundary dataset during the build is allowed (public data, no user data sent). Cache raw downloads in `배포/tools/.cache/` and add that path to `.gitignore`.

## Review Focus

1. **A point just off the coast or across the border** (sea near Busan, Tokyo) must give `null`, so the existing "pick it yourself" path runs. It must not return the nearest district. Task 1 test: `points outside every district give null`.
2. **The boundary file fails to load** (offline, blocked). The person sees the existing failure message. The next try loads again, because a failed load is not cached. Task 2 test: `a failed boundary load is retried`.
3. **A district missing from the data** would make that district impossible to detect. Task 1 test: `every KR_REGIONS district is present exactly once`.
4. **First paint gets slower** if the file is listed in the page or the SW shell. Task 2 test: `the boundary file is not on first paint`.
5. **"Learn home/work" calls `locate()` repeatedly.** The file must load once, and the per-cell cache must stay. Task 2 test: `the boundary file loads once`.

---

### Task 1: District boundaries on the device

**Files:**
- Create: `배포/tools/build-districts.js` (build script), output `배포/site/assets/kr-districts.js` (generated, committed).
- Modify: `.gitignore` (add `배포/tools/.cache/`).
- Test: `배포/tools/test/districts.test.js`.

**Interfaces:**
- **Produces:** `배포/site/assets/kr-districts.js`, a UMD module.
  - In the browser it sets `window.RORDistricts`. In Node it is `module.exports`.
  - Shape: `{ version: string, source: string, find(lat: number, lon: number) → {sido: string, sgg: string} | null, pairs() → [sido, sgg][] }`.
  - `find` returns `null` for non-finite input and for points outside every polygon.

- [ ] **Step 1: Choose the source and record it.** Pick an openly licensed 시·군·구 (or 읍·면·동, to merge) boundary dataset that allows redistribution and matches `KR_REGIONS`.
  - Prefer one dated before the July 2026 인천 reorganisation, or one you can map back without guessing.
  - If its names differ from `KR_REGIONS` (for example a newer 인천 split), add an explicit alias map in the build script. Each alias gets a comment saying why.
  - Write the source name, URL, date and license into the generated file's `source` field and its header comment.
- [ ] **Step 2: Write the failing tests** in `districts.test.js`. Require the generated file through Node.
  - `known places map to their district`, as table-driven `deepEqual`:
    - 서울시청 `37.5663, 126.9779` → `{sido:'서울특별시', sgg:'중구'}`
    - 강남구청 `37.5172, 127.0473` → `{sido:'서울특별시', sgg:'강남구'}`
    - 해운대 `35.1587, 129.1604` → `{sido:'부산광역시', sgg:'해운대구'}`
    - 수원시청 `37.2636, 127.0286` → `{sido:'경기도', sgg:'수원시'}`
    - 군위군청 `36.2428, 128.5728` → `{sido:'대구광역시', sgg:'군위군'}`
    - 세종시청 `36.4800, 127.2890` → `{sido:'세종특별자치시', sgg:'세종시'}`
    - 인천시청 `37.4563, 126.7052` → `{sido:'인천광역시', sgg:'남동구'}`
    - 전주시청 `35.8242, 127.1480` → `{sido:'전북특별자치도', sgg:'전주시'}`
    - 제주공항 `33.5104, 126.4914` → `{sido:'제주특별자치도', sgg:'제주시'}`
  - `points outside every district give null`: sea `34.0, 125.0`; Tokyo `35.68, 139.76`; sea off Busan `35.0, 129.5`; `NaN, 127`.
  - `every KR_REGIONS district is present exactly once`: build the set of pairs from `require('../../api/engine.js')` `KR_REGIONS` and `regionList`. Compare it with `RORDistricts.pairs()`.
  - `the file stays small`: `fs.statSync(...).size` is below `600 * 1024`.
- [ ] **Step 3: Run the tests and check they fail.** `cd 배포/tools && node --test test/districts.test.js`. Expected: FAIL (module not found).
- [ ] **Step 4: Build it.** Write `build-districts.js` (`node tools/build-districts.js` downloads to `tools/.cache/`, then writes the asset). It must:
  - merge polygons up to the `KR_REGIONS` unit;
  - simplify (about 100 m tolerance);
  - round coordinates to 4 decimals;
  - store a bounding box per district for a fast pre-check;
  - emit `find` as even-odd ray casting over the rings, honouring holes.
  - Run it.
- [ ] **Step 5: Run the tests and check they pass.** The same command. Expected: PASS. Report the file size and the district count.
- [ ] **Step 6: Commit** `build-districts.js`, `kr-districts.js`, `districts.test.js` and `.gitignore` as `feat: 시·군·구 경계를 기기 안에서 찾는 자료 (kr-districts.js)`.

### Task 2: Use it, and stop every coordinate request

**Files:**
- Modify: `배포/site/assets/ror-places.js`:
  - `geocode` (about lines 100–105): use the new file instead of OpenStreetMap;
  - drop `matchSido`/`matchSgg` if they become unused;
  - add a versioned constant next to the other top-level constants: `DISTRICTS_URL='/assets/kr-districts.js?v=20261208f'`. Task 3 bumps it with the rest.
- Modify: `배포/site/assets/ror-building.js`: remove the "지금 위치로" button (about line 65) and its handler (about lines 92–100). Remove the `here` and `denied` strings in ko and en if nothing else uses them.
- Modify: `배포/tools/csp.js:54` (`connect-src` → `["'self'"]`), then run `node tools/csp.js --write` to update `nginx.conf` and `kvm4/nginx.conf`.
- Test:
  - `배포/tools/test/csp.test.js:82` expects `["'self'"]`;
  - new `배포/tools/test/location-device.test.js`.

**Interfaces:**
- **Consumes:** `window.RORDistricts.find(lat, lon)` from Task 1.
- **Produces:** `geocode(c)` still resolves to `{sido, sgg}`, and still rejects with `'nomatch'` when `find` returns `null`, so every caller keeps working.

- [ ] **Step 1: Write the failing tests** in `location-device.test.js`, plus the csp test change.
  - `no site file talks to OpenStreetMap`: no file under `site/` matches `/nominatim|openstreetmap/i`.
  - `the building finder has no location button`: `ror-building.js` has no `geolocation` and no `'지금 위치로'`.
  - `the boundary file is not on first paint`: `site/index.html`, `site/ko/index.html` and `site/sw.js` do not contain `kr-districts`.
  - `places loads the boundary file by its versioned URL`: `ror-places.js` contains `DISTRICTS_URL='/assets/kr-districts.js?v=` followed by the same version as `ror-places.js` itself in `site/ko/index.html`.
  - `the boundary file loads once` and `a failed boundary load is retried`: run `ror-places.js`'s loader in a `vm` with a fake `document` whose `createElement('script')` records each `src`, and fire `onload` or `onerror`.
    - Two `geocode` calls after one successful load add one script.
    - After an `onerror`, the next call adds a script again.
    - If the loader is not reachable from outside, export it for tests the way other files here do (look for an existing `__test` hook pattern), or split it into a small named function. Pick the least invasive option.
- [ ] **Step 2: Run the tests and check they fail.** `cd 배포/tools && node --test test/location-device.test.js test/csp.test.js`.
- [ ] **Step 3: Implement it.**
  - `geocode(c)` keeps the per-cell cache key. It awaits the memoised loader, then calls `RORDistricts.find(c.latitude, c.longitude)`.
  - `null` → throw `'nomatch'`.
  - The loader promise resets on error.
  - Then remove the building button and update `csp.js`, and run `--write`.
- [ ] **Step 4: Run everything and check it passes.** `cd 배포/tools && node --test test/` and `node check-site.js`.
- [ ] **Step 5: Commit** as `feat: 위치 좌표를 밖으로 보내지 않기 — 지역은 기기 안에서 찾고, 건물 찾기 위치 버튼과 OpenStreetMap 허용을 뺌`.

### Task 3: Privacy policy, KISA draft, versions

**Files:**
- Modify: `배포/site/privacy.html`:
  - in section 5's table, remove the OpenStreetMap Nominatim row (about line 118);
  - make every sentence about location say coordinates are computed on this device and sent nowhere (check sections 2, 3 and 5, and the 12월 8일 week notice wording);
  - set section 11's first line to the exact text in Global Constraints;
  - add a top notice in the style of the existing ones: `위치를 다루는 방식(2번, 5번)과 개인정보 보호책임자 표시(11번)는 2026년 12월 8일에 바꿨어요. 이제 위치 좌표는 이 기기에서만 계산하고 어디로도 보내지 않아요.`
  - Also grep `terms.html` for location or OpenStreetMap wording, and fix it the same way if any.
- Create: `배포/docs/2026-12-08-위치정보-질의-초안.md`, the KISA inquiry draft, in Korean, polite, about one page. It covers:
  - what the service does;
  - how location is used now (computed in the browser only, no coordinates stored or sent; the risky-place visit log keeps only place names and times on the device, for 90 days);
  - plainly, that until this change two features sent coordinates from the browser to OpenStreetMap, and the dates;
  - questions: (1) is this a 위치기반서비스사업 that needs 신고 under 제9조 or 제9조의2; (2) if yes, which duties apply when nothing leaves the device; (3) does the earlier period need any action.
  - Leave `[운영자 이름/상호]` and `[보낸 날짜]` placeholders.
- Modify: version strings everywhere (`site/*.html`, `site/ko/index.html`, `site/sw.js`, `ror-week.js` `POINTS_URL`, `ror-places.js` `DISTRICTS_URL`, `tools/check-site.js`). Fix the pinning tests (grep `20261208f` and `rorlabs-ko-v48` under `tools/`).
- Test: add to `배포/tools/test/location-device.test.js`:
  - `the policy names the privacy officer by role`: includes `개인정보 보호 담당(대표) · rorlabs@naver.com`, and no longer includes `Nominatim`;
  - `the policy dates the change`: includes `2026년 12월 8일에 바꿨어요`.

- [ ] **Step 1:** Write the two policy tests and check they fail.
- [ ] **Step 2:** Edit `privacy.html` (and `terms.html` if needed). Write the draft. Bump the versions.
- [ ] **Step 3:** Run `cd 배포/tools && node --test test/` and `node check-site.js`. Everything must pass.
- [ ] **Step 4:** Commit as `docs: 처리방침 — 위치는 기기 안에서만, 개인정보 보호 담당 표시; 위치정보 질의 초안 (20261208g)`.
