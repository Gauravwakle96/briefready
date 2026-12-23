# BriefReady · Round 3 (The Finish)

**Team KUROYOSHI · CodeFrontier Round 3**

BriefReady turns a client message into an evidence-linked project brief, launch checklist and ranked client questions. Round 3 adds three upgrades on top of the Round 2 workbench: **ScopeGuard**, **TrustGuard** and an **Offline-First PWA**. Existing Round 2 behaviour is kept.

- **Live app:** <https://briefready-gamma-five.vercel.app/>
- **Source:** <https://github.com/Gauravwakle96/briefready>
- **Demo scenario:** [docs/DEMO.md](docs/DEMO.md)
- **Test and user evidence:** [TESTING.md](TESTING.md) · [docs/RELEASE.md](docs/RELEASE.md)
- **Round 2 submission:** [BriefReady_Round2_Submission.pdf](public/BriefReady_Round2_Submission.pdf)

> Release status: Round 3 is committed on `main` and deployed to the live Vercel URL from the latest `main` commit. Submission is still pending.

## What Round 3 adds

### 1. ScopeGuard — client change management

**Problem:** a client sends a new message after the brief is approved. Editing the brief by hand loses the approved wording, hides what changed and makes rollback hard.

**What ships:**
- New **Client changes** tab in the workspace.
- Paste a new client message. **Compare changes** shows a change set with category, phase, before/after wording, the exact quote from the new message and the approved evidence.
- Each change has an explicit decision: **Accept**, **Reject** or **Needs clarification**. Unreviewed or rejected changes never touch the brief.
- **Review and apply** opens a confirmation dialog. Applying updates the brief, checklist, questions and history in one step, and first saves the current brief as a version.
- **Version history** lists saved versions. **Restore** brings a version back and saves the replaced current version first. History records both apply and restore events.
- Bad input (blank, over 20,000 characters, repeated comparison on a changed review) shows a clear message and keeps the current brief.

**Code:** `src/domain/changes.ts`, `src/ui/Changes.tsx`, version state in `src/domain/review.ts`, styles in `src/neon.css`.
**Tests:** `tests/changes.test.ts` (17 cases) and one browser E2E test.

### 2. TrustGuard — evidence, verification and evaluation

**Problem:** a judge or reviewer needs to know why each finding exists, whether its quote is real, and whether the whole engine still passes its regression set.

**What ships:**
- New **Trust & evidence** tab.
- A summary of the current review: findings, supported, partially supported, unsupported, conflicting, missing evidence and open blockers. All numbers are calculated from the current review.
- **Finding verification** list. Each row expands to show the value, reasons, checks and every attached citation with its source offset, quote and validity result. An existing quote is checked as a location, not treated as proof that the interpretation is right.
- **Evaluation runner**: runs the same 20 regression cases as `npm run evaluate` inside the browser and shows pass/fail, launch items, citation counts and detail for each case. The panel says clearly that these are project engineering labels, not an independent or universal accuracy measure.
- **Download audit JSON**: exports the current review audit and the last evaluation result (if any) as a local file. No upload or network call.
- **Code:** `src/domain/audit.ts`, `src/domain/evaluation-cases.json`, `src/ui/Trust.tsx`, styles in `src/neon.css`.
- **Tests:** `tests/audit.test.ts` (10 cases) and one browser E2E test.

### 3. Offline-First PWA

**Problem:** the app must open and run local analysis in a room with no internet, and it must not surprise the user with a false "offline ready" claim.

**What ships:**
- Web app manifest, 192/512/maskable icons and mobile install metadata.
- A service worker generated at build time from the real build output. It precaches only the app shell (HTML, JS, CSS, fonts, icons, manifest). Demo video, PDFs and evidence images stay out of the cache.
- Cache version changes with the build, and old app caches are removed on activation.
- Offline navigation falls back to the cached `index.html`. `/api/` responses and non-GET or cross-origin requests are never cached.
- Topbar status chip shows **Checking**, **Online** or **Offline**. **Offline ready** appears only after the page is controlled by the service worker and the essential files are verified in Cache Storage.
- **Settings → Offline use and installation** shows the connection, verified cached file count, optional install button or browser menu steps, and standalone-app status.
- AI assistance needs internet and says so. Local analysis works offline.
- Error boundary shows a recovery screen instead of a blank page if the app fails to render.
- **Code:** `src/pwa-sw.ts`, `src/pwa.ts`, `src/ui/ErrorBoundary.tsx`, `public/manifest.webmanifest`, `public/icons/`, build plugin in `vite.config.ts`, UI in `src/App.tsx` and `src/ui/Intake.tsx`.
- **Tests:** `tests/browser/pwa.spec.ts` (2 browser E2E tests). The privacy E2E test now allows only `briefready-shell-*` cache entries and checks that private request text, edits and replies are not in any cache key or entry.

## Round 3 verification results

Run on 23 December 2026 on Windows 11 with Node.js 24.14.1 and Google Chrome (stable).

