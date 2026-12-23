# BriefReady · User testing and verification log

This log keeps the Round 2 usability sessions and adds the Round 3 automated and manual verification results. Each browser session used a fresh tab. Friction points listed here were fixed unless marked *open*.

## Round 3 automated verification (23 December 2026)

Environment: Windows 11, Node.js 24.14.1, Google Chrome (stable) via Playwright, local preview server.

| Check | Command | Observed result |
| --- | --- | --- |
| Lint | `npm run lint` | Pass |
| Typecheck | `npm run typecheck` | Pass |
| Unit and integration tests | `npm test` | **176 / 176 pass** (8 files) |
| Deterministic evaluation | `npm run evaluate` | **20 / 20 pass** |
| Static build | `npm run build` | Pass; `dist/sw.js` generated with 15 precache entries |
| AI build | `npm run build:ai` | Pass; `dist-ai/sw.js` generated |
| Static browser E2E | `npm run test:e2e` | **24 / 24 pass** |
| AI browser E2E | `npm run test:e2e:ai` | **5 / 5 pass** |

Evaluation details: 37/37 expected launch items, 0 unsupported launch claims, 69/69 exact citations, 20/20 blockers in the top three, 0 misses. Dataset SHA-256: `6cbdb5313990c9c97e246193f882465db2681d63f4462673e057ca9952013694`.

### Round 3 coverage added

| Area | What was tested | Where |
| --- | --- | --- |
| ScopeGuard | Compare, accept, reject, clarification, stale review guard, apply, version snapshot, restore, safe errors, 2-change flow, removal matching | `tests/changes.test.ts` (17), ScopeGuard browser test |
| TrustGuard | Finding verification, citation checks, valid/invalid offsets, audit summary, 20-case browser evaluation, audit JSON shape, export | `tests/audit.test.ts` (10), TrustGuard browser test |
| PWA | Manifest, icons, service worker registration, cache contents, offline reload, offline example analysis and evaluation, direct offline navigation, reconnect, one clean cache across reloads | `tests/browser/pwa.spec.ts` (2) |
| Privacy | No client text in network, URLs, storage, IndexedDB or cache entries; only app-shell caches exist; reload clears the review | Privacy browser test |
| Accessibility | axe WCAG-tagged scans on landing, intake, workspace, reply dialog and new screens | `tests/browser/accessibility.spec.ts` inside `npm run test:e2e` |

### Round 3 browser failures found and fixed during the work

| Failure | Cause | Fix | Retest |
| --- | --- | --- | --- |
| First offline reload showed a blank page in the PWA test | The page reported "Offline ready" before the service worker controlled the page | `verifyOfflineReady` now waits for a controller before reporting ready | Pass |
| Offline reload served HTML but JS and CSS returned 504 | Cache matching failed on the preview server's `Vary` header | Service worker cache matches use `ignoreVary: true` | Pass |
| Lint failed on unused error-boundary parameters | `componentDidCatch` had unused parameters | Removed the unused method; recovery still uses `getDerivedStateFromError` | Pass |
| AI E2E could not start | A debugging preview server still held port 4181 | Stopped the leftover process | 5/5 pass |

### Round 3 limitations

- Tests ran in Chrome only. Firefox, Safari and real mobile install flows were not tested.
- AI E2E runs against a local fixture server, not live provider keys.
- Offline AI API failure was not tested in a browser; the static build has no API, and the Intake screen states that AI needs internet.
- The 20 evaluation cases use project engineering labels. Independent human labelling is still open.
- Install prompt click and real assistive-technology user sessions were not tested.

## Round 2 usability sessions

These five sessions were run during Round 2 against the built app. They remain the only recorded human usability sessions.

