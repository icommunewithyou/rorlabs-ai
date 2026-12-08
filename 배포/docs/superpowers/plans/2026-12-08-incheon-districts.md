# Incheon New Districts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rorlabs.ai shows Incheon's 2026-07-01 districts (제물포구, 영종구, 서해구, 검단구 instead of 중구, 동구, 서구), finds them from location, and gives them statistics borrowed from the former district.

**Architecture:**
- `api/engine.js` holds the district list (`KR_REGIONS`) and one alias table (`KR_ALIAS`). Every district data lookup goes through one helper that falls back to the former district. The public `site/assets/ror-core.js` is rebuilt from it.
- `kr-districts.js` is rebuilt with the new boundaries.
- The hotspot table is re-keyed by place coordinates.
- The UI tells people when a saved district is retired, and when a new district's statistics are borrowed.

**Tech Stack:** plain browser JS (ES5 style), Node build scripts, `node:test`, `javascript-obfuscator` through `cd 배포/tools && npm run build:public`.

**Spec:** `배포/docs/superpowers/specs/2026-12-08-incheon-districts-design.md`

## Global Constraints

- **Incheon list, exactly:** `'인천광역시': '제물포구 영종구 미추홀구 연수구 남동구 부평구 계양구 서해구 검단구 강화군 옹진군'`. No other 시·도 changes.
- **Alias table, exactly** (new key → former district name, same 시·도):
  - `'인천광역시|제물포구': '동구'`
  - `'인천광역시|영종구': '중구'`
  - `'인천광역시|서해구': '서구'`
  - `'인천광역시|검단구': '서구'`
- **Old data keys stay.** `인천광역시|중구`, `|동구`, `|서구` are never deleted from any data table. A saved old pick must score exactly as it does today.
- **The public build:** after any change to `api/engine.js` or `web-src/ror-core.js`, run `cd 배포/tools && npm run build:public` and commit the new `site/assets/ror-core.js`. Never commit a `TEST=1` build.
- **Copy (ko / en)**, exactly:
  - retired: `인천 구가 2026년 7월에 바뀌었어요. 다시 골라 주세요.` / `Incheon's districts changed in July 2026. Please pick yours again.`
  - borrowed: `{new}의 지역 통계는 아직 옛 {old} 자료를 써요.` / `Statistics for {new} still use the former {old} data.`
- **Versions:** `20261208g` → `20261208h`, `rorlabs-ko-v49` → `rorlabs-ko-v50`, everywhere under `배포/site` and `배포/tools` (the same places the last bump touched, including `DISTRICTS_URL` and `POINTS_URL`). If master already uses those, take the next free ones.
- **Page writes:** never innerHTML in code you add.
- **Don't touch:** `api/model.js`, `.claude/`, `.superpowers/`, `배포/tools/.env`.
- **Commits:** conventional commits with no attribution lines. No push, no deploy.

## Review Focus

1. **A person who saved 인천 서구 before July** must keep the same numbers until they re-pick. Task 2 test: `old Incheon names still score as before`.
2. **The onboarding select with a retired saved value** must not silently show a blank and let the old value pass as if chosen. Task 3 test: `a retired saved district asks to pick again`.
3. **Hotspot text for a new district has no last-year figure** (`prev` is unknown after the split). The sentence must drop the comparison, not print `undefined` or `NaN`. Task 2 test: `a re-keyed hotspot entry reads without a last-year figure`.
4. **Weather warnings for Incheon** still reach people with a new district. Task 2 test: `Incheon warnings cover the new districts`.
5. **A border point near the new 서해구/검단구 line** maps to one district, never both or neither. It is covered by Task 1's exact-pairs test plus the known points.

---

### Task 1: New district list and boundaries

**Files:**
- Modify: `배포/api/engine.js:33` (the Incheon line of `KR_REGIONS`).
- Modify: `배포/tools/build-districts.js` (source vintage, or the dong split below).
- Regenerate: `배포/site/assets/kr-districts.js`, `배포/site/assets/ror-core.js` (`npm run build:public`).
- Test: `배포/tools/test/districts.test.js`.

**Interfaces:**
- **Produces:** `KR_REGIONS['인천광역시']` as in Global Constraints, and `RORDistricts.find` returning the new names.

