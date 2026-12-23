# BriefReady

**Anti-hallucination project brief and scope audit workbench.**

Paste a client message. BriefReady extracts what is actually agreed, flags what is vague or missing, and produces an editable brief, launch checklist and ranked client questions — every claim linked to the client's exact words.

[Live app](https://briefready-gamma-five.vercel.app/) · [Captioned walkthrough](https://briefready-gamma-five.vercel.app/demo) · [Source repository](https://github.com/Gauravwakle96/briefready) · [Round 3 release notes](ROUND3.md) · [Judge demo scenario](docs/DEMO.md) · [User testing log](TESTING.md) · [Technical and judging evidence](docs/RELEASE.md) · [Round 2 submission PDF](public/BriefReady_Round2_Submission.pdf)

> Built by **Gaurav Fakirrao Wakle** (team lead) with **Team KUROYOSHI** (4 members) for CodeFrontier.
> Build mode: `Local-First Deterministic Engine • Optional PII-Redacted Gemini/Groq • Offline-First PWA`.
> Current release: Round 3 in this tree, based on commit `018ddac`. The live Vercel URL serves the last pushed commit until the Round 3 commit is deployed.

## Quick start (zero config, zero keys)

Requires Node.js 24 and npm. No environment file, database or API key.

```sh
npm ci
npm run dev
```

Or run the exact production bundle (needed to test the offline PWA locally):

```sh
npm run build
npm run preview
```

Open the printed local URL. On **New brief**, use one of the three one-click
presets — *Vague request*, *Complex spec (MediConnect)*, *Contradictory / rush* —
or paste your own message. Click **Analyse request**.

Everything runs in the browser in a Web Worker. The static build makes no
network calls (`connect-src 'none'` in its CSP).

## What judges should try (Round 3)

| Time | Action | What to look for |
| ---- | ------ | ---------------- |
| 0–20 s | Open the live app | Topbar chip shows **Online**; after cache verification it shows **Online · Offline ready**. |
| 20–60 s | **New brief** → **Open pottery example** → hover findings | Exact phrase glows in **Source**; status tabs and **Scope intelligence** use real counts. |
| 60–150 s | **Client changes** → paste `Please add a photo gallery. Launch by 19 April 2027.` → **Compare changes** | Two proposed changes with quotes. Reject the date, accept the gallery, **Review and apply**, confirm. Brief updates. Restore **Approved version 1** from **Version history**. |
| 150–210 s | **Trust & evidence** → **Inspect evidence for Schedule** | Summary counts, reasons, checks and a valid quote with offset. |
| 210–240 s | **Run 20-case evaluation** and **Download audit JSON** | **20 of 20 cases passed**; audit file downloads locally. |
| 240–285 s | Go offline in browser DevTools and reload | App still opens; chip shows **Offline · Offline ready**; local analysis and evaluation still work. Reconnect returns to **Online**. AI needs internet and says so. |
| Optional | **Client questions** → **Record client reply** → `Use our existing booking link.` → **Preview change** → **Apply** → **Undo** | Round 2 reply flow still works: brief, checklist and questions change together and Undo restores them. |

Full script with expected results: [docs/DEMO.md](docs/DEMO.md).

## Round 3 delivery

| Round 3 upgrade | What it does | Implementation | Verification |
| --------------- | ------------ | ------------ | ------------ |
| **ScopeGuard** — client change management | Compares a new client message with the approved brief. Each change needs Accept, Reject or Needs clarification. Apply saves the old brief as a version first; restore brings it back. | `src/domain/changes.ts`, `src/ui/Changes.tsx`, version state in `src/domain/review.ts` | `tests/changes.test.ts` (17), browser ScopeGuard test |
| **TrustGuard** — evidence and verification | Summarises evidence for the current review, shows each finding's checks and citation offsets, runs the 20-case evaluation in the browser and exports audit JSON. | `src/domain/audit.ts`, `src/domain/evaluation-cases.json`, `src/ui/Trust.tsx` | `tests/audit.test.ts` (10), browser TrustGuard test |
| **Offline-First PWA** | Build-generated service worker, manifest and icons. Caches only the app shell. Shows **Offline** and verified **Offline ready** status, optional install, and an error boundary. AI stays internet-only. | `src/pwa-sw.ts`, `src/pwa.ts`, `src/ui/ErrorBoundary.tsx`, `vite.config.ts`, `public/manifest.webmanifest` | `tests/browser/pwa.spec.ts` (2), updated privacy test |

## Round 2 plan vs Round 2 delivery

| Round 1 planned module | Round 2 status | Implementation | Verification |
| ---------------------- | -------------- | -------------- | ------------ |
| Deterministic extraction with exact citations | **Delivered** | `src/domain/analyse.ts`, `commitments.ts`, `project-rules.ts`, `dependencies.ts` | `tests/analysis.test.ts`, `boundaries.test.ts`, `mediconnect.test.ts` |
| Side-by-side original wording + editable brief/checklist | **Delivered** | `src/ui/Findings.tsx`, `Outputs.tsx`, `review.ts` | Browser workspace specs (390/768/1440 px) |
| Prioritised client questions linked to decisions | **Delivered** | `src/domain/questions.ts`, `src/ui/Decisions.tsx` | `tests/review.test.ts`, clipboard E2E specs |
| Privacy-first PII redaction + optional Gemini/Groq | **Delivered** | `src/domain/ai-privacy.ts`, `ai-client.ts`, `ai-review.ts`, `server/` | `tests/ai-review.test.ts`, `ai-service.test.ts`, `tests/browser/ai.spec.ts` |
| Interactive walkthrough, Undo history, automated tests | **Delivered** | `src/ui/Tour.tsx`, `Workspace.tsx`, `HistoryList` | Unit, static E2E and AI E2E suites |
| Judge-ready documentation and live deployment | **Delivered** | `README.md`, `TESTING.md`, `docs/RELEASE.md`, Vercel config | Live Vercel deployment |

## The three Round 2 improvements, delivered

### 1. Preserve exclusions, timing and contradictions

- **Before:** a brief that flattened caveats into one list; "no payments at launch" could leak into the launch checklist.
- **After:** exclusions, future phases, conditions and conflicting instructions are separate decisions with separate quotes. Conflicting items are withheld from the checklist until a reviewer resolves them.
- **Try it:** *Complex spec* preset → **Scope intelligence** → open *Budget*, *Launch date*, *Payment timing*. Each shows both competing quotes.

### 2. Explain which decision each question blocks

- **Before:** questions were generic ("What do you want?").
- **After:** each question is ranked by impact and states the implementation trade-off it unblocks, e.g. *an existing booking link* vs *a custom booking form* require different effort.
- **Try it:** *Client questions* tab → read the impact line and reason under each ranked question; edit the wording and copy it.

### 3. Apply a client reply with a visible change (and Undo)

- **Before:** a reply could only be read; the brief never moved.
- **After:** **Record client reply** → **Preview change** shows before/after, remaining gaps and wording conflicts. **Apply** updates the brief, checklist and questions in one transaction; **Undo** restores it exactly.
- **Try it:** reply *Use our existing booking link.* → Apply → check the brief → Undo from the banner or **History**.

## Product architecture

```text
Raw client text
   │
   ├─ Deterministic extractor (browser Web Worker)
   │    clauses → decisions → scope rules → exact UTF-16 source spans
   │
   ├─ PII redaction layer            (only for optional AI mode)
   │
   ├─ Optional LLM enrichment        Gemini → Groq failover, same-origin server
   │    bounded JSON contract, citations validated against the request
   │
   ├─ Anti-hallucination validator   rejects unsupported claims and bad spans
   │
   ├─ Review store                   decisions · checklist · questions · undo stack
   │    ├─ ScopeGuard                compare client follow-up → approve → versions
   │    └─ TrustGuard                verify evidence · run evaluation · export audit
   │
   ├─ Brief / checklist / questions / client changes / trust / history views
   │
   └─ PWA shell                      build-generated service worker · verified offline cache
```

Key technical decisions:

- **Local-first deterministic core.** The static build needs no key, no server and no network, so a demo cannot fail on stage or in an offline room.
- **PII redaction before any external call.** Emails, phone numbers, URLs and identifiers are masked before text can leave the browser; AI mode is opt-in per request.
- **Human override is preserved.** Reviewer wording, `To be confirmed` locks and checklist flags survive re-analysis; replies and accepted changes are transactional and undoable.
- **Citations are offsets, not strings.** Repeated text stays distinguishable; invalid or out-of-bounds spans are rejected instead of displayed.
- **Verified offline state.** "Offline ready" shows only when the page is controlled by the service worker and essential files are verified in Cache Storage. Client text is never cached.

## Verification

```sh
npm run lint
npm run typecheck
npm test                  # 176 Vitest unit/integration tests
npm run evaluate          # 20 deterministic regression cases
npm run build             # static build + dist/sw.js
npm run test:e2e          # 24 Chrome E2E tests, including PWA and axe WCAG checks
npm run build:ai && npm run test:e2e:ai   # 5 AI-mode browser tests (no real keys)
```

Latest local run (23 December 2026, Node 24.14.1, Windows 11, Chrome stable): **176/176 Vitest**, **20/20 evaluation cases** (69/69 exact citations, 37/37 expected launch items, 0 unsupported launch claims, 20/20 blockers in the top three), **24/24 static Chrome E2E**, **5/5 AI E2E**, lint, typecheck and both builds clean. See [ROUND3.md](ROUND3.md) for details.

The evaluation dataset hash is
`6cbdb5313990c9c97e246193f882465db2681d63f4462673e057ca9952013694`.

## Deployment

### Vercel (primary live app)

`vercel.json` is committed, so the project deploys with no extra configuration.

Live app: <https://briefready-gamma-five.vercel.app/>

```sh
npm i -g vercel
vercel login          # once, browser device flow
vercel --prod         # or: vercel link && vercel --prod
```

Or import the repository at <https://vercel.com/new> and press **Deploy** — Vite is auto-detected, `npm run build` runs, `dist` is published. No environment variables are required for the static build.

The live URL serves the last pushed commit. Push the Round 3 commit and redeploy to publish the Round 3 build.

### GitHub Pages (legacy)

An old Pages workflow remains in `.github/workflows/pages.yml`. The previous Pages URL is not the live site and returns 404. Use Vercel for judging.

## Disclosures and integrity

**External services and models.** Google Gemini API and Groq API are optional, used only in the self-hosted AI mode after per-request consent and PII redaction. The public static demo does not call either provider.

**Open-source libraries.** React 19, React DOM, Vite 7, TypeScript 5.9, lucide-react (icons), zod (response validation), `@fontsource-variable/geist` (font), Vitest, Playwright, `@axe-core/playwright` and ESLint. See `package.json` for exact versions; each is used under its published open-source licence (MIT / Apache-2.0 / ISC / OFL-1.1 as applicable).

**AI coding assistance.** AI coding assistants were used for test scaffolding, UI polish, copy editing and documentation review. Architecture, deterministic extraction rules, privacy layer, review/reply transaction model, ScopeGuard, TrustGuard, PWA integration, verification strategy and final integrations were reviewed and validated by the team, and are covered by the automated suites above.

**Team KUROYOSHI.** Gaurav Fakirrao Wakle (team lead), Rudransh Jaiswal, Omkar Jadhav and Vaibhav Kawde. See [ROUND3.md](ROUND3.md) and the Round 2 submission for role notes. Each member records their own actual work in the required submission format.

## Repository map

- `src/domain/` — extraction, rules, review state, replies, questions, outputs, readiness, ScopeGuard changes, TrustGuard audit/evaluation, optional AI contracts and validation.
- `src/ui/` — intake, workspace, evidence, review panels, client changes, trust, tour, error boundary and shared UI.
- `src/pwa.ts`, `src/pwa-sw.ts` — service worker registration, offline verification and build-time worker generator.
- `public/` — manifest, icons, demo video and Round 2 PDF copy.
- `server/` — optional same-origin AI API with provider adapters and retry policy.
- `tests/` — Vitest suites, browser specs, AI-mode specs and evaluation fixtures.
- `docs/` — release notes, judge demo, AI/privacy notes, pilot protocol and evidence.
- `public/BriefReady_Round2_Submission.pdf` — 8-page Round 2 submission document.

[Round 3 release notes](ROUND3.md) · [Judge demo scenario](docs/DEMO.md) · [User testing log](TESTING.md) · [Architecture, limitations and disclosures](docs/RELEASE.md) · [AI privacy and deployment](docs/AI.md) · [Evaluation evidence](docs/evidence/) · [Build checklist](CHECKLIST.md)
