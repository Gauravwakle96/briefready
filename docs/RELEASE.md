# BriefReady · release and judging notes

## Round 3 release (The Finish) — 23 December 2026

Round 3 adds three upgrades to the Round 2 workbench: **ScopeGuard** (client change management with approvals and version restore), **TrustGuard** (per-finding evidence verification, in-browser 20-case evaluation and audit JSON export) and an **Offline-First PWA** (build-generated service worker, verified offline-ready state, optional install and error boundary). Round 2 behaviour and privacy guarantees are kept. Full notes: [ROUND3.md](../ROUND3.md). Judge demo script: [DEMO.md](DEMO.md).

| Round 3 check | Observed result (Node 24.14.1, Windows 11, Chrome stable) |
| --- | --- |
| Lint and strict typecheck | Pass |
| Vitest | 176/176 passed across 8 files, including 17 ScopeGuard change tests and 10 TrustGuard audit tests |
| Deterministic evaluation | 20/20 passed against the project engineering labels; 69/69 exact citations, 37/37 expected launch items, 0 unsupported launch claims, 20/20 blockers in the top three, 0 misses |
| Static and AI builds | Both passed. `dist/sw.js` and `dist-ai/sw.js` are generated with 15 app-shell precache entries; demo media, PDFs and evidence images are excluded |
| Static Chrome E2E | 24/24 passed, including ScopeGuard, TrustGuard, privacy with app-shell cache assertions, 2 PWA tests and axe accessibility checks |
| AI Chrome E2E | 5/5 passed against the local simulated provider server |

- **PWA evidence:** first visit registers and verifies the cache; offline reload opens the app; the status chip shows Offline and Offline ready only when the page is controlled and essential files are verified; local analysis and the 20-case evaluation work offline; direct offline navigation works; reconnect shows Online; a second visit keeps one clean `briefready-shell-*` cache. Cache matching uses `ignoreVary` because the preview server sends `Vary` headers. Cached responses strip `Content-Encoding`, `Content-Length` and `Transfer-Encoding` because `fetch()` already decodes the body.
- **ScopeGuard evidence:** the browser test compares `Please add a photo gallery. Launch by 19 April 2027.`, rejects the date, accepts the gallery, applies with confirmation, checks the brief and checklist, restores Approved version 1 and confirms history entries.
- **TrustGuard evidence:** the browser test inspects the Schedule finding, runs the 20-case evaluation and downloads `briefready-audit-*.json`. The UI states that evaluation labels are project engineering labels, not an independent accuracy measure.
- **Privacy after PWA:** only `briefready-shell-*` caches may exist; private request text, edits and replies are absent from cache keys and entries and from network requests, URLs, local/session storage and IndexedDB. Reload clears the review.
- **Release status:** Round 3 is committed on `main` and deployed to Vercel. The public static demo does not call AI providers. Live deployment verification found that Vercel's brotli `Content-Encoding` header broke offline navigation from the cached HTML; the service worker now strips transfer-encoding headers before caching, and the live offline reload was retested after redeploy.
- **Limitations:** Chrome on Windows only; install prompt click, Firefox, Safari and real mobile install were not tested; offline AI API failure was not tested in a browser; independent human labelling of the evaluation set and real assistive-technology sessions remain open.

## Starting point and build record

The checkout had no commits and no remote. The prior session created the project specification, a React/Vite scaffold and four initial domain files. Its typecheck failed on an ES2023 array method under the ES2022 target. There was no browser entry point, reviewed state, user interface or test suite. This implementation reused the original modules and repaired the compatibility and dependency issues. The local checkout keeps the earlier Reqwise directory name. BriefReady is the public product name in the latest build brief.

The three descriptions below come from the supplied development plan. The organiser’s Round 2 receipt and edition-specific build window are outstanding. The repository records actual work and commit times. The organiser determines eligibility and round scores.

## Architecture and technical decisions

```mermaid
flowchart LR
  A[Request text] --> B[Browser worker]
  B --> C[Clauses and exact source offsets]
  C --> D[Decisions and scope rules]
  D --> E[In-memory review]
  F[Reviewer edits] --> E
  G[Client reply] --> H[Preview and guarded patch]
  H --> E
  E --> I[Findings and highlighted source]
  E --> J[Brief, checklist and questions]
  E --> K[Change history and targeted Undo]
  J --> L[Clipboard or selectable text]
```

Sources retain the original JavaScript string. Citations use half-open UTF-16 offsets and a source ID. Repeated text keeps separate spans. A missing field carries an explanation. Supported statements carry evidence. A reviewer can correct a finding and the original quote remains inspectable.

