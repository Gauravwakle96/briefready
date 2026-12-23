# Optional AI assistance

BriefReady analyses every request with local rules first. On the AI-enabled build, you can also approve a redacted request for review by Gemini and, when configured, Groq. The brief, checklist, questions, replies and Undo continue to use the same in-memory review.

## Run locally

Use Node.js 24 from the repository folder. Copy [the environment template](../.env.example) to `.env.server` and fill in fresh keys from eligible free-tier projects. This file is ignored by Git. Keep the keys in the server environment. For a managed host, use its secret settings.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Enables the primary Gemini provider. |
| `GROQ_API_KEY` | Enables the Groq fallback. With just this key, Groq is the only available provider. |
| `BRIEFREADY_GEMINI_MODEL` | Defaults to `gemini-3.5-flash-lite`. An override must be a Gemini Flash model that supports structured output. Check its current availability and plan eligibility. |
| `BRIEFREADY_GROQ_MODEL` | Defaults to `openai/gpt-oss-120b`. `openai/gpt-oss-20b` is also accepted. |
| `BRIEFREADY_HOST`, `PORT` | Default to `127.0.0.1` and `4179`. |
| `BRIEFREADY_ORIGIN` | Leave empty for loopback testing. For hosting, use the app's exact HTTPS origin, without a path. Required when listening outside loopback. |

```sh
npm ci
npm run build:ai
npm run start:ai
```

Open **New brief**, paste a redacted request, choose **AI-assisted**, read the provider disclosure and approve that request. Editing the request resets consent. Each new analysis starts with fresh consent. With both keys empty, **Local only** remains available. [Local intake](http://127.0.0.1:4179/#new)

## Processing and fallback

1. The browser worker builds the deterministic review. For an approved AI run, the browser sends only the original request text and consent to the same-origin API. The optional name and category, earlier reviews, client replies and edits stay in the tab.
2. The server validates the body, origin and consent, checks for common sensitive identifiers, and calls its configured providers in Gemini → Groq order. It only calls providers included in the consent. When Gemini returns usable structured output, Groq receives no request.
3. Each provider has an 18-second timeout per attempt and at most one retry. The service retries transient network failures, timeouts, selected upstream 4xx/5xx responses and Groq's `json_validate_failed` generation error. It waits at least 350 ms and honours `Retry-After` up to a two-second retry budget. A longer delay, permanent error or unusable output moves to the next approved provider. The browser caps the AI request at 79 seconds. If neither provider succeeds, the existing local review is shown.
4. Both adapters request structured JSON and the server and browser validate it against the shared Zod contract. Input is capped at 20,000 UTF-16 code units. Generation is capped at 4,096 output tokens and the local contract accepts up to 80 findings. Truncated, refused or malformed output is discarded. Long or dense briefs may need to be reviewed in smaller parts.
5. The browser resolves quotes back to exact offsets in the original string. It rejects inexact or ambiguous occurrences, checks surrounding qualifiers, keeps phase boundaries visible and suppresses duplicates against the current extraction when they match. A possible contradiction needs distinct quoted clauses in the same phase. Exact offsets verify where the words came from. The reviewer still verifies their meaning. New AI findings stay open until reviewed, and the checklist uses confirmed launch scope.

[Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output) · [Groq structured outputs](https://console.groq.com/docs/structured-outputs)

## Price, quota and data use

Published model rates checked on 12 December 2026. Rates below are USD per million tokens for standard text generation on the paid plan. Use eligible free-tier credentials to keep provider cost at $0 within quota. The app does not inspect the provider account's billing plan. Account charges for the smoke runs were not verified.

| Provider | Default model | Published free access | Published paid input / output |
| --- | --- | --- | --- |
| Gemini | `gemini-3.5-flash-lite` | $0 within the project's eligible free quota. Active limits vary by project and model and are listed in AI Studio. | $0.30 / $2.50, including thinking in the output price. |
| Groq | `openai/gpt-oss-120b` | $0 within the free quota. The published limits were 30 requests/minute, 1,000 requests/day, 8,000 tokens/minute and 200,000 tokens/day. Organization limits may differ. | $0.33 / $0.71. Cached input is listed at $0.17. |

[Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Gemini quotas](https://ai.google.dev/gemini-api/docs/rate-limits) · [Groq model rates](https://console.groq.com/docs/model/openai/gpt-oss-120b) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

- **Local only** keeps project text, replies and edits in tab memory. The AI build may check provider availability when opening intake. This request contains no client text. The Pages build makes no AI requests.
- **AI-assisted** sends the exact approved text through the app server to the listed providers. BriefReady has no project database, analytics or request-body logging. The browser and API checks catch common identifiers. Users must remove confidential or personal information themselves and obtain permission before approving transmission.
- **Gemini** may use unpaid-tier prompts and responses to develop and improve products, including human review, under its applicable terms. Google applies different data terms in the EEA, Switzerland and the UK. Its unpaid-service terms prohibit submitting sensitive, confidential or personal information. [Gemini API terms](https://ai.google.dev/gemini-api/terms)
- **Groq** says inference inputs and outputs are not retained by default. It may temporarily log them for system reliability or abuse monitoring for up to 30 days, with exceptions required by law. Groq offers Zero Data Retention controls. [Groq data policy](https://console.groq.com/docs/your-data)

Reloading or clearing the tab removes the app's local review. Provider processing and any provider-held copies follow the applicable provider terms.

## Hosting and verification

`npm run build` outputs the static build (plus `sw.js`) to `dist/`. `npm run build:ai` outputs the assets for the Node server (plus `sw.js`) to `dist-ai/`. For public use, serve the AI assets and API from one HTTPS origin behind a managed host or TLS proxy. The Node process serves HTTP internally. The host must allow the AI request time and avoid logging request bodies. Configure access controls or quota limits at the hosting edge before exposing a shared provider key to public traffic. Origin checks cover browser requests. They do not authenticate API callers.

The API also uses in-memory limits of six analysis requests per minute per direct peer, 24 per minute per process and two simultaneous requests. A reverse proxy may put visitors behind the same peer address. These limits reset when the process restarts and do not enforce the providers' billing limits.

- `npm run test:e2e:ai` runs the built app against local simulated upstream responses. It verifies consent, source highlighting, reviewer confirmation, provider failover, local fallback and the redaction guard without keys.
- Live synthetic calls using both default models returned six exact quoted findings from Gemini and nine from Groq after one generation retry. These checks verified connectivity and exact quotation matching on a sample. There is no independently labelled cross-industry precision or recall estimate for the AI mode.
- The MediConnect regression fixture contains the two supplied conflicting payment sentences. Its other budgets, dates, responsibilities and scope details are synthetic. It exercises the deterministic rules and guarded Apply/Undo.
- The AI integration is in the local checkout and is not deployed to the public static site. The public Vercel deployment serves the browser-only build. [Public site](https://briefready-gamma-five.vercel.app/)

[Evaluation methodology and release evidence](RELEASE.md) · [MediConnect fixture](../tests/fixtures/mediconnect.ts)
