# BriefReady · Round 3 judge demo scenario

Total time: about 5 minutes. Use Google Chrome. Start online so the app can verify its offline cache.

## Setup

- Live app: <https://briefready-gamma-five.vercel.app/>
- Local production build (if the live app is not reachable):

```sh
npm ci
npm run build
npm run preview
```

Open the printed local URL. Keep one tab open.

## Step 1 — App shell and status (20 s)

1. Open the app.
2. Look at the topbar chip. After the cache is verified it shows **Online · Offline ready**.

**What it proves:** the PWA manifest loads, the service worker is registered and controlled, and essential app files are in Cache Storage. "Offline ready" is not shown just because a worker exists.

## Step 2 — Pottery example and exact evidence (40 s)

1. Click **New brief** → **Open pottery example** (or the landing button **Try the example**).
2. On **Review**, hover a finding in the middle pane. The same phrase glows in **Source**.
3. Open **Scope intelligence** to show confirmed, unclear and missing counts with real quotes.

**What it proves:** the deterministic engine links every claim to exact client words instead of inventing scope.

## Step 3 — ScopeGuard: client change management (90 s)

1. Open the **Client changes** tab. The panel is headed **Client change management**.
2. In **New client message**, paste exactly:

   `Please add a photo gallery. Launch by 19 April 2027.`

3. Click **Compare changes**. The result says **2 changes found**.
   - **Gallery** shows the quote `Please add a photo gallery.` from the new message.
   - **Launch date** shows the proposed date and the approved evidence.
4. Click **Reject Launch date**.
5. Click **Accept Gallery**.
6. Click **Review and apply 1 accepted change** → **Confirm and update brief**.
7. Go to **Review**. The brief now contains `Show a gallery of images` and does not contain `19 April 2027`.
8. Go back to **Client changes**. **Version history** now lists **Approved version 1**.
9. Click **Restore Approved version 1**. Go to **Review**. The gallery line is gone.
10. Open **History**. Both the applied update and the restore entry are recorded.

**What it proves:** a follow-up client message is compared safely, changes need explicit approval, rejected changes stay out, and the approved brief can be restored.

## Step 4 — TrustGuard: evidence, evaluation and export (60 s)

1. Open **Trust & evidence**. The panel is headed **Evidence and verification**.
2. Show the summary cards: findings, supported, partially supported, unsupported, conflicting, missing evidence, open blockers. All values come from this review.
3. Click **Inspect evidence for Schedule**. The row shows **Supported**, the value, reasons, checks and a valid quote with its offset.
4. Click **Run 20-case evaluation**. The result shows **20 of 20 cases passed** and 20 rows.
5. Click **Download audit JSON**. A file named `briefready-audit-*.json` downloads.

**What it proves:** every finding can be audited, the regression dataset can be rerun in the browser, and the audit is exportable without any server or upload. Remind judges: these 20 cases use project engineering labels, not independent human labels.

## Step 5 — Offline use (45 s)

1. Set the browser network to **Offline** (Chrome DevTools → Network → Offline).
2. The topbar chip changes to **Offline**. Reload the page.
3. The app still opens from the cache. The chip shows **Offline** and **Offline ready**.
4. Reopen the pottery example. Run local analysis and, in **Trust & evidence**, run the 20-case evaluation again while offline.
5. Open **New brief**. Point out the note that AI assistance needs an internet connection, while local analysis works offline.
6. Go back online. The chip returns to **Online**.

**What it proves:** the app shell and local analysis work without internet, while AI stays internet-only by design.

## Step 6 — Optional Round 2 reply flow (45 s)

If time allows:

1. Open **Client questions** → **Record client reply** on the booking-method question.
2. Enter `Use our existing booking link.` → **Preview change** → **Apply**.
3. Show that the reservation line changes and the URL stays **To be confirmed**.
4. Click **Undo**.

## Fallback if offline reload fails in the demo room

- Use the local `npm run preview` build. The service worker is generated for any production build, including localhost.
- If the browser was already offline before the first visit, go online, open the app once, wait for **Offline ready**, then test offline again.
- Do not use `npm run dev` for the offline demo. The dev server does not register the production service worker.

## Files and checks behind this scenario

- ScopeGuard browser test: `tests/browser/workspace.spec.ts` · "ScopeGuard compares a new client message…"
- TrustGuard browser test: `tests/browser/workspace.spec.ts` · "TrustGuard shows finding evidence…"
- PWA browser tests: `tests/browser/pwa.spec.ts`
- Privacy browser test: `tests/browser/workspace.spec.ts` · "privacy covers input, edits, reply, storage, network and reload"
- Full verification results: [ROUND3.md](../ROUND3.md)
