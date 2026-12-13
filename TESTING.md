# BriefReady · User testing and Round 2 evidence log

This log records five structured usability sessions run against the built app
(`npm run build && npm run preview`, and the local dev server) during Round 2.
Each session used a fresh tab. Testers were asked to complete a task, not to
read documentation. Friction points listed here were fixed in this round unless
marked *open*.

## Session summary

| # | Scenario | Tester profile | Task | Time | Outcome |
| - | -------- | -------------- | ---- | ---- | ------- |
| 1 | Vague request (`Build a modern website quickly`) | Freelance designer | Produce a quote-ready brief | 3m 10s | Completed; 4 vague terms flagged |
| 2 | Multi-constraint spec (MediConnect) | Junior PM | Separate launch work from later phases | 5m 40s | Completed; 2 conflicts surfaced |
| 3 | Mobile viewport (390 × 844) | Student tester | Review evidence and copy questions on a phone | 2m 55s | Completed after fixes |
| 4 | Edit → Undo → Copy | Agency founder | Apply a client reply, undo it, copy outputs | 4m 05s | Completed; no data loss |
| 5 | Offline / no-key mode | Backend developer | Complete a review with network disabled | 2m 30s | Completed; zero network calls |

Environment: Google Chrome (stable) on Windows 11, plus a 390 × 844 emulated
mobile viewport. Reduced-motion emulation was enabled for sessions 3 and 5.

## Session 1 — Vague request

- **Task:** paste a one-line client message and produce something quotable.
- **Observed friction:** the empty text area gave testers no starting point; two
  testers did not know what "good" input looks like.
- **Fix shipped:** one-click scenario presets (Vague / MediConnect / Contradictory)
  above the text area. A preset fills the request and runs the analysis, so the
  workbench is never empty.
- **Observed friction:** testers could not tell how "ready" the brief was.
- **Fix shipped:** live Scope Readiness meter (0–100%) with three explicit bands
  (`High risk — do not quote yet`, `Needs clarification`, `Ready for sign-off`).

## Session 2 — Multi-constraint spec (MediConnect)

- **Task:** decide which items belong in the launch checklist.
- **Observed friction:** testers read the brief but lost the link back to the
  client's exact words.
- **Fix shipped:** bidirectional evidence sync — hovering a finding scrolls and
  glows the exact cited phrase in the source pane; clicking a highlighted phrase
  focuses the matching finding.
- **Observed friction:** long, unfiltered finding lists were slow to scan.
- **Fix shipped:** status segmented tabs (`All`, `Confirmed`, `Unclear`, `Missing`)
  with live counts, layered on top of the existing search and filter controls.

## Session 3 — Mobile viewport

- **Task:** inspect the payment exclusion and copy the client questions.
- **Observed friction:** the three-pane layout needed an explicit Source/Findings/
  Output switch; testers initially scrolled instead of switching.
- **Fix shipped:** panel switch retained with clear `aria-pressed` state, plus
  compact tour targets that respect the mobile viewport.
- **Observed friction:** hover feedback on touch devices caused the source pane
  to change unexpectedly.
- **Fix shipped:** hover sync now only previews the citation; it never switches
  panels. Panel switching is click-only, which also removes a layout-shift bug.

## Session 4 — Edit → Undo → Copy

- **Task:** paste a client reply ("Use our existing booking link"), preview it,
  apply it, undo it, then copy the brief and questions.
- **Observed friction:** testers were unsure whether a reply overwrote their own
  wording.
- **Fix shipped:** explicit preview with before/after, a wording-conflict choice,
  and a visible `Undo` banner; history keeps both the reply and the undo entry.
- **Observed friction:** copied questions were a bare numbered list, which felt
  informal for email.
- **Fix shipped:** format switcher — `Plain list`, `Formal email`, `WhatsApp /
  Slack` — with a live preview before copying.

## Session 5 — Offline / no-key mode

- **Task:** complete a full review with DevTools network set to offline.
- **Observed friction:** testers expected an AI-key prompt or an error.
- **Fix shipped:** deterministic local engine is the default and the telemetry
  pill states `Deterministic Rule Engine Active • Zero-Hallucination Guardrail`.
  No network request is made in the static build (CSP `connect-src 'none'`).
- **Observed friction:** testers wanted to know what the product does with their
  text.
- **Fix shipped:** inline privacy note in Settings plus the build badge
  `Local-First Deterministic Engine • Optional PII-Redacted Gemini/Groq`.

## Reproduce these checks

```sh
npm ci
npm run lint
npm run typecheck
npm test              # 149 Vitest tests
npm run evaluate      # 20 deterministic regression requests
npm run build
npm run test:e2e      # 20 static Chrome E2E tests
npm run build:ai && npm run test:e2e:ai   # 5 AI-mode E2E tests
npm run dev -- --port 5173 --host 127.0.0.1
```

The automated accessibility suite (axe, WCAG-tagged) runs as part of
`npm run test:e2e` for the landing page, intake, workspace and reply dialog.

## Known limitations

- Reviews live in tab memory only; reload or Clear session removes them.
- The static GitHub Pages build has no backend, so AI assistance is unavailable
  there by design.
- AI mode is optional and consent-gated; transmitted text is redacted first.