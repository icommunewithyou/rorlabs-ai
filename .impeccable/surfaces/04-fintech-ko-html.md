---
version: 1
slug: "04-fintech-ko-html"
primary_target: "사이트_시안/04_fintech_ko.html"
related_targets: []
---

## Scope

Korean homepage design study for rorlabs.ai, `사이트_시안/04_fintech_ko.html`. It does not touch the live site under `배포/site/`. Visitor mode: Persuade.

## Audience, action, proof

- Audience: Korean office workers and the self-employed in their 30s–50s, arriving on the Korean site.
- Action: 「질문 8개로 시작하기」, the eight-question quick score.
- Proof: the live 3D risk solar system, a working app-style score screen, a data receipt of what leaves the device, and a working "미래의 나" slider. Every number is a labelled sample (예시).

## Constraints

- Keep the orbit logo, the current Korean copy and the sun-and-nine-planets 3D scene. The scene loads the production `ror-3d.js` and `ror-3d.css` unchanged.
- No eyebrow kickers and no section numbers. The current eyebrow text moves out of the kicker position.
- No horizontal overflow at 375px. The primary button works before any 3D loads.

## Direction contract

THESIS: Number first. The score, its range and its yearly won cost appear before any claim, and the live 3D risk solar system and a real app screen carry the proof. The page refuses the category's gradient hero and its row of same-size icon cards.

OWN-WORLD: Near-white ground faintly tinted toward the logo violet, ink #120E26, and one violet accent (#8A76F7) reserved for the primary action and the "me" marker. Planet colours live only inside the 3D scene. Pretendard Variable throughout, with tabular figures for every number. 1px hairlines, 20px radii on panels and fully round buttons, and soft offset shadows. Glass appears only where content sits over the moving scene.

STORY: The visitor understands that nine everyday risks become one score in won. They believe it from the receipt of exactly what leaves the phone. Then they press 「질문 8개로 시작하기」.

FIRST VIEWPORT: At 1440×900 the left five of twelve columns hold the logo nav, a 64px two-line H1 with 「점수 하나로」 set in violet weight (no gradient), an 18px lead at 46ch, a 56px violet primary button and a quiet text link for 「나의 모든 정보로 찐위험 보기」. The right seven columns hold the 3D sun with the 542 label and nine tagged planets, with the caption pill beneath. A sample-labelled proof line closes the column. On a 390px phone the scene takes the top 44svh and the headline and button sit directly below, with the button inside the first 844px.

FORM: canon, the category-standard fintech landing played straight at Awwwards Site-of-the-Day craft (the standing exit, not on the ordered list). seed:a9e9a6f44dc1773d. Signature interaction: scrolling flies the camera through five chapters. Motion grammar: one exponential ease-out reveal per chapter from an already-visible state, plus a future slider that bends the path.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Resolved

- Where the score is computed: the code computes both steps in the browser (`ror-onboard.js` → `ROREngine.stage1/stage2`), so 「계산은 내 폰 안에서 끝납니다」 stands. The stale privacy line (웹은 지금도 서버에서 계산합니다) is dropped from the study and reported to the owner.

## Adaptations

- The hero H1 sets as three lines (흩어져 있던 / 내 위험, / 점수 하나로 봅니다.) rather than two. At 58px the Korean phrase 「흩어져 있던 내 위험,」 is wider than the 5/12 copy column, and the scene needs the 7/12 track because `ror-3d.js` scales the planet row to the stage width.
- The primary button and the "me" marker use `--action` #6B55E8, not the logo's #8A76F7: white on #8A76F7 is 3.49:1 and fails WCAG AA, while white on #6B55E8 is 5.13:1. #8A76F7 stays on the logo and as the scene's `--navy`.
- The display size is capped at 58px rather than 64px so the Korean H1 holds within the 5/12 column. The lead is 19px at 30em on desktop and 16px on mobile.
- At ≤960px the sample score line sits after the CTA and before the lead (CSS `order`), so it stays in the first viewport.
- The sticky nav is translucent everywhere, not only over the scene.
