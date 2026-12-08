# Feed Block (this device only) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "차단 / Block" button on other people's feed posts and replies hides everything that ID writes on this device, with a list to unblock. Built on rorlabs.ai, then ported to staywith.tech.

**Architecture:**
- **Where:** all changes are client-side in `site/assets/ror-feed.js`. The block list is a localStorage array of shown IDs. `render()` filters posts and replies through it.
- **Not touched:** no server, vault, backup or locked-copy change. Blocking never sends anything; only the optional report after it does, through the existing `/api/feed/report`.
- **Also changed:** the wipe-all key list in `ror-onboard.js` and one privacy-page line.

**Tech Stack:** plain browser JS (ES5 style, as in the file), node:test with the existing stand-in page in `feed-page.test.js`.

**Spec:** `배포/docs/superpowers/specs/2026-12-08-feed-block-design.md`

## Global Constraints

- **Storage key:** `ror-feed-blocked`. It holds a JSON array of shown IDs (strings), at most **200** (keep the newest). Compare with the file's existing `same(a, b)`, which uses NFC and ignores case.
- **Where the list may go:** it never goes to the server, `vaultWrite`, `backupData`, the locked copy or any request body.
- **Button:** "차단" (ko) / "Block" (en) on posts and replies whose `name` is not mine. It shows with or without an account. It never shows on my own items.
- **First confirm:**
  - ko: `{name} 님의 글과 답글을 이 기기에서 더는 보지 않을까요? 언제든 풀 수 있어요.`
  - en: `Stop showing posts and replies from {name} on this device? You can undo this any time.`
- **Second confirm:** asked only when signed in AND that item is not already reported.
  - ko: `운영자에게 신고도 할까요?`
  - en: `Report it to the operator too?`
  - Yes sends the existing report for that post or reply.
- **Unblock row:** a line under the list.
  - ko `차단한 사람 {n}명` / en `Blocked: {n}` (en singular is the same form).
  - Hidden when the count is 0.
  - Pressing it toggles a list with one "풀기" / "Unblock" button per ID.
- **Wipe-all:** the list in `ror-onboard.js` gains `'ror-feed-blocked','ror-feed-mine','ror-feed-view'`.
- **Privacy, rorlabs:** in section 2, the line `할 일 목록, 저장한 글, 공감·댓글, 화면 설정` becomes `할 일 목록, 저장한 글, 공감·댓글, 화면 설정, 피드에서 차단한 아이디`. Add a top notice dated 2026년 12월 8일 in the style of the existing notices.
- **Privacy, staywith:** the matching English line gains `, IDs you blocked in the feed`, with a December 8, 2026 notice.
- **Versions:**
  - rorlabs: `20261208c` → `20261208d`, `rorlabs-ko-v45` → `rorlabs-ko-v46`.
  - staywith: `20261208d` → `20261208e`, `staywith-v44` → `staywith-v45`.
  - Bump them everywhere they appear, and in the tests that pin them.
- **Writing to the page:** never use innerHTML (an existing test forbids it). Every word goes on the page as text.
- **Commits:** conventional commits with no attribution lines. Commit only your own paths, never `.claude/`. No push, no deploy.

## Review Focus

1. **A blocked ID with different capitals or Unicode form** ("Cy" vs "cy") must still be hidden. Covered by the Task 1 test `blocking ignores capitals`.
2. **A post whose every reply is blocked** shows "답글 · 0". The hidden replies must not be counted. Covered by the Task 1 test `reply count counts only shown replies`.
3. **Corrupt or oversized stored value** (not an array, non-strings, more than 200): the feed still loads. Junk is dropped and the list is capped. Covered by the Task 1 test `a broken stored list is ignored`.
4. **Blocking every author on screen** shows the existing empty text, not a blank list. Covered by the Task 1 test `everything blocked shows the empty sentence`.
5. **Saying no to the first confirm** changes nothing and stores nothing. Saying no to the second still blocks but sends no report. Covered by the Task 1 test `block asks first`.

---

### Task 1: Block on rorlabs.ai

**Files:**
- Modify: `배포/site/assets/ror-feed.js`: WORDS en/ko (around lines 20–70), the `mine` area (around 124), `replyRow` (around 179), `postCard` (around 209), `render()` (around 274) and the list footer next to `more` (around 281).
- Modify: `배포/site/assets/ror-onboard.js:736`, the wipe key list.
- Modify: `배포/site/privacy.html`, section 2 and the top notice.
- Modify: version strings in `배포/site/*.html`, `배포/site/ko/index.html`, `배포/site/sw.js` and `배포/tools/check-site.js` (if it pins them).
- Test: `배포/tools/test/feed-page.test.js`. Also any test that pins `20261208c` or `rorlabs-ko-v45`; grep for them.

**Interfaces:**
- **Produces** (inside the ror-feed.js closure; Task 2 copies them):
  - `blocked`: an array of strings.
  - `isBlocked(name): boolean`.
  - `block(name)` and `unblock(name)`: each writes `ror-feed-blocked` through `keep()` and calls `render()`.
  - WORDS keys in both languages: `block`, `askBlock` (a function `(name) → string`, or a string with `{name}`), `askBlockReport`, `blockedN`, `unblock`.
- **Consumes:** the existing `same`, `stored`, `keep`, `account`, `report(p, r, btn)`, `mine.r` and `render`.

