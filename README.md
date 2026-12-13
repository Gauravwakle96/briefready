# BriefReady

**Anti-hallucination project brief and scope audit workbench.**
Paste a client message. BriefReady extracts what is actually agreed, flags what is
vague or missing, and produces an editable brief, launch checklist and ranked
client questions — every claim linked to the client's exact words.

[Live demo](https://gauravwakle96.github.io/BriefReady/) · [Vercel mirror](https://briefready-gamma-five.vercel.app/) · [Captioned walkthrough](https://gauravwakle96.github.io/BriefReady/demo/) · [Source repository](https://github.com/Gauravwakle96/BriefReady) · [User testing log](TESTING.md) · [Technical and judging evidence](docs/RELEASE.md) · [Round 2 submission PDF](BriefReady_Round2_Submission.pdf)

> Built by **Gaurav Fakirrao Wakle** (solo developer) for CodeFrontier Round 2 · Team KIRA.
> Build mode: `Local-First Deterministic Engine • Optional PII-Redacted Gemini/Groq`.
> Last verified commit: `8c61571` (plus the Round 2 UI/documentation work in this tree).

## Quick start (zero config, zero keys)

Requires Node.js 24 and npm. No environment file, database or API key.

```sh
npm ci
npm run dev
```

Or run the exact production bundle:

```sh
npm run build
npm run preview
```

Open the printed local URL. On **New brief** use one of the three one-click
presets — *Vague request*, *Complex spec (MediConnect)*, *Contradictory / rush* —
or paste your own message. Click **Analyse request**.

Everything runs in the browser in a Web Worker. The static build makes no
network calls (`connect-src 'none'` in its CSP).

## What judges should try (90 seconds)

| Time | Action | What to look for |
| ---- | ------ | ---------------- |
| 0–15 s | Open **New brief** → *Vague request* preset | Vague words (`modern`, `quickly`, `ASAP`, `simple`) are flagged, not invented into deliverables. |
| 15–35 s | Hover a finding in the middle pane | The exact phrase glows in **Source**; click the highlighted phrase to focus the finding back. |
| 35–50 s | Watch the **Scope Readiness** ring in the header | 0–100 score with `High risk — do not quote yet` / `Needs clarification` / `Ready for sign-off`. |
| 50–70 s | **Client questions** → switch `Plain list` / `Formal email` / `WhatsApp` | Questions are ranked by impact and say which decision each one unblocks; copy uses the chosen format. |
| 70–90 s | **Record client reply** → **Preview change** → **Apply** → **Undo** | Brief, checklist and questions change together; Undo restores the previous decision. |
| Any time | **Tour** button in the workspace header | Spotlight walkthrough of the three improvements; `Esc` skips, arrow keys move. |

## Round 1 plan vs Round 2 delivery

| Round 1 planned module | Round 2 status | Implementation | Verification |
| ---------------------- | -------------- | -------------- | ------------ |
| Deterministic extraction with exact citations | **Delivered** | `src/domain/analyse.ts`, `commitments.ts`, `project-rules.ts`, `dependencies.ts` | `tests/analysis.test.ts`, `boundaries.test.ts`, `mediconnect.test.ts` |
| Side-by-side original wording + editable brief/checklist | **Delivered** | `src/ui/Findings.tsx`, `Outputs.tsx`, `review.ts` | Browser workspace specs (390/768/1440 px) |
| Prioritised client questions linked to decisions | **Delivered** | `src/domain/questions.ts`, `src/ui/Decisions.tsx` | `tests/review.test.ts`, clipboard E2E specs |
| Privacy-first PII redaction + optional Gemini/Groq | **Delivered** | `src/domain/ai-privacy.ts`, `ai-client.ts`, `ai-review.ts`, `server/` | `tests/ai-review.test.ts`, `ai-service.test.ts`, `tests/browser/ai.spec.ts` |
| Interactive walkthrough, Undo history, automated tests | **Delivered** | `src/ui/Tour.tsx`, `Workspace.tsx`, `HistoryList` | 149 Vitest + 20 static E2E + 5 AI E2E |
| Judge-ready documentation and live deployment | **Delivered** | `README.md`, `TESTING.md`, `docs/RELEASE.md`, Pages workflow | `.github/workflows/pages.yml` |

## The three improvements, delivered

### 1. Preserve exclusions, timing and contradictions

- **Before:** a brief that flattened caveats into one list; "no payments at launch"
  could leak into the launch checklist.
- **After:** exclusions, future phases, conditions and conflicting instructions
  are separate decisions with separate quotes. Conflicting items are withheld
  from the checklist until a reviewer resolves them.
- **Try it:** *Complex spec* preset → **Findings** filter `Conflicting` or the
  **Scope intelligence** tab → open *Budget*, *Launch date*, *Payment timing*.
  Each shows both competing quotes.

### 2. Explain which decision each question blocks

- **Before:** questions were generic ("What do you want?").
- **After:** each question is ranked by impact and states the implementation
  trade-off it unblocks, e.g. *an existing booking link* vs *a custom booking
  form* require different effort.
- **Try it:** *Client questions* tab → read the impact line and reason under each
  ranked question; edit the wording and copy it.

### 3. Apply a client reply with a visible change (and Undo)

- **Before:** a reply could only be read; the brief never moved.
- **After:** **Record client reply** → **Preview change** shows before/after,
  remaining gaps and wording conflicts. **Apply** updates the brief, checklist
  and questions in one transaction; **Undo** restores it exactly.
- **Try it:** reply *Use our existing booking link.* → Apply → check the brief →
  Undo from the banner or **History**.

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
   └─ Reactive review store          decisions · checklist · questions · undo stack
        │
        └─ Brief / checklist / questions / history projections
```

Key technical decisions:

- **Local-first deterministic core.** The static build needs no key, no server
  and no network, so a demo cannot fail on stage or in an offline room.
- **PII redaction before any external call.** Emails, phone numbers, URLs and
  identifiers are masked before text can leave the browser; AI mode is opt-in
  per request.
- **Human override is preserved.** Reviewer wording, `To be confirmed` locks and
  checklist flags survive re-analysis; replies are transactional and undoable.
- **Citations are offsets, not strings.** Repeated text stays distinguishable;
  invalid or out-of-bounds spans are rejected instead of displayed.

## Verification

```sh
npm run lint
npm run typecheck
npm test            # 149 Vitest unit/integration tests
npm run evaluate    # 20 deterministic anti-hallucination regression requests
npm run build
npm run test:e2e    # 20 Chrome end-to-end tests, including axe WCAG checks
npm run build:ai && npm run test:e2e:ai   # 5 AI-mode browser tests (no real keys)
```

Latest local run: **149/149 Vitest**, **20/20 evaluation cases** (37/37 launch
items, 69/69 exact citations, 20/20 blockers in the top three), **20/20 static
Chrome E2E**, **1/1 accessibility suite**, lint and production build clean.
The evaluation dataset hash is
`6cbdb5313990c9c97e246193f882465db2681d63f4462673e057ca9952013694`.

## Deployment

### Vercel (alternative mirror)

`vercel.json` is committed, so the project deploys with no extra configuration.

Live mirror: <https://briefready-gamma-five.vercel.app/> (production, same build).

```sh
npm i -g vercel
vercel login          # once, browser device flow
vercel --prod         # or: vercel link && vercel --prod
```

Or import the repository at <https://vercel.com/new> and press **Deploy** — Vite
is auto-detected, `npm run build` runs, `dist` is published. CI-less deployment,
no environment variables required.

### GitHub Pages (primary)


GitHub Pages publishes `dist` from `main` via
`.github/workflows/pages.yml`, which runs lint, typecheck, tests, evaluation,
the static build, static E2E, the AI build and AI E2E before uploading. The Vite
base is relative (`./`), so the bundle works at any Pages sub-path.

## Disclosures and integrity

**External services and models.** Google Gemini API and Groq API are optional,
used only in the self-hosted AI mode after per-request consent and PII
redaction. The public static demo does not call either provider.

**Open-source libraries.** React 19, React DOM, Vite 7, TypeScript 5.9,
lucide-react (icons), zod (response validation), `@fontsource-variable/geist`
(font), Vitest, Playwright, `@axe-core/playwright` and ESLint. See `package.json`
for exact versions; each is used under its published open-source licence (MIT /
Apache-2.0 / ISC as applicable).

**AI coding assistance (General Rule #7).** AI coding assistants were used for
test scaffolding, UI polish, copy editing and documentation review. The
architecture, deterministic extraction rules, privacy layer, review/reply
transaction model, verification strategy and final integrations were designed,
implemented and validated by the author. All generated code was reviewed and is
covered by the automated suites above.

**Contributor statement (General Rule #14) — Gaurav Fakirrao Wakle.** Sole
developer and team lead: problem research, deterministic extraction engine,
citation model, scope and dependency rules, PII redaction, optional AI
integration and validation, React UI/UX (Neon-Slate workbench, readiness meter,
bidirectional evidence sync, presets, tour), automated test suite, deployment and
documentation.

## Repository map

- `src/domain/` — extraction, rules, review state, replies, questions, outputs,
  readiness, optional AI contracts and validation.
- `src/ui/` — intake, workspace, evidence, review panels, tour and shared UI.
- `server/` — optional same-origin AI API with provider adapters and retry policy.
- `tests/` — Vitest suites, browser specs, AI-mode specs and evaluation fixtures.
- `docs/` — release notes, AI/privacy notes, pilot protocol and evidence.
- `BriefReady_Round2_Submission.pdf` — 8-page Round 2 submission document.

[User testing log](TESTING.md) · [Architecture, limitations and disclosures](docs/RELEASE.md) · [AI privacy and deployment](docs/AI.md) · [Evaluation evidence](docs/evidence/) · [Build checklist](CHECKLIST.md)