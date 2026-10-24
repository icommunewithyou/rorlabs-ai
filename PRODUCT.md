# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML, CSS and plain JavaScript, no framework or build step (`배포/site/`). The same web front-end is wrapped as Android and iOS apps with Capacitor 8 (`app/`). Design studies live as standalone HTML files in `사이트_시안/`.

## Users

Primary: ordinary people living in Korea, mainly office workers and the self-employed in their 30s to 50s. They come to the Korean site (`배포/site/ko/`) wanting to see their everyday risks as a number. The English site (`배포/site/index.html`) serves the same product for visitors abroad.

## Product Purpose

ROR Labs (Personal Risk & Return) puts a person's risks across health, money, driving, home, mind and relationships, and other areas into one Safety Score out of 1,000. It also shows what those risks are likely to cost in a year, the range around the score, and the factors behind it. The first action asked of a visitor is to get a score from eight questions (Korean: 「질문 8개로 시작하기」). A second step uses more of their own data for a precise score.

Success means the visitor understands their score and its cost, trusts that their inputs stayed private, and picks one change worth making.

## Positioning

Income, assets, health answers and addresses are never stored on the server. The calculation runs on the visitor's own device: `ror-onboard.js` computes both the eight-question score (`ROREngine.stage1`) and the precise score (`stage2`) in the browser. A no-store server compute endpoint (`/api/compute`) exists but the site never switches it on. The server receives only scores through `/api/scores`. The live site's privacy line saying the web computes on the server is out of date. The server keeps only a pseudonymous token, scores, error ranges and rough risk bands. Personal data stored on the device is encrypted with a passphrase key (PBKDF2 → AES-256-GCM).

The score is anchored to money. 500 means carrying your fair share of risk. Each doubling of expected loss costs 100 points, and the score caps at 1,000.

## Operating Context

- Nine scored risk areas: health, accidents, crime, scams, money, environment, social, law, infrastructure.
- Two-step onboarding: eight questions give a quick score, then optional linked data and files give a precise score.
- The product's features are:
  - a Today view (score, range, yearly cost, reason, one action);
  - a weekly recap;
  - cohort trends and a feed shown only as aggregates of 50+ people;
  - polls and votes on what to score next;
  - an on-device Ask assistant (coming soon);
  - a "Future me" projection over 5–20 years (in the works);
  - a 4:5 share card that carries only the score, range and area names;
  - a data receipt and a delete-everything control.
- Sign-in uses face or fingerprint. The app is dark by default on the phone and light on the web. Notifications fire only when a score drops.

## Capabilities and Constraints

- The live site has a 3D "risk map" scene: you as a sun and nine risk planets sized by potential loss, with cohort stars around you. The scene never takes clicks, never hijacks scroll, and falls back to a still image on weak devices (`docs/superpowers/specs/2026-09-27-rorlabs-3d-design.md`).
- No horizontal overflow at 375px width. The primary button must be visible and usable before any 3D loads.
- Any change under `배포/site/` triggers app builds in CI. New design studies go in `사이트_시안/` and do not touch the live site.
- The score is a statistical estimate, currently at stage 1 of 4 in validation.
- Undecided: pricing ("이용자가 어느 정도 모인 뒤에 정하겠습니다"). Ask is coming soon, and Future me is in the works.

## Brand Commitments

- Name: ROR Labs, with the domain rorlabs.ai. Logo assets are the orbit mark and lockup (`배포/site/assets/ror-mark-orbit.svg`, `ror-mark-orbit-dark.svg`, `ror-lockup-orbit.svg`; studies in `사이트_시안/logo/`).
- Taglines: "Your risk, in one score." / 「내 위험, 점수 하나로」.
- Standing visual preference (chosen 2026-10-24): the familiar fintech landing-page form, played straight. The craft bar is sites featured as Awwwards Site of the Day. Keep the orbit logo, the current Korean copy and the sun-and-nine-planets 3D scene.
- Voice: plain and direct, with no jargon. It explains the maths, says what stays on the phone, and is honest about uncertainty, for example "the range gets wider the further ahead you look".

## Evidence on Hand

- The only real source of numbers is the live score engine (`배포/site/assets/engine.js`).
- Every number on the current homepage is a sample, not real usage. This covers 3,412 people, the +14 points, the 542 sample score, the group feed posts and the poll counts. Future work must keep labelling them as samples and must not present them as real users, testimonials or results.
- There are no real testimonials, customer logos, press or pricing yet.

## Product Principles

1. Number first, then the reason, then one thing to do.
2. What you typed stays on your phone. Say exactly what leaves it.
3. Show uncertainty as a range, never as false precision.
4. Others appear only as aggregates, never as individuals.
5. Score risk in money terms, including mind and relationships, rather than offering wellbeing tips.