- [ ] **Step 1: Write the failing tests.** Add them to `feed-page.test.js`.
  - If `setup()` cannot already do this, extend it so `confirm` accepts an array of answers that are used in order. Existing tests pass `true`/`false` and must keep working.
  - Tests:
    - `Block shows on others' posts and replies, with or without an account, never on my own`:
      - With `me: 'Cy'`: POST by another name has one `f-block` on the post and one on each foreign reply. My own post or reply has none.
      - With no account: `f-block` is still present.
    - `block asks first`:
      - With `confirm: [false]`: after the click, the post is still listed, `p.store['ror-feed-blocked']` is undefined, and nothing is sent.
      - With `confirm: [true, false]`: the post is gone, the store holds `["<name>"]`, and no `/api/feed/report` is sent.
      - With `confirm: [true, true]` while signed in: the report is sent with `{account, postId}`.
      - Signed out: only one confirm is asked.
    - `blocking ignores capitals`: store `["CY"]`; the posts and replies by `Cy` are not shown.
    - `reply count counts only shown replies`: a post with 2 replies, one by a blocked name, shows `답글 · 1` (ko) / `Reply · 1` (en), and only 1 `freply` row.
    - `everything blocked shows the empty sentence`: the list shows `feed-empty` with `W.empty`.
    - `the blocked row counts and unblocks`:
      - With 2 blocked names, the row text has `2`.
      - Opening it lists 2 unblock buttons. Pressing one removes that name from the store and shows the posts again.
      - With 0 blocked names, the row is hidden.
    - `a broken stored list is ignored`:
      - The store holds `'{"x":1}'`: the feed renders and treats the list as empty.
      - The store holds 250 strings plus a number: after one more block, the stored array has length 200, all strings, and the new name is last.
    - `the block list never goes into a request`: after blocking, no entry in `p.sent` has a body that contains the blocked name, except the report body when it was asked for, and that one carries no name field.
  - Also add source tests:
    - `wipe-all clears the feed keys`: `ror-onboard.js` contains `'ror-feed-blocked'`, `'ror-feed-mine'` and `'ror-feed-view'` in the wipe list.
    - `privacy names the blocked IDs`: `privacy.html` contains `피드에서 차단한 아이디`.
- [ ] **Step 2: Run the tests and check they fail.** Run `cd 배포/tools && node --test test/feed-page.test.js`. Expected: the new tests FAIL, and the old ones pass.
- [ ] **Step 3: Implement it in `ror-feed.js`, following the Interfaces above.**
  - **Loading the list:** read the stored value once. Keep only string entries, and take the last 200.
  - **Filtering in `render()`:**
    - Filter `items` through `!isBlocked(p.name)`.
    - In `postCard`, filter `p.replies` through `!isBlocked(r.name)` before counting and rendering.
    - If nothing remains after filtering, show the existing empty paragraph.
  - **The button:**
    - Class `f-block`, placed in the same `fbar` as Report.
    - It is added in the `!own` branch whether or not `me` is set.
    - Restructure the `else if (me)` branches so Report still needs `me`.
  - **The second confirm:**
    - Ask it only when `account()` is set and `mine.r` lacks the item id.
    - On yes, call the existing report path with that item, without its own confirm. Split `report` so the confirm lives in the button handler, and `sendReport(p, r, btn)` does the send.
  - **The blocked row:**
    - Put a `button('feed-blocked', …)` plus a list container after `more`, inside the feed root.
    - Re-render it in `render()`.
- [ ] **Step 4: Change the other files.**
  - Wipe list in `ror-onboard.js:736`.
  - Privacy section 2 line and the top notice.
  - Version bump to `20261208d` / `rorlabs-ko-v46`, and update the test that pins `rorlabs-ko-v45` (`feed-page.test.js:40`) and any others.
- [ ] **Step 5: Run everything and check it passes.**
  - Run `cd 배포/tools && node --test test/` and `node check-site.js`.
  - Expected: all pass (827 + new, 1 skipped) and check-site ok.
- [ ] **Step 6: Commit.**
  ```bash
  git add 배포/site 배포/tools
  git commit -m "feat: 피드 차단 — 이 기기에서만 그 아이디의 글·답글 숨기기, 풀기 목록 (20261208d)"
  ```
  Stage only the files you changed.

### Task 2: Port to staywith.tech

**Files:**
- Modify: `D:/Claude/staywith_tech/site/assets/ror-feed.js`. Same changes as Task 1. The staywith copy may differ in wording or regions, so port by change, not by copying the file.
- Modify: `site/assets/ror-onboard.js` (wipe list), `site/privacy.html` (English line + notice), and versions to `20261208e` / `staywith-v45` in `site/*.html` and `site/sw.js`.
- Test: `tools/us/feed-page.test.js` gets the same tests as Task 1, with English expectations. Also update the tests that pin `20261208d` or `staywith-v44`.

**Interfaces:**
- Consumes the same names as Task 1 (`blocked`, `isBlocked`, `block`, `unblock`, WORDS `block`/`askBlock`/`askBlockReport`/`blockedN`/`unblock`).

- [ ] **Step 1:** Write the Task 1 tests in `tools/us/feed-page.test.js` and the source tests, using the English privacy text `IDs you blocked in the feed`.
- [ ] **Step 2:** Run `node --test tools/us/feed-page.test.js`. Expected: the new tests fail.
- [ ] **Step 3:** Port the `ror-feed.js`, `ror-onboard.js` and `privacy.html` changes, and bump the versions.
- [ ] **Step 4:** Run `node --test tools/us/`. Expected: all pass (960 + new).
- [ ] **Step 5:** Commit with `feat: feed block — hide an ID's posts and replies on this device, with an unblock list (20261208e)`.
