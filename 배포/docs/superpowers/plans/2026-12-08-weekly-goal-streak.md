# 이번 주 목표와 연속 기록 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each week the weekly summary offers one repeatable small action ("이번 주 목표"); doing it, or ticking any to-do that week, fills the week, and consecutive filled weeks show as "연속 N주" with badges at 4/12/26/52 — on rorlabs.ai and staywith.tech, stored only on the device.

**Architecture:** A new `ror-streak.js` per site: a pure, Node-testable top half (week math, filling, counting, goal picking, merging, `REPEATS`) and a browser bottom half (`localStorage['ror-streak']`, `window.RORStreak`). `ror-week.js` swaps its "try one" card for a goal card built from `RORStreak`; `ror-actions.js` tells `RORStreak` whenever the list changes and shows a streak line in the list window; `ror-onboard.js` carries the record in `backupData()` and merges it back on restore.

**Tech Stack:** Plain ES5 browser JS (no build step), `node --test`, `Intl.DateTimeFormat` for time zones.

**Spec:** `배포/docs/superpowers/specs/2026-12-08-weekly-goal-streak-design.md`

## Global Constraints

- Work in worktrees, never in the main checkouts: rorlabs `D:/Claude/RORLabs_ai-streak` (branch `weekly-streak` from `master`), staywith `D:/Claude/staywith_tech-streak` (branch `weekly-streak` from `main`). Create with `git -c safe.directory=* -c core.autocrlf=false worktree add`. Another session edits the main rorlabs checkout.
- Every git command: `git -c safe.directory=*`. Files LF. Commit messages: conventional prefix, no attribution or Co-Authored-By lines.
- rorlabs tests: `cd 배포/tools && NODE_PATH="D:/Claude/RORLabs_ai/배포/tools/node_modules" node --test test/` and `node check-site.js`. staywith tests: `node --test tools/us/`.
- Nothing about the streak or goal leaves the device except inside `backupData()` (backup file and the encrypted locked copy). Never in server plaintext, visit counts, push, or the feed.
- "했어요" never changes the index. The goal card keeps the existing note "이건 지수를 바꾸지 않아요." / "This doesn’t change your index."
- Week = Monday 00:00 to Sunday end in the site zone: rorlabs `Asia/Seoul`, staywith `America/New_York`. A week's name is its Monday as `YYYY-MM-DD`.
- Badges at exactly `[4, 12, 26, 52]` weeks. Keep at most 60 filled weeks and 8 past goals. Skip goals used in the last 4 weeks.
- `REPEATS` ids start with `r-`. 12–18 per site, at least one per area `M1`…`M9`. Each source page opened and read, recorded in the site's `docs/action-check-sources.md`. rorlabs: Korean public sources, `ko` + `en` text. staywith: US public sources, `en` text.
- Do not deploy or push. Do not touch `.claude/`, `.superpowers/`, `api/model.js`, `kvm4/nginx.conf`.

## Review Focus

- A device whose clock zone differs from the site zone (a PC in California on rorlabs): the week must follow the site zone, not the device — pinned in Task 1 (`weekOf` tests at the Seoul and New York Monday midnights).
- Undo in a week where two things were done: the week stays filled while either remains — pinned in Task 1 (`settle` undo test).
- Broken or old stored data (`"x"`, `{weeks:'x'}`, a backup with no `streak`): start empty / keep the current record, never throw — pinned in Task 1 (`normalize`) and Task 3 (restore without `streak`).
- Mid-week before anything is done: last week's run still shows, a skipped week shows 0 — pinned in Task 1 (`count` tests).
- Every repeat used recently or skipped: the goal falls back to the oldest, and "다른 일로" with one left neither throws nor blanks the card — pinned in Task 1 (`pickGoal`/`swapGoal` tests).

---

### Task 1: rorlabs — pure streak logic

**Files:**
- Create: `배포/site/assets/ror-streak.js` (pure part only in this task, `REPEATS: []` for now)
- Test: `배포/tools/test/streak.test.js`