| Check | Command | Observed result |
| --- | --- | --- |
| Lint | `npm run lint` | Pass |
| Typecheck | `npm run typecheck` | Pass |
| Unit and integration tests | `npm test` | **176 / 176 pass** (8 files) |
| Deterministic evaluation | `npm run evaluate` | **20 / 20 pass**; 69 / 69 exact citations, 0 unsupported launch claims, 37 / 37 expected launch items, 20 / 20 blockers in the top three, 0 misses |
| Static build | `npm run build` | Pass; generates `dist/sw.js` with 15 precache entries |
| AI build | `npm run build:ai` | Pass; generates `dist-ai/sw.js` |
| Static browser E2E (Chrome) | `npm run test:e2e` | **24 / 24 pass**: workspace, ScopeGuard, TrustGuard, privacy, keyboard, 390/768/1440 px, 2 PWA tests, accessibility |
| AI browser E2E (Chrome) | `npm run test:e2e:ai` | **5 / 5 pass** against the local fixture server |

The 8 unit test files include the new `changes.test.ts` (17) and `audit.test.ts` (10). The accessibility suite is part of the 24 static browser tests.

### What the PWA browser test proves
- First online visit registers the service worker and verifies the cache.
- Cache Storage contains one `briefready-shell-*` cache with HTML, JS and CSS.
- After the browser goes offline, reload opens the app shell, the status chip shows **Offline** and **Offline ready**, and the pottery example, local review and 20-case evaluation still run.
- A direct offline navigation to `index.html` still opens the app.
- Reconnecting returns the chip to **Online**.
- A second visit keeps one clean app cache and the page is controlled before offline-ready is shown.

### What the privacy test proves
- Request text, reviewer edits and client replies do not appear in network requests, URLs, local storage, session storage, IndexedDB, or any cache key or cache entry.
- Only `briefready-shell-*` caches may exist.
- Reload clears the review from tab memory.

## Judge demo scenario (about 5 minutes)

Full script with expected results: [docs/DEMO.md](docs/DEMO.md).

1. Open the live app. Wait for the topbar chip to show **Online · Offline ready**.
2. Open **New brief** → **Open pottery example**.
3. Show exact evidence in **Review**, then **Client changes** → compare a follow-up message, accept one change, reject another, apply, and restore the previous version.
4. Open **Trust & evidence** → expand a finding, run the 20-case evaluation, download the audit JSON.
5. Use browser developer tools to go offline (or the offline run on the local preview): reload the app, reopen the example and run local analysis. AI is disabled offline by design.
6. Optional: open **Client questions**, record the reply `Use our existing booking link.`, preview, apply and undo.

## Known limitations

- **One tab, one review.** Reviews live in tab memory. Reload or Clear session removes them. There is no account, database or project sync.
- **PWA scope.** Chrome on Windows was tested. Install prompt click, Firefox, Safari and native mobile installation were not tested. Offline AI failure was not tested in a browser because the static build has no API; the UI states the limitation.
- **Host response headers.** Cached responses are stored with a clean body and without `Content-Encoding`, `Content-Length` or `Transfer-Encoding` headers, because Vercel's brotli header broke offline navigation. This was found during the live deployment check and fixed in `src/pwa-sw.ts`.
- **TrustGuard evaluation.** The 20 cases are project engineering labels. The browser runner uses the same dataset as `npm run evaluate`. Independent human labelling and pilot evidence remain open.
- **ScopeGuard.** Change extraction uses the same deterministic English rules as the main engine. Complex, mixed-language or vague follow-up messages may need manual edits or the **Needs clarification** decision.
- **Accessibility.** Automated axe checks pass on the tested screens. Real assistive-technology sessions were not run.
- **Deployment.** The public Vercel URL serves the latest pushed and deployed Round 3 build. The old GitHub Pages URL is not used.

## Files added or changed in Round 3

- `src/domain/changes.ts`, `src/domain/audit.ts`, `src/domain/evaluation-cases.json`
- `src/ui/Changes.tsx`, `src/ui/Trust.tsx`, `src/ui/ErrorBoundary.tsx`
- `src/pwa.ts`, `src/pwa-sw.ts`, `public/manifest.webmanifest`, `public/icons/*`
- `src/domain/review.ts` (version snapshots and event types), `src/ui/Workspace.tsx` (two new tabs), `src/App.tsx`, `src/Intake.tsx`, `src/main.tsx`
- `vite.config.ts` (service worker build plugin), `index.html`, `src/neon.css`, `tsconfig.json`
- `tests/changes.test.ts`, `tests/audit.test.ts`, `tests/browser/pwa.spec.ts`, `tests/browser/workspace.spec.ts`
- `ROUND3.md`, `docs/DEMO.md`, updated `README.md`, `TESTING.md`, `docs/RELEASE.md`, `docs/AI.md`, and the Round 2 PDF/HTML team and link update

## Team KUROYOSHI

| Member | Round 3 focus |
| --- | --- |
| Gaurav Fakirrao Wakle (lead) | Round 3 architecture, ScopeGuard and TrustGuard domain logic, PWA integration, verification, deployment and documentation |
| Rudransh Jaiswal | Workspace UI and responsive checks for the new tabs and status chip |
| Omkar Jadhav | Analysis regression checks and ScopeGuard change extraction review |
| Vaibhav Kawde | Evaluation dataset regression, browser checks and documentation review |

Each member must record their own actual work in the required submission format.