- [ ] **Step 1: Write the failing tests** in `districts.test.js`.
  - `KR_REGIONS has Incheon's 2026 districts`: `assert.equal(KR_REGIONS['인천광역시'], '제물포구 영종구 미추홀구 연수구 남동구 부평구 계양구 서해구 검단구 강화군 옹진군')`.
  - `new Incheon districts are found`, as `deepEqual` rows with `sido:'인천광역시'`:
    - 동인천역 `37.4752, 126.6327` → `제물포구`
    - 송림동 `37.4739, 126.6432` → `제물포구`
    - 운서역 `37.4925, 126.4935` → `영종구`
    - 인천공항 여객터미널 `37.4490, 126.4510` → `영종구`
    - 서구청 `37.5455, 126.6760` → `서해구`
    - 경서삼거리 `37.5524, 126.6502` → `서해구`
    - 검단우체국 부근 `37.6029, 126.6597` → `검단구`
    - 인천시청 `37.4563, 126.7052` → `남동구` (stays)
  - The existing `every KR_REGIONS district is present exactly once` test needs no change. It now demands the new pairs.
- [ ] **Step 2: Run them and check they fail.** `cd 배포/tools && node --test test/districts.test.js`.
- [ ] **Step 3: Change `KR_REGIONS`.** Then rebuild the boundaries:
  - If `vuski/admdongkor` has a vintage dated on or after 2026-07-01 with the new 구, pin it the same way (commit + sha256) and use it.
  - Otherwise keep ver20260401. In `build-districts.js` add a commented map from each old 인천 중구·동구·서구 행정동 to its new 구, using exactly the dong lists in the spec. Any old 중구·동구·서구 dong not in the lists stops the build with its name.
  - Write the chosen method into the file's `source` field and header.
  - Run `node tools/build-districts.js`, then `cd tools && npm run build:public`.
- [ ] **Step 4: Run everything and check it passes.** `cd 배포/tools && node --test test/` and `node check-site.js`. Report the asset size.
- [ ] **Step 5: Commit** as `feat: 인천 새 구(제물포·영종·서해·검단) — 지역 목록과 경계 자료`.

### Task 2: Borrowed statistics, hotspots, warnings

**Files:**
- Modify: `배포/api/engine.js`:
  - add `KR_ALIAS` and `districtKey(sido, sgg)`;
  - route the lookups at about lines 79 (`RD.d`), 148 (`HD.d`) and 242 (`FD.d`) through it, plus any other `sido + '|' + sgg` data lookup in the file;
  - export both.
- Modify: `배포/api/roadwx.js:26,31` (same helper, through `require('./engine.js')`).
- Modify: `배포/site/assets/ror-risk.js:291` (hotspot key):
  - use `E.districtKey` when present;
  - make `hsP` (ko about line 69, en about 153) drop the last-year comparison when `o.prev` is not a number.
- Create: `배포/tools/rekey-hotspots.js`.
  - It exports `rekeyIncheon(d, find)` and runs on `site/assets/hotspot-data.js` when called directly.
  - Call it from `tools/build-hotspots.js` before it writes, so future builds keep the split.
- Regenerate: `site/assets/hotspot-data.js`, `site/assets/ror-core.js`.
- Test: new `배포/tools/test/incheon.test.js`.

**Interfaces:**
- **Consumes:** Task 1's `KR_REGIONS` and `RORDistricts.find`.
- **Produces:**
  - `E.KR_ALIAS`: the object in Global Constraints.
  - `E.districtKey(sido: string, sgg: string|null) → string|null`:
    - It returns `sido + '|' + (KR_ALIAS[sido+'|'+sgg] || sgg)`, or `null` when `sgg` is empty.
    - Data lookups use it only as a fallback: try the exact key first, then the alias. Old keys still hit directly.
  - `rekeyIncheon(d, find) → d'`:
    - It returns a new object. The old keys are kept.
    - For each of `인천광역시|중구`, `|동구`, `|서구`, every `top` place `[name, ocrn, dth, …, lat, lon]` goes to the key of `find(lat, lon)`.
    - Each new key gets `n` = the count, `ocrn` = the sum of `[1]`, `dth` = the sum of `[2]`, `top` = its places, and no `prev`.
    - New districts with no places get `{n:0, ocrn:0, dth:0, top:[]}`.

