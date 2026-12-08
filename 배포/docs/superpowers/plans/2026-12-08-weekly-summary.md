# 이번 주 요약 · 위험한 곳 방문 기록 · 주간 알림 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the example "이번 주 요약" with the visitor's real last 7 days (index change, danger-place visits, warnings sent, family warnings, to-do list, one check to try), record accident-hotspot visits on the device, and send a Monday push only in weeks the server knows something happened.

**Architecture:** The device keeps a daily index history and the visit log in a small sealed store (encrypted with the vault key when a vault exists, never inside the vault blob, so they stay out of backups and the server-kept locked copy). The server keeps, per push subscription, the warnings it actually sent in the last 14 days (`api/week.js`), answers `POST /api/push/week`, and runs a Monday check. A new `site/assets/ror-week.js` holds the pure summary logic (node-testable) and the page part.

**Tech Stack:** Vanilla browser JS (UMD files that `module.exports` their pure helpers), Node.js API with no dependencies, `node:test`.

**Spec:** `배포/docs/superpowers/specs/2026-12-08-weekly-summary-design.md`

**Repos and commands:** rorlabs code in `D:\Claude\RORLabs_ai\배포` (git root `D:\Claude\RORLabs_ai`, branch master, use `git -c safe.directory=*`). Tests: `cd 배포/tools && node --test test/` and `node check-site.js`. staywith: `D:\Claude\staywith_tech` (branch main), tests `node --test tools/us/`. Commit only the files you touch; never touch `.claude/`, never commit `api/model.js` changes.

## Global Constraints

- Coordinates never leave the device; the visit log and index history are never sent to the server, put in the place-pairing payload, the push subscription, the family routes, the backup file (`backupData`) or the vault blob (`vaultWrite`).
- Index history `ror-hist`: one entry per device date `YYYY-MM-DD`, last value of the day wins, entries older than 400 days dropped. Entry `{d, v, m, st, ver, fp}`.
- Visit log: `{id, n, at}` (point number, point name, ms); same point counted at most once per hour; older than 90 days dropped. Radius **100 m**; positions with `accuracy > 100` are ignored. Recording only while the switch is on, the page is visible, and the vault (if any) is unlocked.
- Visit switch and weekly push topic `week` are **off by default**.
- Summary covers the last 7 days; at most 6 cards in this order: 지수, 위험한 곳, 우리 동네 특보, 가족, 내 할 일, 이번 주 해 볼 일 하나; a card with nothing to say is left out.
- Index baseline: the most recent history entry dated at least 7 days before the latest entry and at most 60 days before it. Reason: `fp` differs → "답을 바꿨어요"; else `ver` differs → "계산 기준이 새로워졌어요"; else none.
- Example cards appear only when the visitor has no score, and the first example card says "예시예요. 질문에 답하면 내 요약이 돼요".
- Server keeps per subscription id: sent warnings of the last **14 days**, at most **40**, entry `{at, k, a, fam, t}` (`k` warning name, `a` place name, `fam` boolean, `t` the title as sent); plus `sentWk`. Dropped on unsubscribe and when the subscription no longer exists.
- Weekly push: once per ISO week per subscription, at or after Monday 08:00 local time of the site (`Asia/Seoul` on rorlabs.ai, `America/New_York` on staywith.tech), only between 08:00 and 21:00 local; only if last ISO week (Mon–Sun) had a sent warning for that subscription or the engine/model version changed (`changedAt`) inside last week. Title "지난주 요약" / "Last week"; body joins only what exists: "우리 동네 특보 N건", "가족 특보 N건", "계산 기준이 새로워졌어요" with " · ". URL `/ko/#week` (Korean), `/#week` (English). Tag `week`, topic `week`. Not marked as advertising.
- Hotspot points: 국토교통부 사고누적지점 2024, all 671 points, file `site/assets/hotspot-points.js`, point `[id, name, lat, lon, accidents, deaths, "시도|시군구"]`, `meta.radius = 100`; points may carry two more fields `[…, kind, radius]` — kind `'molit'` (국토교통부, radius from meta) or KoROAD `'child' | 'old' | 'bike' | 'ice' | 'lg'` (radius 150). staywith: FARS-derived points in the same shape (`key` = "County, ST"), `meta.radius = 150`. The visit radius is the point's own radius when present, else `meta.radius`.
- Copy for the visit switch: "위치는 이 기기에서만 다루고, 지난 지점 이름과 시각만 기기에 남아요. 앱을 열어 둔 동안만 기록돼요."
- Privacy row (3번 표): "보낸 특보 기록 — 기기별로 최근 14일 동안 보낸 특보의 날짜·종류·지역(요약과 주간 알림에 씀) — 14일 뒤, 또는 알림을 끄면 바로 삭제"; the on-device list adds "지수 기록, 위험한 곳 방문 기록(켠 경우)"; one dated notice for 2026년 12월 8일.
- Versions: rorlabs `20261208a` → `20261208b`, cache `rorlabs-ko-v43` → `rorlabs-ko-v44`; staywith `20261208a` → `20261208b`, cache `staywith-v41` → `staywith-v42`.
- Korean UI copy in 해요체; English copy plain.