**Interfaces:**
- Produces (from `require('../../site/assets/ror-streak.js')`, same UMD guard as `ror-actions.js`):
  - Types: `Streak = { weeks: string[] /* filled Mondays, ascending, unique, ≤60 */, best: number, badges: number[], goal: Goal|null, past: {wk:string,id:string}[] /* ≤8, newest last */ }`; `Goal = { wk: string, id: string, doneAt: number /* 0 = not done */, skipped: string[] }`.
  - `ZONE = 'Asia/Seoul'`, `BADGES = [4,12,26,52]`, `REPEATS = []`.
  - `weekOf(t: number, zone?: string) -> string` — Monday of the week containing `t` in `zone` (default `ZONE`), from the `en-CA` date in that zone (as `ror-visits.js` `dayIn`).
  - `normalize(raw: any) -> Streak` — anything malformed becomes the empty record `{weeks:[],best:0,badges:[],goal:null,past:[]}`; malformed fields drop individually.
  - `filled(s: Streak, list: Item[], wk: string, zone?) -> boolean` — `s.goal.wk===wk && s.goal.doneAt>0`, or a list item with `done && weekOf(doneAt)===wk`. `Item` is the `ror-actions.js` list item.
  - `count(s: Streak, wk: string) -> number` — run of consecutive Mondays in `s.weeks` ending at `wk` if present, else ending at the Monday 7 days before; 0 if neither.
  - `settle(s: Streak, list: Item[], now: number, zone?) -> { s: Streak, newBadges: number[] }` — drops weeks after the current Monday; moves a goal from an earlier week into `past`; adds or removes the current Monday per `filled`; raises `best` to `count`; adds every badge ≤ the count not already held and reports those in `newBadges`. Returns new objects (no mutation).
  - `pickGoal(s: Streak, top: string[], repeats: Repeat[], wk: string) -> string|null` — areas in `top` order then the rest `M1…M9`; first repeat in those areas whose id is not in `s.goal.skipped` (when `s.goal.wk===wk`) and not in `past` within the 4 weeks before `wk`; if none, the repeat whose last `past` entry is oldest (never used counts oldest), excluding the current goal id; `null` only when `repeats` is empty.
  - `ensureGoal(s, top, repeats, wk) -> Streak` — sets `goal={wk,id,doneAt:0,skipped:[]}` when `goal` is null or from another week.
  - `swapGoal(s, top, repeats, wk) -> Streak` — adds the current id to `skipped`, picks again; if `pickGoal` returns null or the same id, returns `s` unchanged.
  - `markGoal(s, done: boolean, now: number) -> Streak` — sets/clears `goal.doneAt`.
  - `merge(a: Streak, b: Streak) -> Streak` — weeks union (≤60, newest kept), `best` max, `badges` union sorted, `past` union by `wk` (≤8), goal: same `wk` → the one with `doneAt>0` (else `a`), different → the later `wk`.

- [ ] **Step 1: Write the failing tests** in `streak.test.js` (`node:test`, `assert/strict`). Include at least:
  - `weekOf`: `Date.UTC(2026,11,13,15,0)` → `'2026-12-14'` (Mon 00:00 Seoul); `Date.UTC(2026,11,13,14,59)` → `'2026-12-07'`; `Date.UTC(2027,0,1,3,0)` → `'2026-12-28'`; with `'America/New_York'`: `Date.UTC(2026,11,14,4,59)` → `'2026-12-07'`, `Date.UTC(2026,11,14,5,0)` → `'2026-12-14'`; across DST `Date.UTC(2027,2,15,12,0)` NY → `'2027-03-15'`.
  - `normalize('x')`, `normalize(null)`, `normalize({weeks:'x',best:-3,badges:[4,'a'],goal:{wk:1}})` → empty fields where malformed (`badges` keeps `[4]`).
  - `count`: weeks `['2026-11-30','2026-12-07']` at `'2026-12-14'` → 2; at `'2026-12-07'` → 2; at `'2026-12-21'` → 0; weeks `['2026-11-23','2026-12-07']` at `'2026-12-07'` → 1.
  - `settle` undo: list item done this week + goal done this week → filled; clear goal → still filled; also undo the item → current Monday removed, earlier weeks kept.
  - `settle` future week: `weeks:['2027-01-04']` at a 2026-12 `now` → dropped, no throw.
  - `settle` badges: weeks for 3 consecutive past Mondays + this week filled → `newBadges` `[4]`; settle again → `newBadges` `[]`; after a gap and a new 4-run → still `[]`.
  - `pickGoal` with 3 fake repeats `[{id:'r-a',area:'M3'},{id:'r-b',area:'M1'},{id:'r-c',area:'M1'}]`, `top:['M1']` → `'r-b'`; with `past` having `r-b` 1 week ago → `'r-c'`; all three in `past` within 4 weeks → the oldest; `swapGoal` twice then a third time with all skipped → unchanged, no throw; `pickGoal` with `[]` → `null`.
  - `merge`: weeks union; old backup side `normalize(undefined)` leaves the other unchanged; same-week goals prefer the done one.
