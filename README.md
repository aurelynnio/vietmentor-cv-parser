# CV Studio

[![CI](https://github.com/aurelynnio/vietmentor-cv-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/aurelynnio/vietmentor-cv-parser/actions/workflows/ci.yml)

> Live app: https://vietmentor-cv-parser.vercel.app
> Demo walkthrough video: link to be added.

CV Studio turns a text-based PDF CV into an editable document: upload → review parsed sections → edit → save a browser draft → export a searchable, single-column PDF with Vietnamese diacritics. AI usage is disclosed in [AI_USAGE.md](AI_USAGE.md).

- **Stack:** TypeScript, Next.js 16 (App Router), Express 5, shared Zod contracts, npm-workspaces Turborepo.
- **Parsing:** Groq strict JSON Schema (`openai/gpt-oss-120b`) with offline rules fallback; no key needed locally or in tests.
- **Verified locally (2026-12-30):** lint, typecheck, build, 212 unit tests, 27 integration tests, 3 Playwright E2E tests — all passing.

## Setup

Requirements: Node.js 22–25 (CI and both hosts use Node 22) and npm 11.10.0.

```powershell
npm ci
Copy-Item apps/backend/.env.example apps/backend/.env
Copy-Item apps/frontend/.env.example apps/frontend/.env.local
npm run dev
```

- Frontend `http://localhost:3000`; backend `http://localhost:3001`.
- Default is offline rules: no provider call, no cost. For Groq, set `GROQ_API_KEY` in `apps/backend/.env`; the key never reaches the browser.
- `npm run dev:api` / `npm run dev:web` run one app; `npm run fixtures` regenerates the generated backend fixtures (English, Vietnamese, messy, scanned).

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | empty | Server-only Groq credential. Empty selects offline rules mode. |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Structured-output model. |
| `LLM_TIMEOUT_MS` | `15000` | Per-request timeout, capped at 60000. |
| `PORT` / `API_PORT` | `3001` local | Express port; host `PORT` wins over `API_PORT`. |
| `FRONTEND_URLS` | empty (example sets `http://localhost:3000`) | Exact comma-separated CORS origins; no wildcard allowed. Required for browser requests. |
| `TRUST_PROXY_HOPS` | `0` local, `1` on Render | Trusted proxy hops for client IPs, max 10; explicit value wins. |
| `API_ACCESS_TOKEN` | empty | Optional shared gate for `POST /api/parse` (`X-API-Token` or Bearer). |
| `NEXT_PUBLIC_API_URL` | empty (example sets `http://localhost:3001`) | Express origin, inlined into browser JS at build time. |
| `NEXT_PUBLIC_API_ACCESS_TOKEN` | empty | Matching browser token when the gate is on; public in JS, not real auth. |

The backend exits at startup if an explicit port, proxy hop count, or timeout is malformed. The in-memory rate limiter allows 20 parse requests per IP per 15 minutes per backend instance. `POST /api/parse` accepts one multipart `file` part only; error codes are in [api-contract.md](apps/backend/docs/api-contract.md).

## Architecture

```text
Browser (Next.js on Vercel)
  UploadPanel ── multipart POST /api/parse ──► Express API (Render)
  ReviewPanel                                  validate limits + PDF signature
  EditWorkspace ─ versioned localStorage       unpdf extract + layout rebuild
  ExportPanel ── @react-pdf/renderer           Groq structured output or rules
                                               Zod + review flags + warnings
         │
         └────────► shared schemas in @cv/contracts ◄────────┘
```

- `apps/frontend` — Next.js UI: upload, review, editors, drafts, PDF export.
- `apps/backend` — Express API: PDF extraction, parsers, guardrails, security middleware. Its esbuild bundle includes `@cv/contracts`; the contracts package is not deployed separately.
- `packages/contracts` — Zod schemas (parsed CVs, saved documents, API envelopes) plus date and semantic validation. No server-only code or secrets.

**Request flow**

1. The browser posts the PDF directly to Render; no Next.js function sits in the upload path.
2. Express enforces 5 MiB, `%PDF-` signature, 20 pages, and 60,000 extracted characters; scans, corrupt, and encrypted files return explicit error codes.
3. `unpdf` supplies positioned text, fonts, and links. The backend rebuilds lines and columns, merges split Vietnamese words, and passes text, links, and layout heading hints (used by the rules parser) onward.
4. With a key, one Groq request returns strict JSON that is normalized, sanitized, and checked. Without a key, rules run offline (`rules`); on any provider/schema failure, rules run as `rules-fallback` with a visible warning.
5. The frontend validates the envelope with shared Zod, shows review flags, saves edits to versioned `localStorage`, and exports the current document as PDF in the browser.

### Where to start reading

| Path | Responsibility |
| --- | --- |
| `packages/contracts/src/index.ts` | Shared schemas: required keys, `null` scalars, `[]` lists, IDs added after parsing. |
| `apps/backend/src/`: `routes/parse.route.ts` → `controllers/` → `services/parse-cv.service.ts` | Upload to parser service, returning the shared envelope. |
| `apps/backend/src/lib/`: `file-validation.ts`, `pdf/extract.ts`, `pdf/segmenting.ts` | Limits, PDF inspection, extraction, column/word reconstruction. |
| `apps/backend/src/lib/parser/`: `index.ts`, `llm/parser.ts`, `fallback/parse.ts`; `apps/backend/src/lib/tuning.ts` | LLM/rules orchestration, one-request Groq client with Zod, rules parser, grounding/coverage flags, fixed thresholds. |
| `apps/backend/src/middleware/` | CORS, rate limit, upload limits, access gate, security headers, safe errors. |
| `apps/frontend/src/`: `app/page.tsx`, `components/workspace/`, `components/editors/`, `lib/storage/`, `components/pdf/` | Page flow, editors, drafts, single-column PDF export. |

## Key decisions and trade-offs

| Decision | Why | Trade-off |
| --- | --- | --- |
| **LLM-first, rules fallback** | Groq handles section classification and extraction; the app still works with no key or provider failure. | Best accuracy needs a key and sends CV text to Groq; rules output is weaker (shown as Rule-based, with a warning only on fallback). |
| **Never merge rules into successful LLM output; add deterministic guardrails** | One source of truth per parse. Code owns PDF geometry, validation, contact sanitization, URL checks, and conservative grounding/coverage warnings (`tuning.ts` holds thresholds). | Token-based grounding can flag correct content and never rewrites it. |
| **Strict schema with `null` and `[]`** | Predictable shape for strict JSON Schema output, validation, and the editor. | Verbose payloads; unknown data is explicit `null`. |
| **One Groq request, no retry or repair** | Bounds latency and spend; avoids duplicate calls on ambiguous failures. | Transient errors fall back to rules; the user retries manually. |
| **Heuristic PDF layout, no OCR** | Positioned items, column detection, word-boundary merging, and bold/size hints cover common CVs without a vision stack. | Unusual Canva/TopCV layouts need edits; scanned PDFs are rejected. |
| **Separate Next.js and Express apps** | Direct browser → Render upload avoids Vercel's default 4.5 MB function body limit; the API is independently testable. | Needs exact CORS origins, an optional API gate, and a non-blocking `/health` warm-up for Render's free-tier spin-down. |
| **Browser `localStorage` drafts, client-side PDF export** | $0, no auth; versioned Zod-validated draft with 500 ms debounce and `pagehide` flush. `@react-pdf/renderer` renders the exact edited state with static Noto Sans fonts and clickable links. | Drafts stay on one browser; export runs in the browser; one single-column template. |
| **Privacy and abuse controls by default** | Uploads stay in memory, logs carry only safe metadata, baseline CSP/security headers and `Cache-Control: no-store` are set. | `API_ACCESS_TOKEN` is a shared gate, not user auth (`NEXT_PUBLIC_*` is public); rate limiting is per instance. |

Groq's `openai/gpt-oss-120b` supports strict JSON Schema and low reasoning effort; the app requests low effort and validates with Zod ([model](https://console.groq.com/docs/model/openai/gpt-oss-120b), [structured outputs](https://console.groq.com/docs/structured-outputs), [reasoning controls](https://console.groq.com/docs/api-reference)). Leave `GROQ_API_KEY` unset for real CVs until provider processing is approved.

## Tests and verification

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run build
npm run test:e2e
```

- **Unit (212 tests):** backend 151 in 15 files, frontend 61 in 10 files.
- **Integration (27 tests in 4 files):** real Express app via Supertest with stubbed Groq; parse flow, error mapping, CORS, rate limit, security headers, access gate, rules fallback.
- **E2E (3 Playwright tests):** security headers, 360 px and 1440 px with no horizontal overflow, sample upload, long email/URL edits, reload persistence, PDF download, mocked retryable error (manual retry only), terminal error without retry button.
- **Fixtures:** English, Vietnamese, messy two-column/sidebar, image-only scan, and encrypted PDFs from fictional data. `apps/backend/scripts/generate-fixtures.mjs` regenerates the first four; the encrypted fixture and frontend sample copy are committed. Provider calls are stubbed; CI needs no key or token.
- **CI:** `.github/workflows/ci.yml` runs `npm ci`, lint, typecheck, unit, integration, build, and E2E on every push and PR with Node 22 and npm 11.10.0. `Monorepo checks` is required on `main` (administrator enforcement), blocking merges on red.

**Evidence beyond tests**

- 36-CV local benchmark with a live Groq key (2026-12-27; [AI_USAGE.md](AI_USAGE.md), PR #6): 33 HTTP 200 (32 `groq`, 1 `rules-fallback` from the 8,000 tokens/minute limit), 2 `TOO_MANY_PAGES`, 1 `FILE_TOO_LARGE` (7.58 MB). A flat-string-list prompt fix resolved all 6 first-pass schema failures on re-run, with no retry or repair logic. Grounding: 25/25 emails, 23/23 phones, 28/33 names matched; known name errors remain.
- Review-findings verification (PR #7 description, 2026-12-29): 52/52 deterministic CVs processed (50 OK, 2 expected encrypted/scanned errors, 0 diffs vs baseline); 12/12 local Vietnamese CVs parsed live with Groq and 0 warnings.
- Benchmark tooling and extra CVs are gitignored, not committed. Accuracy on VietMentor's private CVs is still unverified.

## Engineering history

`main` has 89 commits (81 non-merge, 8 merges) from 24–29 December 2026 across 7 pull requests. Every PR passed the required CI check.

| PR | Date | Change | Why it matters |
| --- | --- | --- | --- |
| [#2](https://github.com/aurelynnio/vietmentor-cv-parser/pull/2) | Dec 25 | Complete implementation: monorepo, contracts, Express API, both parsers, Next.js editors, PDF export, tests, CI, docs. In-branch hardening: one-request Groq + Zod, trimmed rules, simplified storage, non-blocking warm-up, removed dead “connecting” stage. | Full end-to-end product; first green CI run. |
| [#1](https://github.com/aurelynnio/vietmentor-cv-parser/pull/1) | Dec 25 | AI usage disclosure plus an initial rejected/fixed AI example (dead upload stage, `338c968`). | Meets the AI disclosure requirement with evidence. |
| [#3](https://github.com/aurelynnio/vietmentor-cv-parser/pull/3) | Dec 25 | Real CI badge, deployed Vercel URL, trimmed checklist. | Replaces placeholders with the live deployment. |
| [#4](https://github.com/aurelynnio/vietmentor-cv-parser/pull/4) | Dec 25 | Prettier pass over 64 files. | Consistent formatting; no logic change. |
| [#5](https://github.com/aurelynnio/vietmentor-cv-parser/pull/5) | Dec 26 | Source folders reorganized by responsibility via `git mv` and import updates. | Layout matches the architecture; no logic change. |
| [#6](https://github.com/aurelynnio/vietmentor-cv-parser/pull/6) | Dec 28 | LLM-only output without merging rules (`3af7ef8`), no LLM retry (`4d4200c`), flat string lists (`251f811`), grounding, layout segmentation, contact recovery, fixed tuning constants (`b606e6f`); removed unused tuning env and eval artifacts (`20b39d5`). | Biggest design correction, driven by tests and the 36-CV benchmark. |
| [#7](https://github.com/aurelynnio/vietmentor-cv-parser/pull/7) | Dec 29 | Grounding warnings, invalid URL dropping, safe structured logs, optional API access gate, security headers/CSP, strict multipart limits, Render proxy detection, upload cancel/retry and draft-race fixes, bounded storage schemas, more tests; refreshed `AI_USAGE.md` around the parser simplification. | Hardens security, privacy, and failure UX; suite reaches 212 unit + 27 integration + 3 E2E tests. |

**What the history shows**

- The first design merged rules and LLM output. Review and benchmarking led to removing it: mixed records were harder to explain, so failed LLM calls now fall back cleanly.
- Retry and repair requests were dropped to bound spend and latency; only manual retry remains in the UI.
- Internal diagnostics and benchmark scripts were removed during PR #2 hardening (`1d7257d`, `bf046e8`); review notes and eval-harness artifacts followed in PR #6 (`20b39d5`).
- Each review round added regression tests for the bug found (`338c968`, `3af7ef8`, `c550622`).

## Deployment

**Vercel — Next.js frontend**

- Root Directory `apps/frontend`, Next.js preset, production branch `main`, Node 22.x, and "Include files outside the Root Directory" on so the root lockfile and contracts are visible.
- Set `NEXT_PUBLIC_API_URL` (Render origin) and, if the API gate is on, `NEXT_PUBLIC_API_ACCESS_TOKEN` in Production and Preview before building. Never set `GROQ_API_KEY` here.
- Fallback commands: install `cd ../.. && npm ci`; build `cd ../.. && npm run build -- --filter=@cv/web`.

**Render — Express backend**

- Node Web Service from the same repo, branch `main`, Root Directory blank, Node 22.
- Build: `npm ci && npm run typecheck --workspace=@cv/api && npm run build --workspace=@cv/api`
- Start: `npm run start --workspace=@cv/api` (runs `node dist/server.js`); health check path `/health`. The server reads Render's `PORT` and binds to `0.0.0.0`.
- Set `GROQ_API_KEY`, `GROQ_MODEL`, `FRONTEND_URLS`, and optionally `API_ACCESS_TOKEN`. `TRUST_PROXY_HOPS` defaults to `1` on Render. List exact production and stable preview origins; never allow all `*.vercel.app`.

The upload path goes browser → Render because Vercel's default Function request limit is 4.5 MB ([limits](https://vercel.com/docs/functions/limitations); the 20 MiB beta is Pro/Enterprise only). Render Free can spin down after 15 minutes idle ([Render free limits](https://render.com/docs/free)): the frontend warms `/health` in the background on first load at most once per 10 minutes per tab, never blocks upload on it, and sends one parse request with a 120-second timeout and no automatic retry.

## Privacy and limits

- With `GROQ_API_KEY` empty, no provider request is made. With a key, extracted CV text goes to Groq. Never put provider keys in `NEXT_PUBLIC_*` variables.
- The PDF stays in Express memory; no upload temp file is written. Uploaded files and parsed content are not logged or written to disk. Fallback/error logs hold only bounded metadata (event, reason code, duration, method, path, status).
- Drafts stay in that browser's versioned `localStorage`. Use **Upload new CV** and confirm to clear a draft, or clear site data.
- `FRONTEND_URLS` is a CORS allowlist, not API auth. `API_ACCESS_TOKEN` is a lightweight shared gate, and its browser counterpart is public. For real CVs, rely on host access controls and provider budget/rate limits, and leave Groq off until processing is approved.
- No OCR (image-only PDFs are rejected), no DOCX upload, no cross-device sync, one PDF template. Review extracted content before export, especially with columns, icons, tables, or unusual headings.

## Next steps

- Verify error paths on the deployed environment: near-5 MiB upload, oversized file, wrong type, scanned PDF, and Render cold start.
- Measure field- and layout-level accuracy against VietMentor's sample CVs when provided.
- Add a field-level diff of LLM output against the source CV to complement the aggregate benchmark counts.
- Run a manual accessibility and visual review on real devices and with screen readers.
- Add OCR only if scanned PDFs become required scope.
- Move rate limiting to a shared store if the API runs more than one instance.
- Stretch goals: a second PDF template with live preview, DOCX upload, and per-section parser confidence.