## Review Focus

- A vault user changes the passphrase or locks/unlocks: history and visits must survive the change and must not be readable while locked. (Task 4 test: reseal after key change.)
- A visitor restores a backup made under another vault: the old sealed data can't be opened and must be dropped quietly, not throw. (Task 4 test.)
- A device whose clock jumps (old day written after a newer day): history stays sorted and one entry per day. (Task 5 test.)
- Server restarted on a Monday after the push already went: no second push that week. (Task 2 test: `sentWk` survives reload.)
- A subscription that re-subscribes with a new endpoint: the old id's records are pruned, the new id starts empty. (Task 2 `prune` test.)

---

### Task 1: Hotspot points file

**Files:**
- Create: `배포/tools/hotspot-geo.js` (move `tm2ll`, `place`, and the `SIDO`/`RENAMED` tables it needs out of `build-hotspots.js`; `build-hotspots.js` requires them, its output unchanged)
- Create: `배포/tools/build-hotspot-points.js`
- Create: `배포/tools/fetch-koroad-hotspots.js` (KoROAD `https://apis.data.go.kr/B552061/<svc>/<op>` for `frequentzoneChild/getRestFrequentzoneChild`, `frequentzoneOldman/getRestFrequentzoneOldman`, `frequentzoneBicycle/getRestFrequentzoneBicycle`, `frequentzoneFreezing/getRestFrequentzoneFreezing`, `frequentzoneLg/getRestFrequentzoneLg`; key from `tools/.env` the way `fetch-hotspots.js` reads it; every 시·도/시·군·구 code; newest `searchYearCd` that answers; saves raw JSON under `tools/data/koroad/zones-<kind>-<year>.json`. Uses fields `spot_nm`, `la_crd`, `lo_crd`, `occrrnc_cnt`, `dth_dnv_cnt` — confirm the names against the first response and stop with a clear message on a key error. Needs the operator's 활용신청 for each of the five APIs on data.go.kr; until then the build uses MOLIT points only and says so.)
- Create (generated): `배포/site/assets/hotspot-points.js`
- Test: `배포/tools/test/hotspot-points.test.js`

**Interfaces:**
- Produces: browser global `RORHotspotPoints = {meta:{year, source, built, radius: 100}, p:[[id, name, lat, lon, accidents, deaths, key], …]}`; `module.exports` the same object in node. `id` = 1-based position after sorting by `key` then `name`.

- [ ] **Step 1: Write the failing test** `hotspot-points.test.js`:
  - `points file has every 2024 MOLIT point`: 671 points with kind `'molit'`, `meta.year === 2024`, `meta.source` contains `국토교통부`.
  - `ids are unique and the first 671 are the MOLIT points`.
  - `KoROAD zones, when present, carry a kind from the five and radius 150` (skipped with a note when `tools/data/koroad/zones-*.json` are absent).
  - `fetch-koroad-hotspots` parses a fixture response into points (fixture in `tools/test/fixtures/`).
  - `coordinates are in Korea`: every lat in [33, 39], lon in [124, 132].
  - `the district top-5 file agrees`: for `서울특별시|종로구`, the point named `원남동사거리` exists with accidents 17, deaths 1, and lat/lon equal to the entry in `hotspot-data.js`.
  - `building the district file still gives the same data` (compare `require('../hotspot-geo.js').tm2ll(197952, 452852)` with the `광화문 앞 삼거리` coordinates in `hotspot-data.js`).
- [ ] **Step 2: Run** `cd 배포/tools && node --test test/hotspot-points.test.js` → FAIL (file missing).
- [ ] **Step 3: Implement** the move, `fetch-koroad-hotspots.js`, and `build-hotspot-points.js` (MOLIT points get kind `'molit'`; KoROAD zones are appended with their kind and radius 150, name `spot_nm`, key from the zone's 시·도/시·군·구; ids continue after the MOLIT ones) (reads `tools/data/molit/cmpnt-<latest>.json`, writes the UMD file with header comment "Generated by tools/build-hotspot-points.js … Do not edit by hand."). Run it to generate the file. Do not re-run `build-hotspots.js` (it would change the built date of `hotspot-data.js`).
- [ ] **Step 4: Run** the test file → PASS; full suite `node --test test/` → PASS.
- [ ] **Step 5: Commit** `feat: every accident hotspot point for on-device visit checks`.

### Task 2: Server week store `api/week.js`

**Files:**
- Create: `배포/api/week.js`
- Test: `배포/tools/test/week.test.js`

**Interfaces:**
- Produces: `init(dataDir, {now?: () => ms, tz: string, versions: {engine: string, model: string}}) → {record, recent, drop, prune, due, plan, markSent, flush, changedAt}`
  - `record(id: string, e: {k, a, fam, t}) → void` — stamps `at = now()`, keeps last 14 days and at most 40 (oldest dropped).
  - `recent(id, days = 7) → [{at, k, a, fam, t}]` newest first; `[]` for unknown id.
  - `drop(id) → void`; `prune(liveIds: Set<string>) → void`.
  - `isoWeek(ms, tz) → 'YYYY-Www'` (exported at module level too).
  - `due(ms) → boolean`: local weekday/hour in `tz` is Monday 08:00 or later in the ISO week and local hour in [8, 21).
  - `plan(subs: [{id, lang, topics}]) → [{id, lang, n, f, changed}]` — only subs with `topics.week`, whose `sentWk` is not the current ISO week, and with `n + f > 0` or `changed`; counts are from last ISO week (local `tz`).
  - `markSent(id) → void` sets `sentWk` to the current ISO week.
  - module-level `message(item, lang) → {t, b, u, tag: 'week', topic: 'week'}` with the exact copy in Global Constraints; English: title "Last week", parts "N warnings near you" / "N family warnings" / "The risk calculation was updated".
  - `changedAt` — on init, compare `versions` with the saved ones in `week.json`; if different (or first run with saved data absent: treat as no change), set `changedAt = now()` and save.
- Storage: `week.json` via `mapStore` from `store.js` (same pattern as `family.js`), shape `{subs: {id: {list: [...], sentWk}}, ver: {engine, model, changedAt}}`.

- [ ] **Step 1: Write the failing tests** (`week.test.js`, use a temp dir and an injected clock):
  - `record keeps 14 days and 40 entries`; `recent returns 7 days newest first`; `unknown id gives []`.
  - `isoWeek` for `2026-12-07T00:30+09:00` in `Asia/Seoul` is `2026-W50`, and for the same instant in `America/New_York` is `2026-W49`.
  - `due` false on Sunday 23:00 and Monday 07:59 local, true Monday 08:00 and Tuesday 10:00, false Monday 21:30.
  - `plan` skips subs without `topics.week`, skips a week with nothing, includes `changed` when `changedAt` is in last week, and counts `n`/`f` separately (`fam: true` → `f`).
  - `markSent` then `plan` again the same week → empty; after reload from disk → still empty (Review Focus).
  - `prune` drops ids not in the set (Review Focus); `drop` removes one.
  - `a version change on start is remembered`: init with `{engine:'3.1.0'}`, then init again with `{engine:'3.2.0'}` → `changedAt` equals the clock.
  - `message` exact strings: `{n:2,f:1,changed:true}` → body `우리 동네 특보 2건 · 가족 특보 1건 · 계산 기준이 새로워졌어요`, title `지난주 요약`, `u:'/ko/#week'`; `{n:0,f:0,changed:true}` → body `계산 기준이 새로워졌어요`; English variant.
- [ ] **Step 2: Run** `node --test test/week.test.js` → FAIL.
- [ ] **Step 3: Implement** `api/week.js` (local weekday/hour from `Intl.DateTimeFormat('en-US', {timeZone, weekday, hour, hourCycle:'h23'})`).
- [ ] **Step 4: Run** → PASS, full suite PASS.
- [ ] **Step 5: Commit** `feat: the server remembers the warnings it sent each device for two weeks`.

### Task 3: Server wiring

**Files:**
- Modify: `배포/api/push.js` (`subscribe`: `topics.week = b.topics ? !!b.topics.week : false`)
- Modify: `배포/api/wrn.js` (`init(dataDir, push, key, log, family, week)`; in `deliverWith`, after `r === 'sent'`, call `week && week.record(p.id, {k: p.w.name, a: p.fam ? p.from : placeName(p.place), fam: !!p.fam, t: m.t})`)
- Modify: `배포/api/server.js`
- Test: `배포/tools/test/week-routes.test.js`, extend `배포/tools/test/wrn-family.test.js`

**Interfaces:**
- Consumes: Task 2 `week` API.
- Produces: `POST /api/push/week` body `{endpoint: string}` → `200 {items: recent(push.idOf(endpoint), 7)}`; `400 {error:'endpoint'}` when `endpoint` is not a string of 1..1024 chars. Rate-limit like the other public push routes if one exists; otherwise reuse `MODEL.allowed` origin check as `/api/push/subscribe` does (match whatever `/api/push/subscribe` does).
- server.js: `const week = require('./week.js').init(DATA_DIR, {tz: process.env.VISITS_TZ || 'Asia/Seoul', versions: {engine: E.VERSION, model: MODEL.version()}})` placed before `wrn`; pass `week` as 6th arg to `wrn.init`; `/api/push/unsubscribe` also calls `week.drop(push.idOf(b.endpoint))`; add `['week', week]` to `saveAll`; a timer every 10 minutes (first run 60 s after start): `week.prune(new Set(push.list().map(s => s.id)))`, then if `week.due(Date.now())` for each item of `week.plan(push.list())` deliver `week.message(item, item.lang)` with `push.deliver(item.id, msg, 6 * 3600)` and `week.markSent(item.id)` when the result is `'sent'`; log one line with counts.

- [ ] **Step 1: Write the failing tests**:
  - `week-routes.test.js` (start the server the way `family-routes.test.js` does): `POST /api/push/week` with an unknown endpoint → 200 `{items: []}`; missing endpoint → 400; subscribe with `topics.week: true` then read `push.json` → `topics.week === true`; default subscribe → `false`; unsubscribe removes that id from `week.json`.
  - in `wrn-family.test.js`: a delivered own warning and a delivered family warning each add one `record` (fake `week` object collects calls) with `fam` false/true and `t` equal to the sent title; a failed delivery adds none.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the wiring.
- [ ] **Step 4: Run** → PASS, full suite PASS.
- [ ] **Step 5: Commit** `feat: weekly push for weeks with news, and the route the summary reads`.

### Task 4: Sealed on-device store

**Files:**
- Create: `배포/site/assets/ror-sealed.js`
- Modify: `배포/site/assets/ror-onboard.js` (hooks only)
- Modify: `배포/site/ko/index.html`, `배포/site/index.html` (load `ror-sealed.js` before `ror-onboard.js` in the `data-load` list)
- Test: `배포/tools/test/sealed.test.js`

**Interfaces:**
- Produces: `RORSealed.create({ls, subtle, getKey: () => CryptoKey|null, getVault: () => object|null}) → store` with
  - `get(name) → array` (in-memory copy; `[]` when locked or empty),
  - `set(name, arr) → Promise<void>` (no vault: `ls('ror-'+name, arr)`; vault and key: encrypt JSON with AES-GCM and the vault key, save `ls('ror-sealed-'+name, {salt: vault.salt, iv, ct})` and remove the plain key; vault locked: keep nothing, resolve),
  - `loadAll() → Promise<void>` (after unlock or at start: read plain or sealed copies; a sealed copy whose `salt` differs from the current vault or that fails to decrypt is removed and treated as `[]`),
  - `resealAll() → Promise<void>` (re-encrypt every in-memory list under the current key; called after any key change),
  - `clear() → void` (forget in-memory copies on lock),
  - `wipe() → void` (remove `ror-<name>` and `ror-sealed-<name>` for all names).
  - Names used: `'hist'`, `'visits'`.
- onboard hooks: expose the store as `RORLabs._.sealed`; call `loadAll()` at start (no vault) and at the end of `vaultOpen`; `resealAll()` at the end of `vaultWrite` (covers create, change passphrase, account-driven key changes); `clear()` in `vaultLock`; `wipe()` in the "모두 지우기" list (line ~730) and in `adoptBackup`.
- node export: `module.exports = {create}` (tests pass `require('crypto').webcrypto.subtle` and a fake `ls`).

- [ ] **Step 1: Write the failing tests** (`sealed.test.js`):
  - `without a vault the list is kept plainly`.
  - `with a vault the list is sealed and the plain copy removed`; the stored object has `salt`, `iv`, `ct` and no readable entries.
  - `locked: get gives [] and set keeps nothing`.
  - `reseal after a key change keeps the data readable with the new key only` (Review Focus).
  - `a copy sealed under another vault is dropped, not thrown` (Review Focus).
  - `wipe removes both keys`.
  - source checks on `ror-onboard.js`: `sealed.loadAll` inside `vaultOpen`, `sealed.resealAll` inside `vaultWrite`, `sealed.clear` inside `vaultLock`, `sealed.wipe` in the wipe list and in `adoptBackup`; `backupData` and the `vaultWrite` payload do not mention `hist` or `visits`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS, full suite and `node check-site.js` PASS.
- [ ] **Step 5: Commit** `feat: a sealed on-device store outside the vault and the backup`.

### Task 5: Summary logic `ror-week.js` (pure part)

**Files:**
- Create: `배포/site/assets/ror-week.js` (pure functions exported for node; page part comes in Task 6)
- Test: `배포/tools/test/week-page.test.js`

**Interfaces:**
- Produces (pure, `module.exports`):
  - `fingerprint(s1, s2) → string` (8 hex chars, FNV-1a of `JSON.stringify({s1, s2})`).
  - `dayEntry(r, fp, day) → {d, v, m, st, ver, fp}` (`v` = `r.idx` rounded to 1 decimal, `m` = `r.mi`, `st` = `r.stage || 1`, `ver` = `String(r.version || '')`).
  - `addDay(hist, entry) → hist'` (new array: replace same `d`, sort by `d`, drop entries older than 400 days before `entry.d`).
  - `baseline(hist) → entry|null` (rule in Global Constraints).
  - `indexCard(hist, ko) → {k, v, t, d}` (`k` card label, `v` big value, `t` title, `d` detail) — changed: `t` like "지수가 3.0 올랐어요", `d` names the base date ("11월 30일 512.0 → 오늘 515.0"), the area that moved most, and the reason; unchanged: `t` "지수 512.0, 그대로예요"; no baseline: `t` "기록을 시작했어요. 다음 주부터 비교해요".
  - `near(lat, lon, points, radiusM) → point|null` (equirectangular approximation; a point's own radius `p[8]` wins over `radiusM`; nearest qualifying point).
  - `addVisit(visits, point, at) → visits'` (skip if the same `id` was added less than 1 h before; drop older than 90 days).
  - `buildCards({hist, visits, visitsOn, alerts, list, top, checks, now, ko, hasScore}) → [{k, v, t, d, add?}]` — order and omission rules from Global Constraints; `alerts` are server items `{at, k, a, fam, t}`; `list` is the `ror-actions` list (`added`, `done`, `doneAt`); `top` is `r.top`; `checks` is `RORActions.CHECKS`; the "해 볼 일" card picks the first check whose `area` is in `top` order and whose title is not already in `list`, and carries `add: {title, area}`; when `!visitsOn` the 위험한 곳 card is an offer `{k, t, d, offer: 'visits'}`; when `!hasScore` returns the example cards with the first card's `d` starting "예시예요. 질문에 답하면 내 요약이 돼요".
  - `WORDS = {ko: {...}, en: {...}}` all copy.

- [ ] **Step 1: Write the failing tests** (`week-page.test.js`): one test per function, with these exact checks among them:
  - `addDay` keeps one entry per day, last wins, stays sorted when an older day is added after a newer one (Review Focus), drops 401-day-old entries.
  - `baseline` picks the newest entry ≥7 days old, ignores entries >60 days old, returns null otherwise.
  - `indexCard` reason: different `fp` and different `ver` → "답을 바꿨어요"; same `fp`, different `ver` → "계산 기준이 새로워졌어요"; unchanged → title contains "그대로예요".
  - `near` 99 m away → the point; 101 m away → null; two points → the nearer.
  - `addVisit` same point 59 min later → not added; 61 min → added; 91-day-old dropped.
  - `buildCards` omits empty cards, keeps order, caps at 6, separates own and family alerts by `fam`, the offer card appears when visits are off, examples only without a score and start with the example notice.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS, full suite PASS.
- [ ] **Step 5: Commit** `feat: the weekly summary built from the visitor's own last seven days`.

### Task 6: Summary on the page, history recording, weekly push switch

**Files:**
- Modify: `배포/site/assets/ror-week.js` (page part), `배포/site/assets/ror-onboard.js` (`openStories` takes a card list; `.t-story .foot` and `.hero .story` open `RORWeek.open()` when present), `배포/site/assets/ror-places.js` (alert section keeps `topics.week`; a "이번 주 요약 받기 (월요일 아침)" checkbox next to the news one), `배포/site/ko/index.html` + `배포/site/index.html` (load `ror-week.js` after `ror-actions.js`; story tile without "곧 개발 예정"), `배포/tools/test/coming-soon.test.js` (story tile now built)
- Test: extend `week-page.test.js`

**Interfaces:**
- Consumes: Task 4 `RORLabs._.sealed`, Task 5 functions, Task 3 route.
- Produces: `window.RORWeek = {open(), record()}`.
  - `record()`: when `state.r2 || state.r1` exists and the page is unlocked, `sealed.set('hist', addDay(sealed.get('hist'), dayEntry(r, fingerprint(state.s1, state.s2), today)))`; called after `hydrate` results and after stage-1/stage-2 results are shown; at most once per page load per day unless the value changed.
  - `open()`: fetch `POST /api/push/week` with `ls('ror-push').endpoint` when push is on (errors → no alert cards), build cards, show them in the story viewer; a card with `add` gets a "담기" button (`RORActions.addNote` or the list `add`), the offer card gets a "켜기" button (calls `RORWeek.visitsOn()` from Task 7; until then hidden), the last card gets "매주 월요일 받기" when push is on and `topics.week` is off (sets it through the same subscribe call `ror-places.js` uses).
  - `#week` in the URL opens the summary after load.
  - Home tile: with a score, the `h3` shows the first card's `t` and the foot "이번 주 요약 보기"; without, unchanged example text.

- [ ] **Step 1: Write the failing tests**: source checks that `ror-week.js?v=` is in both pages after `ror-actions.js`; the story tile has no `tag soon`; `ror-places.js` subscribe body keeps `week`; `coming-soon.test.js` moves `t-story` to the built list and drops the `₩33,000` tile test while the example stories in `ror-onboard.js` stay; `RORWeek.record` is called from `ror-onboard.js` result paths; the fetch path is `/push/week`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS, full suite and `node check-site.js` PASS. Then check in the preview (`rorlabs-full`, port 8767): answer stage 1, open the summary (first week: "기록을 시작했어요"), no console errors.
- [ ] **Step 5: Commit** `feat: the weekly summary on the page, and a Monday push people can turn on`.

### Task 7: Danger-place visit recording, privacy, version, doc

**Files:**
- Modify: `배포/site/assets/ror-week.js` (watcher), `배포/site/assets/ror-places.js` (switch in the panel), `배포/site/privacy.html`, version strings in `배포/site/` (see Global Constraints), `배포/site/sw.js`
- Create: `배포/docs/2026-12-08-이번-주-요약.md` (what was built, rulings, files, tests, version)
- Test: extend `week-page.test.js`; privacy check in the same file

**Interfaces:**
- Produces: `RORWeek.visitsOn() → Promise<boolean>` (asks location permission, sets `ls('ror-visits-on', true)`, starts watching), `RORWeek.visitsOff()` (stops, keeps log), switch in the places panel labelled "위험한 곳 방문 기록" with the copy from Global Constraints.
  - Watcher: load `hotspot-points.js` on demand; `navigator.geolocation.watchPosition` while `document.visibilityState === 'visible'`, the switch is on and the store is unlocked; on each position with `accuracy <= 100`, `near()` → `addVisit()` → `sealed.set('visits', …)`; `clearWatch` on `visibilitychange` to hidden and on lock.
  - `ror-visits-on` also wiped by "모두 지우기".

- [ ] **Step 1: Write the failing tests**: source checks — `watchPosition` and `clearWatch` and `visibilitychange` present in `ror-week.js`; `hotspot-points.js` is not loaded by the pages up front (loaded on demand); the switch copy string exists in `ror-places.js` or `ror-week.js`; `ror-visits-on` is in the wipe list; no `visits` field in `placeList`/subscribe/pair bodies; privacy page has the new row text and `2026년 12월 8일` notice; every `?v=` in `site/` is `20261208b` and `sw.js` cache is `rorlabs-ko-v44`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Write the doc.
- [ ] **Step 4: Run** → PASS, full suite and `node check-site.js` PASS. Preview check: turn the switch on (allow location in the preview), confirm it records nothing far from any point and no console errors.
- [ ] **Step 5: Commit** `feat: danger-place visits recorded on the device (20261208b)`.

### Task 8: Port to staywith.tech

**US hotspot points (first, in staywith):** `tools/us/build-fars-hotspots.js` downloads `https://static.nhtsa.gov/nhtsa/downloads/FARS/<year>/National/FARS<year>NationalCSV.zip` for 2020–2024 into a git-ignored `tools/us/data/fars/` (add to `.gitignore`), reads each `accident.csv` (latin1; columns `LATITUDE`, `LONGITUD`, `FATALS`, `TWAY_ID`, `TWAY_ID2`, `COUNTYNAME`, `STATENAME`; drop rows outside lat 15–72, lon −180…−60, which removes the unknown-coordinate codes), and clusters: for every crash count crashes within 150 m (grid index, no dependencies); take crashes with ≥3 in descending count order; each takes its not-yet-used neighbours and becomes a hotspot if ≥3 remain. Point: `[id, name, lat, lon, crashes, deaths, \"County, ST\"]` with `name` = `TWAY_ID` (+ \" & \" + `TWAY_ID2` when present), title-cased, county name without the \"(code)\" suffix; `lat/lon` = mean of the hotspot's crashes, 5 decimals; `meta = {years: '2020–2024', source: 'NHTSA Fatality Analysis Reporting System (FARS)', built, radius: 150}`. Writes `site/assets/hotspot-points.js`. Tests (`tools/us/hotspot-points.test.js`, on a small fixture CSV, not the download): 3 crashes within 150 m → one hotspot; 2 → none; a crash 151 m away is not counted; unknown-coordinate rows ignored; name format; and on the generated file: 2,000–3,000 points, all inside U.S. bounds, ids unique. Commit the generated file, not the downloads.

**US city points (same task, after FARS):** `tools/us/fetch-city-crashes.js` pages through the Socrata APIs (50,000 rows a page, `$order=:id`, up to 4 tries with 5 s waits on 503) into git-ignored `tools/us/data/city/<CITY>.json`, crashes dated 2023-01-01…2025-12-31 with coordinates:
  - CHI `https://data.cityofchicago.org/resource/85ca-t3if.json`, `injuries_fatal>0 or injuries_incapacitating>0`, fields `latitude, longitude, injuries_fatal`, kind `'ksi'`;
  - SF `https://data.sf.gov/resource/ubvf-ztfx.json`, `collision_severity in ('Fatal','Injury (Severe)')`, fields `tb_latitude, tb_longitude, number_killed`, kind `'ksi'`;
  - AUS `https://data.austintexas.gov/resource/y2wy-tgr5.json`, `death_cnt>0 or sus_serious_injry_cnt>0`, fields `latitude, longitude, death_cnt`, kind `'ksi'`;
  - NYC `https://data.cityofnewyork.us/resource/h9gi-nx95.json`, `number_of_persons_injured>0`, fields `latitude, longitude, number_of_persons_killed, number_of_persons_injured`, kind `'inj'`.
  Cluster each city with the same function as FARS, radius 100 m, minimum 3 (`ksi`) or 20 (`inj`). Point `[id, name, lat, lon, crashes, deaths, "<City>, <ST>", kind, 100]`, `name` = the nearest intersection or street the source gives if any (Chicago `street_name`, NYC `on_street_name`/`cross_street_name`, Austin `rpt_street_name`, SF `primary_rd`/`secondary_rd` — add those to the selected fields), else "<City> crash hotspot". FARS points get kind `'fatal'` and radius 150. Append to the same `hotspot-points.js`; `meta.sources` lists FARS and the four city datasets with their years. Tests on fixtures: `ksi` 3 within 100 m → one point, `inj` 19 → none and 20 → one; a city download that fails leaves the previous points of that city out with a printed warning (the build does not stop); generated file: each city present with at least 30 points. Expected counts from the trial: CHI ≈457, SF ≈49, AUS ≈84, NYC ≈1,200–1,400.

**Files (in `D:\Claude\staywith_tech`):** `api/week.js` (copy), `api/push.js`, `api/wrn.js`, `api/us-alerts.js` (record on sent: `{k: alert event name, a: 'County, ST', fam, t}`), `api/server.js` (tz `America/New_York` — use the same env var staywith already uses for its time zone), `site/assets/ror-sealed.js`, `site/assets/ror-week.js` (English; visit card, offer and switch on, using the FARS points; card text e.g. "Near a crash hotspot 3 times this week", place line by kind: `fatal` "US-19 & Sea Ranch Dr · 3 fatal crashes 2020–2024", `ksi` "· 4 serious or fatal crashes 2023–2025", `inj` "· 24 injury crashes 2023–2025"; switch copy "Your location is handled only on this device; only the hotspot name and time are kept here. Recorded only while the app is open."), `site/assets/ror-onboard.js`, `site/assets/ror-places.js`, `site/index.html`, `site/privacy.html` (English rows, plus a "Data sources" note naming FARS and the four city datasets and carrying this sentence verbatim: "This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, the official website of the City of Chicago.  The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any of the data provided at this site.  The data provided at this site is subject to change at any time.  It is understood that the data provided at this site is being used at one’s own risk."; the visit switch links to it), versions per Global Constraints, `docs/2026-12-08-weekly-summary.md`; tests under `tools/us/` (port `week.test.js`, `week-routes.test.js`, `sealed.test.js`, `week-page.test.js`, plus a `us-alerts` record test).

- [ ] **Step 1:** Port the tests with this site's paths, time zone and English copy → FAIL.
- [ ] **Step 2:** Port the code → `node --test tools/us/` PASS.
- [ ] **Step 3:** Preview check (`staywith-full`, port 8793): summary opens in English, the visit switch is there, no console errors.
- [ ] **Step 4: Commit** `feat: weekly summary on staywith.tech (20261208b)`.