- [ ] **Step 2: Run** `node --test test/streak.test.js` (from `배포/tools`, with NODE_PATH) — expect FAIL (module missing).
- [ ] **Step 3: Implement** the pure part of `ror-streak.js` with the signatures above. Header comment: what it stores and that nothing leaves the device.
- [ ] **Step 4: Run** the test file — PASS; then the whole suite — no new failures.
- [ ] **Step 5: Commit** `feat: weekly streak logic (pure part)`.

### Task 2: rorlabs — repeatable actions and their sources

**Files:**
- Modify: `배포/site/assets/ror-streak.js` (`REPEATS`)
- Modify: `배포/docs/action-check-sources.md` (new section "반복할 수 있는 일 (이번 주 목표)")
- Test: `배포/tools/test/streak-repeats.test.js`

**Interfaces:**
- Produces: `REPEATS: Repeat[]`, `Repeat = { id: 'r-…', area: 'M1'…'M9', ko: string, en: string, org: string, url: 'https://…' }`.

- [ ] **Step 1: Write the failing test**: 12 ≤ length ≤ 18; ids unique, start with `r-`, none equal a `ror-actions.js` `CHECKS` id; every `M1`…`M9` has ≥1; `ko`, `en`, `org` non-empty; `url` starts `https://`; every id appears in `docs/action-check-sources.md`.
- [ ] **Step 2: Run** — FAIL (empty list).
- [ ] **Step 3: Find sources and fill `REPEATS`.** Each item must be finishable within a week and worth repeating weeks later (e.g. press the smoke alarm test button, check warnings for your saved place, skim last week's card statement, call family, check emergency kit dates). Open each page, quote the sentence that supports it in the sources table (same columns as the existing table, 상태 = 확인). rorlabs has no M6 check today: M6 needs a new source. Drop any item whose page does not say it.
- [ ] **Step 4: Run** the test — PASS.
- [ ] **Step 5: Commit** `feat: repeatable weekly actions with sources (rorlabs)`.

### Task 3: rorlabs — on the page: storage, goal card, list line, backup

**Files:**
- Modify: `배포/site/assets/ror-streak.js` (page part)
- Modify: `배포/site/assets/ror-week.js` (goal card replaces `tryCard`; words; `decorate` buttons; examples)
- Modify: `배포/site/assets/ror-actions.js` (`setList` notifies; streak line in `openList`)
- Modify: `배포/site/assets/ror-onboard.js` (`backupData`, `adoptBackup`, `restoreBackup`, delete-all key list)
- Modify: `배포/site/ko/index.html`, `배포/site/index.html` (`data-load`: `ror-streak.js` right before `ror-actions.js`)
- Test: `배포/tools/test/streak-page.test.js`; update `week.test.js` / `week-page*.test.js` where they assert the try card.

**Interfaces:**
- Consumes: Task 1 functions, Task 2 `REPEATS`.
- Produces `window.RORStreak`:
  - `get() -> Streak` (current, normalized)
  - `adopt(raw) -> void` — `merge(current, normalize(raw))`, saves; `raw` absent → no change
  - `onListChange(list) -> void` — `settle`, save, toast for each `newBadges` entry
  - `goal(top: string[]) -> { repeat: Repeat, done: boolean, filled: boolean, count: number } | null` — `ensureGoal` for this week, saves; `done` = the goal itself, `filled` = the week (goal or any list item)
  - `markGoal(done: boolean) -> void`, `swapGoal(top: string[]) -> void` — then settle and save
  - `line(ko: boolean) -> string` — "연속 N주 · 가장 길었던 기록 M주" plus held badges ("4주 배지" …), English equivalents.
  - Saving writes `localStorage['ror-streak']` via `I.ls` and calls `window.RORKeep.changed()` when present.
- `ror-week.js` pure part: `goalCard(goal, ko, w) -> card|null` with `{k: w.k.goal, v: '연속 N주'|'N-week streak', t: title, d: org, goal: {id, done}}`; `buildCards` takes `o.goal` (from `RORStreak.goal(top)`) instead of `o.checks`; `tryCard` and its words are removed; the example card becomes a goal card with `v` "연속 3주" / "3-week streak" and `ex:true`.

- [ ] **Step 1: Write failing tests:**
  - `buildCards` with `o.goal={repeat:R,done:false,count:2}` → a card with `v` `'연속 2주'`, `goal.done===false`; `o.goal=null` → no goal card; cards still ≤ 6.
  - examples (no score) → goal card has `ex:true` and `'연속 3주'`.
  - page (same harness as `actions-page.test.js` / `week-page-behaviour.test.js`): marking a list item done calls `RORStreak.onListChange`; `localStorage['ror-streak']` then holds this week; the delete-all key list contains `'ror-streak'`.
  - `backupData()` includes `streak`; `adoptBackup`/`restoreBackup` with a `streak` merges (weeks union); without `streak` leaves the stored record unchanged.
  - decorate: an undone goal shows "했어요" and "다른 일로"; a done goal shows "아직이에요"; whenever `filled` is true the card also says "이번 주 채웠어요" (so a week filled by a list item shows it with the goal still open); tapping "했어요" stores `goal.doneAt>0`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Goal card body shows the source as a link (`org`, `url`) and the no-index-change note. A no-score visitor still has their ticks recorded (`onListChange` runs regardless); the summary shows examples only. Load `ror-streak.js` before `ror-actions.js` in `data-load` on both pages.
- [ ] **Step 4: Run** the full suite and `node check-site.js` — PASS. Preview in the in-app browser with a temporary `D:/.claude/launch.json` entry (remove it after): summary goal card, "했어요", list-window line, no console errors.
- [ ] **Step 5: Commit** `feat: weekly goal card and streak on the page (rorlabs)`.

### Task 4: rorlabs — privacy text and version

**Files:**
- Modify: `배포/site/privacy.html` (and any English privacy page the site serves): the on-device list line adds "이번 주 목표와 연속 기록" / "your weekly goal and streak"; the locked-copy row adds it next to the to-do list; one dated notice line at the top (2026-12-08 style already used there).
- Modify: version everywhere the current one appears (read it from `tools/check-site.js`; bump the final letter, e.g. `20261208k` → `20261208l`) and the `sw.js` cache `rorlabs-ko-vN` → `vN+1`; update the tests that pin them (`link-page`, `week-page`, `feed-page` …, as in commit b4f47aa).
- [ ] **Step 1:** Make the edits; **Step 2:** run the full suite and `node check-site.js` — PASS; **Step 3:** commit `chore: privacy line and version for weekly streak (rorlabs)`.

### Task 5: staywith — pure streak logic

**Files:**
- Create: `site/assets/ror-streak.js` (same pure code as rorlabs, `ZONE = 'America/New_York'`)
- Test: `tools/us/streak.test.js`
- [ ] Port Task 1's tests with New York Mondays (`Date.UTC(2026,11,14,5,0)` → `'2026-12-14'`, `Date.UTC(2026,11,14,4,59)` → `'2026-12-07'`, plus the DST case); run (FAIL), copy the pure part with `ZONE` changed, run (PASS), commit `feat: weekly streak logic (pure part)`.

### Task 6: staywith — repeatable actions and their sources

**Files:** `site/assets/ror-streak.js` (`REPEATS`, `en` only — `Repeat` without `ko`), `docs/action-check-sources.md`, `tools/us/streak-repeats.test.js`.
- [ ] Same steps as Task 2 with US public sources (e.g. NFPA/USFA, Ready.gov, CFPB, CISA, CDC, 988lifeline.org, LawHelp/LSC). Ids must not collide with staywith `CHECKS` (it has `smokeAlarm`, `fallCheck`, `mfa`, `kit` …). Commit `feat: repeatable weekly actions with sources (staywith)`.

### Task 7: staywith — page, privacy, version

**Files:** `site/assets/ror-streak.js` (page part), `ror-week.js`, `ror-actions.js`, `ror-onboard.js`, `index.html` `data-load`, `privacy.html`, `sw.js`, the version in every page (`20261208i` → next letter, cache `staywith-v49` → `v50`, or whatever is current at that moment), and the `tools/us` tests that pin them.
- [ ] Same behaviour and tests as Tasks 3–4 in English ("N-week streak", "Done", "Something else", "This week is done", "Not yet"). Run `node --test tools/us/` — PASS. Preview as in Task 3. Commit `feat: weekly goal card and streak on the page (staywith)`.
