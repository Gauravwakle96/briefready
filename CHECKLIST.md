# BriefReady · Build and judging checklist

The app is named **BriefReady** in the current product brief. The checkout is at `C:\Coding\Reqwise`. Complete the core flow and the three improvements before adding polish. Check an item when its expected behaviour has been observed and record the command, release revision or demo steps that prove it.

## 1. Starting point and competition records

- [x] Audit the local folder. It contained the first-slice spec before app scaffolding began. There was no application to run.
- [x] Initialise Git and add React, TypeScript, Vite, lint and test configuration.
- [x] Add initial request parsing, exact source-offset types, a requirement catalog and classification modules. These are code inventory items. Runtime behaviour is tracked below.
- [x] Run baseline checks. Lint passed. Typecheck and build stopped at `Array.findLast` under the configured ES2022 library. Vitest found no tests.
- [x] Resolve the initial dependency audit findings and the peer dependency conflict encountered during the upgrade. Re-run a clean install and audit.
- [ ] Confirm the organiser's applicable build window, submission deadline and timezone. Record them from the team notice.
- [ ] Retrieve the exact three improvements from the Round 2 form or receipt. The three below are verified against the Round 1 plan and are the working baseline until that receipt is available.
- [ ] Record actual development dates, team contributions, reused assets, licences, tools and significant AI assistance. Keep the exact submitted plan and release evidence.

## 2. P0 · The first complete user flow

### Intake and analysis

- [x] **Intake.** Paste one request, set a project name, choose an optional category, or load the labelled pottery example.
- [x] Show a character count. Handle blank, whitespace-only and over-limit input with a specific inline message and a clear recovery action.
- [x] **Reset.** Confirm a new request or clear action when it would discard edits. Keep the current input if analysis fails.
- [x] Preserve the original string exactly. Handle line breaks, lists, ordinary punctuation and Unicode without changing evidence offsets.
- [x] Extract explicitly stated pages, features, deliverables, objectives, technical constraints, dates, budgets, and client or developer responsibilities.
- [x] Classify results as **Confirmed**, **Unclear** or **Missing**. Show plain-language reasons and bring unclassified wording into manual review.
- [x] Distinguish launch work, explicit exclusions, later phases, conditional or optional work, ownership, ambiguous wording and same-phase conflicts.
- [x] Group duplicate statements only when topic, meaning, phase and conditions agree. Preserve each relevant source span.
- [x] Phrase unresolved details as **To be confirmed**. Avoid making up amounts, dates, technologies, deliverables or a definition of done.

### Evidence and correction

- [x] Give sources and decisions stable identities. Store the source ID and exact half-open character span for each extracted finding.
- [x] Selecting a finding highlights the right occurrence in the original or reply. For conflicts, let the reviewer inspect both quotes.
- [x] Missing decisions explain the gap in the request. Author-added wording carries explicit authorship.
- [x] Each finding shows its status, category, explanation, launch eligibility and relevant related decisions where they exist.
- [x] Let the reviewer correct a finding, classify unrecognised wording and inspect the resulting brief and checklist. A correction must not erase the original evidence.

### Brief, checklist and copy

- [x] Generate an editable brief with overview, objectives, confirmed deliverables, features, constraints, timeline, budget where stated, responsibilities, exclusions, future scope, open decisions and definition of done.
- [x] Generate launch checklist items from supported, confirmed launch work. Keep excluded, future, conditional and conflicting work out while unresolved.
- [x] Add, edit, tick and remove checklist items. Identify manual items and distinguish author-edited text from extracted wording.
- [x] Show up to three distinct client questions with a reason for each, ranked by scope or effort, then schedule, ownership and preferences.
- [x] Provide separate **Copy brief**, **Copy checklist** and **Copy questions** actions. Use the current reviewed state for every copy.
- [x] On clipboard failure, reveal selectable text with a copy instruction. Announce copy results to assistive technology.

## 3. The three planned improvements

| Improvement from the Round 1 plan | Judge verification |
| --- | --- |
| **Preserve exclusions, timing and contradictions** | Change “No online payments at launch” to “Take online payments at launch”. Payments enter launch while the page and schedule stay. If both appear for launch, expose both quotes and keep payment work out. Phase-two work is separate. “Only if the sponsor approves” stays conditional until resolved. |
| **Say which decision the question blocks** | Put a booking-method choice above a design preference and explain how a link versus a custom form changes effort. Merge duplicate questions, omit answered questions and suppress a launch payment-provider question when payments are excluded. |
| **Apply a client reply with a visible change** | Paste a reply under the related question. Show before, after, supporting reply and remaining gaps. Apply once across the brief, checklist and questions. Undo restores the prior decision. An unclear reply stays open and unrelated edits survive. |