Status is Confirmed, Unclear or Missing. Decision kind, phase and conditions are separate. A client can confirm that payments are excluded without creating a launch payment task. The checklist projection includes confirmed launch deliverables plus explicitly labelled reviewer items. All copy operations use the same selectors as the visible output. Unknown clauses are queued for human review. A required reservation outcome and its open implementation choice have separate IDs.

A reply preview contains the targeted decision, prior and proposed values, exact reply source, affected records, remaining gaps and the current revision. Apply rejects a stale preview. Previously edited wording requires a choice. A contradictory reply requires explicit review. Undo restores the affected record patches and wording only when their corresponding values are still current. Other decisions and their edits survive. The history retains both the reply and the undo entry.

React and strict TypeScript implement the UI and contracts. Vite bundles the app and its worker. CSS handles transitions, the product preview and reduced motion. React renders project strings as text. The original static release runs over HTTPS with no backend and no account or durable project storage. The optional AI integration uses a separate server build. [AI architecture, privacy and verification](AI.md)

## Three improvements under review

| Planned commitment | Observable behaviour | Evidence |
| --- | --- | --- |
| Preserve exclusions, timing and contradictions | Launch + later work stays separate. Conflicting launch instructions expose both quotes and withhold the item from the checklist. Distinct conditions retain separate decisions. | Analysis tests, boundary tests, Scope intelligence and the 20-case evaluation |
| Say which decision the question blocks | A booking link and a custom form require different effort. Scope-changing decisions precede date, ownership and design preferences. Each question has an explanation. The copied message contains only client-facing questions. | Pottery questions, rule tests and browser walkthrough |
| Apply a client reply with a visible change | The existing-link reply updates the reservation line, keeps the URL open and can be reversed. The same flow handles ownership or a date. Stale, vague and manual-edit cases are covered. | State and browser tests, reply preview screenshot and history |

## Static release test observations

| Local release check | Observed result |
| --- | --- |
| Clean install, lint, strict typecheck, Vite production build | Passed with Node 24.14.1. On Windows the first clean install encountered an in-use esbuild executable. Stopping the project preview allowed the clean install to finish. The preview was restarted. |
| Vitest | 100/100 domain and review-state cases passed. |
| Playwright and axe | 18/18 production-browser tests on the local release, including editing client questions. The accessibility test scans seven screens and states. The first scan found one inappropriate ARIA label on the example step indicator. Adding its graphic role produced zero reported violations on all seven. |
| Dependency audit | Zero reported npm advisories, including development dependencies. npm marks the installed ESLint 9 release as out of support. |
| Static privacy protection | The production Content Security Policy disables outgoing fetch, XHR and socket connections. The app and its worker load from the hosting origin. The development server uses its own hot-reload connection. |

- Baseline lint passed. Typecheck/build stopped on `Array.findLast`, Vitest had no test files and the earlier test dependencies had advisories. The ES2022-compatible search and Vitest upgrade resolved those baseline failures.
- The initial domain run passed 80/81. “We want the website ASAP.” incorrectly produced a missing timeline. The parser now cites the urgency as unclear. The original case remains in the suite.
- The initial 16-case browser suite passed 13. Two failures used ambiguous test locators. One revealed a real focus issue in the reply dialog. Scoped role locators and explicit initial textarea focus fixed the three failures. The subsequent browser run passed 16/16.
- The first GitHub Actions run passed the build and domain checks, then failed while installing optional system font packages for Chromium. The workflow now uses preinstalled Google Chrome on a pinned Ubuntu runner and still runs the complete browser suite before deployment.
- The separate 20-request engineering evaluation was frozen before its first run. It includes five minimal pairs and ten additional requests. First run found 37/37 labelled launch deliverables, 0/37 unexpected launch items, 4/4 labelled exclusions, 2/2 labelled conflicts, 20/20 requests with an acceptable first blocker among the top three, and 69/69 valid citation slices. The JSON files preserve each input, expected and actual topics, finding values, classifications, quotes, pass/fail and misses. Matching offsets is a mechanical check. Independent human judgement about meaning is pending.
- Inputs, replies, reviewer text and undo were exercised in a fresh browser context. The privacy test checks request bodies/URLs, the route, origin of resources, local/session storage, IndexedDB, Cache Storage and reload. A blocked clipboard exposes selectable current text.
- Verify the exact matching source revision and deployment with the GitHub Actions run for the release. Automated browser checks cover desktop Chrome/Chromium at 390, 768 and 1440 CSS pixels, keyboard navigation and reduced motion. Axe results supplement the browser checks.

[First evaluation](evidence/evaluation-first.json) · [Same-input regression evaluation](evidence/evaluation-regression.json) · [Desktop workspace](evidence/workspace-desktop.png) · [Mobile workspace](evidence/workspace-mobile.png) · [Reply preview](evidence/reply-preview.png)