- [ ] **Step 1: Write the failing tests** in `incheon.test.js`.
  - `the alias table is exact`: `deepEqual(E.KR_ALIAS, {…})`, the four pairs from Global Constraints.
  - `new Incheon districts borrow the former district's statistics`: for each pair `[제물포구,동구]`, `[영종구,중구]`, `[서해구,서구]`, `[검단구,서구]`, `E.stage1` on the same base answers with the new and the old `sgg` gives equal numeric outputs. Compare the result with its `sgg` echo removed.
  - `old Incheon names still score as before`: for `중구`, `동구`, `서구`, `E.districtKey('인천광역시', g) === '인천광역시|' + g`, and the region, health and fire tables each still hold that key. `E.stage1` with that `sgg` uses district-level data, not the 시·도 fallback. Use whatever level field the result already exposes; `ror-places.js` reads `E.districtLevel` when present.
  - `the hotspot table is split by place`:
    - After `rekeyIncheon(require('../site/assets/hotspot-data.js'), RORDistricts.find)`, each place under `인천광역시|서해구`/`|검단구` maps to that key through `find`.
    - `n(서해구) + n(검단구) === n(서구)`.
    - The old `|서구` key is unchanged.
    - `|제물포구` and `|영종구` exist with `n:0`.
  - `a re-keyed hotspot entry reads without a last-year figure`: calling `hsP` (reach it the way existing tests reach `ror-risk.js`; if none do, export a test hook on the existing global, as `ror-places.js` did) with `o.prev` undefined returns text that contains neither `undefined` nor `NaN`, in ko and in en.
  - `Incheon warnings cover the new districts`, in `api/wrn.js` (reuse the area/place matcher the way `wrn-family.test.js` does):
    - An all-Incheon warning covers `{sido:'인천광역시', sgg:'제물포구'}` and `{…,'검단구'}`.
    - The `강화` zone does not cover `검단구`.
- [ ] **Step 2: Run them and check they fail.** `cd 배포/tools && node --test test/incheon.test.js`.
- [ ] **Step 3: Implement** to the Interfaces above. Then run `node tools/rekey-hotspots.js` and `cd tools && npm run build:public`.
- [ ] **Step 4: Run everything.** `cd 배포/tools && node --test test/` and `node check-site.js`. Expected: all pass.
- [ ] **Step 5: Commit** as `feat: 인천 새 구는 옛 구 통계를 빌려 쓰기, 위험 교차로는 장소 좌표로 새 구에 나눔`.

### Task 3: Telling people, and versions

**Files:**
- Modify: `배포/site/assets/ror-onboard.js`, around the region step (about lines 403–408).
- Modify: `배포/site/assets/ror-places.js`, around the place picker (about line 175).
  - **Retired value:** when the saved `sgg` is not in `E.regionList(sido)`, show the retired line under the selects. The `region` step is then not complete (`case 'region'`, about line 376) until a listed district is chosen.
  - **Borrowed value:** when the chosen `sido|sgg` is in `E.KR_ALIAS`, show the borrowed line with `{new}` and `{old}` filled in.
  - Use the existing note style next to those selects, as text nodes.
- Modify: versions per Global Constraints, and the tests that pin them.
- Test:
  - add to `배포/tools/test/incheon.test.js`;
  - use the existing harness that loads `ror-onboard.js` / `ror-places.js` (for example `places-words.test.js`), or a `vm` stand-in like `location-device.test.js`.

**Interfaces:**
- **Consumes:** `E.regionList`, `E.KR_ALIAS` (Task 2).

- [ ] **Step 1: Write the failing tests.**
  - `a retired saved district asks to pick again`: with the saved region `{sido:'인천광역시', sgg:'중구'}`:
    - the region step shows the ko retired line;
    - the step is not complete;
    - choosing `영종구` hides the line and completes the step.
  - `a new district says its statistics are borrowed`:
    - `제물포구` shows `제물포구의 지역 통계는 아직 옛 동구 자료를 써요.`;
    - `서해구` shows the same with `서구`;
    - `미추홀구` and `서울특별시 중구` show nothing.
  - `the place picker says the same`: the same two checks for `ror-places.js` home/work, in en: `Statistics for 검단구 still use the former 서구 data.`
- [ ] **Step 2: Run them and check they fail.**
- [ ] **Step 3: Implement**, then bump the versions.
- [ ] **Step 4: Run everything.** `cd 배포/tools && node --test test/` and `node check-site.js`. Grep for `20261208g` and `rorlabs-ko-v49` under `배포/site` and `배포/tools`: no hits.
- [ ] **Step 5: Commit** as `feat: 인천 옛 구를 저장한 사람에게 다시 고르기 안내, 새 구는 통계 출처 안내 (20261208h)`.