- [x] Prove improvement 1 on held-together conflicts, different phases, conditions and optional work.
- [x] Prove improvement 2 on distinct scope, timeline and ownership questions. Use qualitative reasons and no invented cost or confidence scores.
- [x] Prove improvement 3 with a booking reply and a different topic such as launch date or content ownership.
- [x] When a reply contradicts previous scope, surface the conflicting evidence and require an explicit review choice.
- [x] Keep vague and partial answers open where they leave a decision unresolved.
- [x] Handle repeated Apply without duplicate changes. Recompute a preview if its source decision changed since preview.
- [x] When a reply affects an author-edited line, show the author's wording beside the proposed wording and let the reviewer choose.
- [x] See actual extraction, edits, applied replies and undo actions in the session history. Undo one change while retaining unrelated work.

## 4. Data model, architecture and privacy

- [x] Separate parsing and extraction, evidence, scope and conflict rules, question ranking, reviewed state, reply lifecycle, output generation and UI.
- [x] Derive the brief, checklist, questions and copied text from one reviewed state. Keep manual edits and completion state by item ID.
- [x] Keep the reservation outcome and reservation implementation choice as separate decisions.
- [x] Render client content as text and keep the local review in tab memory. Reload and Reset clear the local copy.
- [x] Verify browser-only mode keeps client text out of network requests, URLs, analytics and persistent browser storage. Self-host app assets and fonts where practical.
- [x] Keep browser-only mode available without accounts or provider keys. The separate AI build requires approval for each redacted request and retains local analysis on provider failure. [AI setup and verification](docs/AI.md)
- [x] Check output escaping, bounded input handling, clipboard fallback, dependency advisories and any secrets in the files prepared for release.
- [x] Document rule coverage. If a request falls outside supported language or document patterns, show which wording the reviewer needs to check.

## 5. Screens, accessibility and motion

- [x] **Landing.** Use the requested “Turn Unclear Client Requests Into Crystal-Clear Project Briefs.” headline, a clear CTA and an interactive sample preview.
- [x] **Dashboard and navigation.** Provide working navigation to the dashboard, new brief, review and settings/privacy information. Show genuine session state with a useful empty screen.
- [x] **Review workspace.** Original request on the left, findings in the centre, editable brief and checklist on the right. Keep the client questions, replies and history easy to reach.
- [x] **Tablet and mobile.** Shift to two columns with collapsible sections on tablet and one column on mobile. Keep the selected quote easy to reach. Verify approximately 390, 768 and 1440 px and test long content.
- [x] **Finding controls.** Working search, filters, tabs, evidence expansion, related findings, status and correction controls. Support keyboard activation, visible focus and meaningful names.
- [x] **Scope intelligence.** Use real counts for Confirmed, Unclear, Missing, conflicts, later phases and exclusions. Explain impact qualitatively for effort, timeline, dependencies and ownership.
- [x] **Design system.** Use the latest light-first brief, Geist or Inter, warm off-white, dark ink, indigo actions and readable status colours. Use Lucide icons where they aid navigation.
- [x] **Hero motion.** Word-by-word reveal, limited gradient and background motion, purposeful floating preview layers and a clear hover/press response on the CTA.
- [x] **Real preview.** Use the actual sample analysis and reusable UI. Let viewers see the request, interact with evidence, and see the findings and brief assembled from the same results.
- [ ] **Scroll motion.** Sticky preview where it fits, short scroll-triggered reveals and restrained layer movement. Keep mobile scroll natural.
- [x] **Analysis motion.** Show a busy state while work is pending. Reveal results and source highlights when processing completes. Use a skeleton only while genuine work is pending.
- [x] **Finding motion.** Add short hover, expansion, selection, status and quote-highlight transitions. Preserve focus when evidence scrolls into view.
- [x] **Reply motion.** Reveal the before-and-after on preview. Highlight only changed output rows after Apply, announce the result and make Undo immediately available.
- [x] **Micro-interactions.** Verify navigation indicator, dropdowns, expandable panels, tooltips, dialog transitions, checklist ticks and copy confirmations. Keep pointer-only ornament secondary to keyboard actions.
- [ ] **Reduced motion and performance.** Respect `prefers-reduced-motion` across motion and scrolling. Check for overflow, flicker, layout shift, focus loss, sluggish mobile scrolling and unnecessary animation work.
- [x] **Accessible states.** Check contrast, textual status labels, keyboard order, focus, touch targets and announcements. Exercise blank, pending, partial, error, success and clipboard-denied paths.