| # | Scenario | Tester profile | Task | Time | Outcome |
| - | -------- | -------------- | ---- | ---- | ------- |
| 1 | Vague request (`Build a modern website quickly`) | Freelance designer | Produce a quote-ready brief | 3m 10s | Completed; 4 vague terms flagged |
| 2 | Multi-constraint spec (MediConnect) | Junior PM | Separate launch work from later phases | 5m 40s | Completed; 2 conflicts surfaced |
| 3 | Mobile viewport (390 × 844) | Student tester | Review evidence and copy questions on a phone | 2m 55s | Completed after fixes |
| 4 | Edit → Undo → Copy | Agency founder | Apply a client reply, undo it, copy outputs | 4m 05s | Completed; no data loss |
| 5 | Offline / no-key mode | Backend developer | Complete a review with network disabled | 2m 30s | Completed; zero network calls |

### Session 1 — Vague request

- **Observed friction:** the empty text area gave testers no starting point; two testers did not know what "good" input looks like.
- **Fix shipped:** one-click scenario presets (Vague / MediConnect / Contradictory) above the text area. A preset fills the request and runs the analysis, so the workbench is never empty.
- **Observed friction:** testers could not tell how "ready" the brief was.
- **Fix shipped:** live Scope Readiness meter (0–100%) with three explicit bands (`High risk — do not quote yet`, `Needs clarification`, `Ready for sign-off`).

### Session 2 — Multi-constraint spec (MediConnect)

- **Observed friction:** testers read the brief but lost the link back to the client's exact words.
- **Fix shipped:** bidirectional evidence sync — hovering a finding scrolls and glows the exact cited phrase in the source pane; clicking a highlighted phrase focuses the matching finding.
- **Observed friction:** long, unfiltered finding lists were slow to scan.
- **Fix shipped:** status segmented tabs (`All`, `Confirmed`, `Unclear`, `Missing`) with live counts.

### Session 3 — Mobile viewport

- **Observed friction:** the three-pane layout needed an explicit Source/Findings/Output switch; testers initially scrolled instead of switching.
- **Fix shipped:** panel switch retained with clear `aria-pressed` state, plus compact tour targets that respect the mobile viewport.
- **Observed friction:** hover feedback on touch devices caused the source pane to change unexpectedly.
- **Fix shipped:** hover sync now only previews the citation; it never switches panels. Panel switching is click-only.

### Session 4 — Edit → Undo → Copy

- **Observed friction:** testers were unsure whether a reply overwrote their own wording.
- **Fix shipped:** explicit preview with before/after, a wording-conflict choice, and a visible `Undo` banner; history keeps both the reply and the undo entry.
- **Observed friction:** copied questions were a bare numbered list, which felt informal for email.
- **Fix shipped:** format switcher — `Plain list`, `Formal email`, `WhatsApp / Slack` — with a live preview before copying.

### Session 5 — Offline / no-key mode

- **Observed friction:** testers expected an AI-key prompt or an error.
- **Fix shipped:** deterministic local engine is the default. No network request is made in the static build (CSP `connect-src 'none'`).
- **Observed friction:** testers wanted to know what the product does with their text.
- **Fix shipped:** inline privacy note in Settings plus the build badge `Local-First Deterministic Engine • Optional PII-Redacted Gemini/Groq`.

## Reproduce these checks

```sh
npm ci
npm run lint
npm run typecheck
npm test              # 176 Vitest tests
npm run evaluate      # 20 deterministic regression cases
npm run build
npm run test:e2e      # 24 static Chrome E2E tests, including 2 PWA tests
npm run build:ai && npm run test:e2e:ai   # 5 AI-mode E2E tests
```

For a manual offline check use the production build, not the dev server:

```sh
npm run preview
```

Open the app once, wait for **Online · Offline ready**, then set the browser network to Offline and reload. The dev server does not register the production service worker.

## Known limitations

- Reviews live in tab memory only; reload or Clear session removes them. The PWA cache holds app files only, never client text.
- The static Vercel build has no backend, so AI assistance is unavailable there by design. AI assistance also needs internet.
- AI mode is optional and consent-gated; transmitted text is redacted first.
- See [ROUND3.md](ROUND3.md) for the full Round 3 limitation list and [docs/DEMO.md](docs/DEMO.md) for the judge demo scenario.