The judge walkthrough was recorded directly against the public Pages build at revision `689d138`. It uses the real worker, copy control, Apply and Undo, followed by analysis of a fresh request. The recording has 14 English caption cues. Playback metadata reports 93 seconds, including recording setup and final frames. The screen recording predates the optional client-question wording editor. That editor has a separate browser case for edit, copy, reply and Undo.

[Captioned walkthrough](https://briefready-gamma-five.vercel.app/demo) · Historical deployment run for the recorded build](https://github.com/Gauravwakle96/BriefReady/actions/runs/48655147619) · [Accessibility scan](evidence/accessibility.json)

## Local AI and MediConnect verification

| Check | Observed result |
| --- | --- |
| Lint, type check and both production builds | Passed with Node 24.14.1. Rollup removed two misplaced annotations in Zod and finished both builds. |
| Vitest | 149/149 passed, including structured output, consent, bounded retries, evidence checks and the MediConnect regression cases. The V8 report for the domain and server modules measured 90.81% line and 78.28% branch coverage. Browser coverage is reported separately. |
| Deterministic evaluation | 20/20 passed against the existing engineering labels. The checklist matched 37/37 expected launch items with zero unexpected items. All 69 citation slices matched. |
| Chrome and axe | 20/20 browser-only and 5/5 AI browser tests passed. The AI suite uses simulated upstream responses. The browser-only suite exercised the MediConnect payment resolution and Undo, keeping both budget and deadline conflicts visible. Automated axe scans reported zero violations in the seven tested browser-only screens and states and the AI consent screen. |
| Dependency audit and credential scan | npm reported zero vulnerabilities. The credential scan reported zero matches in repository text and built assets. |
| Node startup | The AI build started on loopback port 4179. With no keys configured, the status route reported zero providers and the analysis API returned the local-fallback status. |

The MediConnect fixture reproduces the two supplied payment statements. The other healthcare details are synthetic. The AI browser suite and live synthetic provider checks cover connectivity, exact citations and fallback. Independent assessment of interpretation quality is pending. The public Vercel site serves the last pushed static release. AI-mode source and verification are in the local checkout and are not part of the live static build. [AI architecture, pricing and privacy](AI.md) · [MediConnect fixture](../tests/fixtures/mediconnect.ts)

## Team and material disclosures

| Participant | Planned responsibility |
| --- | --- |
| Gaurav Wakle · lead | Scope, decision contract, integration, reply lifecycle, deployment and judge walkthrough |
| Savinay Pathak | Parsing, evidence spans, phase/negation/conflicts, question order and rule tests |
| Rudransh Jaiswal | Responsive workspace, editing, highlighting, motion and accessibility |
| Pranad Bhale | Evaluation cases, browser verification, freelancer pilot and regression evidence |

Gaurav supplied the problem, team roster, workflow and acceptance scenarios. OpenAI Codex significantly assisted with the initial scaffold, implementation, fixtures, documentation and automated verification, including the Gemini and Groq integration, consent flow and MediConnect regression tests. Team members should record their actual personal work and explain it before submitting contributions. This register records planned ownership only.

React/React DOM (MIT), Vite and its React plugin (MIT), TypeScript (Apache-2.0), ESLint and Vitest (MIT), Playwright (Apache-2.0), axe-core (MPL-2.0), Lucide (ISC, with inherited icon notices), and locally hosted Geist (SIL OFL-1.1) are external components. Exact versions are in the lockfile. The team supplied the pottery example. The test inputs are synthetic engineering examples. The CSS, screens and text interactions were implemented in this repository. GitHub provides the repository, Actions and Pages hosting.

## Limitations and next evidence

- Local rules cover explicit English project instructions, with deeper coverage for websites and common software commitments. Complex references, unfamiliar features, mixed-language messages and subtle revision intent can need human correction. Inspect source evidence before sending the brief.
- Relative date expressions are kept in client wording. A precise calendar date, locale or timezone may still need the client’s answer. Questions are qualitative decision priorities. The product does not calculate a monetary quote.
- One tab supports one review. Copy before reload. There is no account sync, durable project history or multi-user editing.
- Automated checks are engineering evidence. Three freelancer sessions, two independent label reviewers, a usability-driven fix/retest and each member’s actual contribution declaration remain open. Native Safari, Firefox and real assistive-technology user sessions are additional coverage opportunities.
- Extend vocabulary and conditional/reply coverage using failures observed during the pilot. Future work can explore a local model on a new labelled set while preserving citation and human-review guarantees.

[Freelancer pilot](PILOT.md) · [Official rubric](https://docs.google.com/document/d/1eaj1BcBkqxv03VBtTcBCkiPiOsy82leh/edit) · [Vite static deployment](https://vite.dev/guide/static-deploy) · [Playwright assertions](https://playwright.dev/docs/test-assertions) · [Safe text rendering guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