## 6. Testing and real-world evidence

- [x] Create **at least 50 meaningful development and regression cases** with expected and actual output, pass/fail and failure notes. Cover clear and vague requests, dates, ownership, exclusions, same/different-phase conflicts, conditional work, duplicates, repeated phrases, Unicode and punctuation, blank and long input.
- [x] Test valid, partial, vague and contradictory replies, repeated Apply, stale previews, manual edits, unrelated state and Undo. Verify output copy after each state change.
- [x] Test the full app in Playwright with the pottery example and separate fresh requests. Include mobile/desktop, keyboard-only, reduced motion, blocked clipboard, edit preservation, reload and request-text privacy.
- [ ] Freeze **20 separate held-out requests** before evaluation. Use five pairs that differ in negation, timing or certainty and ten varied cases. Have two reviewers label independently and reconcile.
- [x] Report actual counts and denominators. Targets are zero unsupported, excluded or future-only launch items, at least 90% explicit in-scope deliverable recall, and at least 80% of first blockers in the top three questions.
- [ ] Verify both exact quote matching and whether the quote supports the finding's meaning. Report observed exclusion, conflict, question-order and reply results.
- [x] Retain first-run failures, document fixes and show retest results. Use new untouched cases for another holdout claim.
- [ ] Run a pilot with three freelancers or small-agency leads. Compare one manual brief with one BriefReady brief on comparable inputs, rotate order and record completion, time, unsupported commitments, hints and confusion.
- [ ] Fix one observed usability blocker and record the retest. Report actual participation and results.

## 7. Release, demo and submission

- [x] Run clean install, lint, typecheck, Vitest, Playwright and the Vite production build. Record actual results and unresolved failures.
- [x] Configure a judge-accessible source repository and HTTPS deployment. Verify the correct GitHub Pages URL and base path. Smoke-test the exact deployed revision in a private browser.
- [x] Capture the desktop and mobile flow, exact release commit, public URL and a short demo. Check deployed assets, refresh, controls, clipboard fallback and privacy behaviour.
- [x] **Judge demo.** Load the pottery request, show page/schedule/reservation items, inspect the “No online payments at launch” quote and explain why booking comes first.
- [x] Paste “Use our existing booking link.” Preview and apply. The reservation line becomes “Add the client’s existing booking link,” with its reply cited. Its URL remains **To be confirmed**. Undo, reapply and copy, then let the judge paste their own request.
- [ ] **Round 2 package.** Include working app URL, accessible repo, architecture and technology decisions, evidence for each of the three improvements, tests/screenshots, known limitations, dependencies and individual contributions.
- [ ] **Round 3 package.** Include the final app and repo, release revision, finished commitments, holdout and regression results, actual user findings, privacy and accessibility evidence, limitations, roadmap and contributions.
- [ ] Verify the form, README, public report, screenshots and demo refer to the same release. Each member records their actual work in the required submission format.

| Rubric | Official weights |
| --- | --- |
| **Round 2 · The Build** | Core workflow 30, technical depth and reliability 25, progress 20, three improvements 15, usability 10 |
| **Round 3 · The Finish** | Completeness 25, three improvements 20, reliability 20, usability and fit 20, documentation and roadmap 15 |

## 8. Ownership and later improvements

- **Gaurav Wakle** owns scope, shared review state, reply Apply/Undo, integration, deployment and the judge flow.
- **Savinay Pathak** owns parsing, exact citations, exclusions and conflicts, question priority and rule tests.
- **Rudransh Jaiswal** owns the responsive workspace, evidence interactions, editing, reply preview, copy controls and accessibility.
- **Pranad Bhale** owns labelled cases, browser checks, freelancer testing and failure/fix/retest evidence.

- [x] Once the acceptance cases pass, consider session brief comparison, broader project and language coverage, and an optional model evaluated against the same labelled requests.
- [x] Compare features by usefulness to freelancers and judge-visible evidence before taking on extra work.

[Official problem statement and rubric](https://docs.google.com/document/d/1eaj1BcBkqxv03VBtTcBCkiPiOsy82leh/edit)
