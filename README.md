# CV Studio

[![CI](https://github.com/aurelynnio/vietmentor-cv-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/aurelynnio/vietmentor-cv-parser/actions/workflows/ci.yml)

> Live application: https://vietmentor-cv-parser.vercel.app
>
> Demo video: add the walkthrough link before submission.

CV Studio imports a text-based PDF CV, extracts and reviews its sections, lets the user edit them, saves a draft in the browser, and exports the edited content as a searchable PDF with Vietnamese font support.

AI usage disclosure: see [AI_USAGE.md](AI_USAGE.md).

## Features

- PDF upload by drag and drop, file picker, or an anonymized sample CV.
- Server-side 5 MiB file limit, PDF signature check, 20-page and 60,000-character extraction limits, and clear scan/corrupt/encrypted file errors.
- Bilingual rule extraction offline, plus Groq Structured Outputs when a Groq key is configured. A successful Groq result is used directly without merging rule-parsed records; when Groq is unavailable or fails, the offline rules parser is used with a warning.
- Conservative grounding checks flag non-contact LLM text that cannot be verified against the source CV; invalid contact/project URLs are dropped, and placeholder labels do not match real values that merely contain words like “optional”.
- Review flags with short reasons instead of invented confidence percentages.
- Baseline security headers/CSP, strict multipart limits, safe structured error logs without CV content, and an optional shared API access gate (off by default).
- Editors for contact, summary, experience, education, skills, projects, and extra sections such as awards and certifications.
- Keyboard-accessible experience reorder controls, inline URL/date/email validation, and debounced local draft save.
- Single-column PDF export with static Noto Sans fonts and clickable URLs.

## Requirements and setup

- Node.js 22–25 (Node.js 22 is used in CI and on the deployment hosts)
- npm 11 (the root lockfile was generated with npm 11)

```powershell
npm ci
Copy-Item apps/backend/.env.example apps/backend/.env
Copy-Item apps/frontend/.env.example apps/frontend/.env.local
npm run dev
```

The Next.js app runs at `http://localhost:3000`; Express runs at `http://localhost:3001`. Leave `GROQ_API_KEY` empty to use the offline parser. To enable Groq locally, add the key to `apps/backend/.env`. The key is read only by Express and is never passed to the browser.

Running without a key makes no provider request and has no model usage cost. Groq usage follows the account plan's current pricing and free-plan limits; check the [model pricing](https://console.groq.com/docs/model/openai/gpt-oss-120b) and [rate limits](https://console.groq.com/docs/rate-limits) before enabling a paid plan.

Environment variables:

| Variable                         | Purpose                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GROQ_API_KEY`                   | Server-only Groq credential; empty means offline rules mode.                                                  |
| `GROQ_MODEL`                     | Structured-output model; defaults to `openai/gpt-oss-120b`.                                                   |
| `LLM_TIMEOUT_MS`                 | Per-request Groq timeout, default 15 seconds and capped at 60 seconds.                                        |
| `PORT` / `API_PORT`              | Express port; host `PORT` takes precedence, local default is 3001.                                            |
| `FRONTEND_URLS`                  | Comma-separated exact browser origins allowed by Express CORS. Do not use `*`.                                |
| `TRUST_PROXY_HOPS`               | Trusted proxy hops for request IPs, capped at 10; defaults to `0` locally and `1` when Render is detected; an explicit value wins. |
| `API_ACCESS_TOKEN`               | Optional shared gate for `POST /api/parse` (`X-API-Token` or `Authorization: Bearer`). Empty means no gate.  |
| `NEXT_PUBLIC_API_URL`            | Public Express API origin compiled into the Next.js frontend at build time. Set it before the Vercel build.   |
| `NEXT_PUBLIC_API_ACCESS_TOKEN`   | Optional matching token sent by the browser when `API_ACCESS_TOKEN` is enabled. Public in browser JS; not real auth. |

The backend exits at startup when an explicitly configured port, proxy hop count, or provider timeout is malformed. Empty optional provider credentials remain valid and select offline rules mode. Empty `API_ACCESS_TOKEN` keeps local/test/offline mode frictionless; if enabled, set the matching frontend value at build time. Because `NEXT_PUBLIC_*` values are visible to every browser visitor, use host/provider access controls and Groq budget/rate limits as the real protection.

To keep provider spend bounded on a free-tier setup, leave `GROQ_API_KEY` empty when AI parsing is not needed, keep `LLM_TIMEOUT_MS` capped (the backend enforces at most 60 seconds), rely on one request per parse with no automatic retry, and use the optional access gate plus Groq's account rate/spend limits. The in-memory API rate limiter is per backend instance; a multi-instance deployment would need a shared store or host-level edge limiting.

Groq documents `openai/gpt-oss-120b` as supporting strict JSON Schema outputs and low/medium/high reasoning effort. This app asks for low reasoning effort and validates the returned JSON with the shared Zod schema. See [Groq model docs](https://console.groq.com/docs/model/openai/gpt-oss-120b), [Structured Outputs requirements](https://console.groq.com/docs/structured-outputs), and [reasoning controls](https://console.groq.com/docs/api-reference).

## Architecture and data flow

```text
Browser / Next.js
  UploadPanel ── multipart POST /api/parse ──► Express API
  ReviewPanel                                    validate file and PDF signature
  EditWorkspace                                  inspect pages and extract PDF items
    └─ versioned localStorage                    reconstruct lines and columns
  ExportPanel                                     Groq structured output or offline rules
    └─ @react-pdf/renderer                       Zod validation + review flags
                                                   │
                                                   └── shared @cv/contracts schemas
```

This is an npm-workspaces Turborepo. `apps/frontend` and `apps/backend` run as separate applications and deploy independently: Next.js on Vercel, Express on Render. The browser sends PDF uploads directly to the Render API; no Next.js function sits in the upload path. `packages/contracts` owns the CV schemas, API envelopes, parser labels, section keys, upload limits, and date/semantic validation helpers. The backend production bundle includes this shared package; the package is not deployed as a service. No server-only code or provider secret lives in the shared package.

### Parser choices

- **LLM-first with offline fallback:** when `GROQ_API_KEY` is set, the validated Groq structured result is returned without merging rule-parsed records. Without a key, or when the provider fails, the rule-based parser provides the result and the UI shows the fallback warning.
- **Semantic vs. deterministic split:** the LLM owns section classification and structured extraction. Deterministic code owns PDF geometry, validation, contact recovery, coverage warnings, and name sanitization. Its calibrated thresholds live in `apps/backend/src/lib/tuning.ts` as fixed constants; they are not hardcoded section labels or semantic presets. The rule parser's heading tables run only as offline/fallback behavior.
- **Strict schema:** `ParsedCvSchema` has required keys with `null` for unknown scalar values and empty arrays for missing lists. IDs are generated after parsing in `CvDocument`.
- **PDF layout:** `unpdf` exposes text item position, size, and font information. The backend detects a wide vertical gap, groups items by line within each column, and emits the left column before the right column between full-width rows. Prominent font size and recognizable bold font names provide conservative hints for visually styled headings. This is a heuristic; unusual Canva/TopCV designs can still need user edits.
- **Failure handling:** each parse makes one Groq request with a single timeout and no automatic retry or repair request. Invalid JSON, schema-invalid output, authentication, rate-limit, server, timeout, and network failures all fall back to the rules parser with a visible warning. Fallback causes are logged as safe reason codes and durations, never CV text, prompts, keys, or provider bodies.
- **Grounding checks:** non-contact LLM output tokens are conservatively compared with the extracted source text; unmatched sections get a review flag and warning without being rewritten or filled from the rules parser. Contact and project URLs are validated, and invalid values are dropped instead of retained. Contact name/email/phone/link sanitization remains deterministic and never merges rule-parsed record content into a successful `groq` result.
- **Semantic checks:** date order, current/end-date consistency, email (including internationalized domains via punycode), and URLs are checked separately from JSON shape. Parse-time issues are warnings; edit-time issues are inline form errors. Bounded editor/storage schema limits are wide enough for the 60,000-character extraction ceiling but do not constrain the Groq request schema.
- **Persistence:** drafts are saved to versioned browser `localStorage` after a 500 ms debounce. They do not sync across browsers/devices.
- **PDF export:** `@react-pdf/renderer` renders edited state directly in the browser. Static Noto Sans font files support Vietnamese glyphs; no screenshot-based PDF export is used.

The column reconstruction approach is informed by the public OpenResume discussion of coordinate-aware PDF text ordering, but no OpenResume code is copied. See [OpenResume](https://github.com/xitanggg/open-resume) (AGPL-3.0); its English-oriented section rules are not used as this project's parser.

## Interview walkthrough

| Start here                                                                                                                                           | Responsibility                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts/src/index.ts`                                                                                                                    | Shared Zod schemas for parsed CVs, saved documents, and API envelopes. Unknown scalar values are `null`; lists use `[]`, so strict LLM output and the editor have one predictable shape.                                                          |
| `apps/backend/src/routes/parse.route.ts` → `controllers/parse.controller.ts` → `services/parse-cv.service.ts`                                        | Express maps the upload request to the parser service and returns the shared success or error envelope.                                                                                                                                           |
| `apps/backend/src/lib/file-validation.ts` and `pdf/extract.ts`                                                                                       | Enforce upload limits, inspect PDF pages, extract text and contact links, and rebuild reading order across columns.                                                                                                                               |
| `apps/backend/src/lib/parser/index.ts`                                                                                                               | Runs the rules parser for offline/fallback use, calls Groq when configured, sanitizes the LLM result without merging rules, and adds semantic warnings and review flags.                                                                          |
| `apps/backend/src/lib/parser/llm/parser.ts` and `fallback/parse.ts`                                                                                  | Groq requests use strict structured output, JSON parsing, and shared Zod validation, with one request, no retry, and no repair request. The rule parser runs offline or when the provider fails, without being merged into successful LLM output. |
| `apps/frontend/src/app/page.tsx`, `components/UploadPanel.tsx`, `components/workspace/ReviewPanel.tsx`, and `components/workspace/EditWorkspace.tsx` | Own the upload → review → edit flow. Section-specific forms live in `components/editors/`.                                                                                                                                                        |
| `apps/frontend/src/lib/storage/index.ts` and `storage/schema.ts`                                                                                     | Validate, version, and persist the browser draft. The draft stays local to that browser.                                                                                                                                                          |
| `apps/frontend/src/components/pdf/CvPdfDocument.tsx` and `ExportPanel.tsx`                                                                           | Render the current edited state as a single-column PDF and start the download.                                                                                                                                                                    |

For a small live change, a dedicated `contact.website` field would touch the shared contact schema, the deterministic and LLM normalization paths, `ContactEditor`, storage validation, PDF rendering, and the relevant parser/editor/export tests. Today, website URLs use the existing `contact.links` list, so the current model does not discard them.

The main trade-offs to explain are why the LLM is optional, why nullable values make strict output predictable, how syntax/schema/semantic/provider failures differ, why successful LLM output is used without merging rule-parsed records, why a failed provider request falls back to rules without retries, and what local-only `localStorage` means. With more time, test layout and field accuracy against VietMentor's own CVs, conduct a manual accessibility/visual review, and evaluate OCR only if scanned PDFs become part of the required scope.

## Tests and commands

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run build
npm run test:e2e
```

The backend fixtures include English one-column, Vietnamese one-column, Vietnamese two-column/sidebar, image-only, and password-protected PDFs. Provider calls are stubbed in tests; CI requires no Groq secret or API token. Playwright starts a local Express API and Next.js app, checks security headers, uses the sample CV, edits fields including a long email and URL, reloads, exports a PDF, and covers mocked retryable/terminal parse errors (manual retry only, no automatic retry).

The upload-and-parse API flow, strict multipart limits, optional access gate, and security headers are covered by `apps/backend/tests/integration/parse-route.test.ts` and `security.test.ts`. Browser `localStorage` save/load and corrupted-draft recovery are covered by `apps/frontend/tests/unit/storage.test.ts`; page flow, draft restore, `pagehide` flush, and replace-dialog clearing are covered by `page-orchestration.test.tsx`; upload cancel/retry behavior is covered by `upload-panel.test.tsx`.

The GitHub Actions workflow runs install, lint, typecheck, unit tests, integration tests, production build, and browser E2E on pushes and pull requests. The `Monorepo checks` status is enabled as a required branch-protection check on `main` (with administrator enforcement), so a failing check blocks merging.

## Vercel and Render deployment preparation

The frontend is deployed on Vercel (Root Directory `apps/frontend`, production branch `main`) and the Express API on Render; `NEXT_PUBLIC_API_URL` on Vercel and `FRONTEND_URLS` on Render are configured in the host dashboards. The settings below document how they were set up.

### Vercel — Next.js frontend

1. Import the GitHub repository and set **Root Directory** to `apps/frontend`.
2. Select the **Next.js** framework preset and production branch `main`.
3. Keep **Include files outside the Root Directory** enabled so Vercel can access the root npm workspace, lockfile, and `packages/contracts`.
4. Leave install and build overrides disabled when Vercel detects the root `package-lock.json` and npm workspace. The frontend's `build` script is `next build`. If auto-detection fails, use root-relative commands from `apps/frontend`: install `cd ../.. && npm ci`; build `cd ../.. && npm run build -- --filter=@cv/web`.
5. Set `NEXT_PUBLIC_API_URL` to the Render API origin in both Production and Preview environments before building. This value is public and is inlined into browser JavaScript at build time. Never set `GROQ_API_KEY` on Vercel. If the backend sets `API_ACCESS_TOKEN`, also set the matching `NEXT_PUBLIC_API_ACCESS_TOKEN` before building; it is public in browser JavaScript and is only a lightweight gate.
6. Select Node.js 22.x to match `.nvmrc` and CI.

### Render — Express backend

1. Create a Node Web Service from the same repository and use branch `main` with auto-deploy on commit.
2. Leave **Root Directory** blank (repository root) so npm can see the root workspace manifest, lockfile, and shared packages.
3. Set **Build Command** to `npm ci && npm run typecheck --workspace=@cv/api && npm run build --workspace=@cv/api`.
4. Set **Start Command** to `npm run start --workspace=@cv/api`. It runs `node dist/server.js`; it does not start the TypeScript watcher.
5. Set **Health Check Path** to `/health`. The server reads Render's `PORT` and binds to `0.0.0.0`.
6. Set `GROQ_API_KEY`, `GROQ_MODEL`, and `FRONTEND_URLS` in Render's environment settings. `TRUST_PROXY_HOPS` defaults to `1` when Render is detected (you can still set it explicitly to override). `FRONTEND_URLS` is a comma-separated list of exact production and stable preview origins. Add a preview origin only after its real URL is known; do not allow every `*.vercel.app` origin. Optionally set `API_ACCESS_TOKEN` and the matching Vercel `NEXT_PUBLIC_API_ACCESS_TOKEN` if you want a shared gate in front of parse requests.
7. Set Render's `NODE_VERSION` to `22` (and keep Vercel on Node.js 22.x). `.nvmrc` selects major version 22, while package engines allow Node 22 through 25. Set this explicitly because Render's platform default can advance to a newer major.

The upload request goes from the browser directly to Render. Vercel documents a default 4.5 MB Function request limit; an opt-in 20 MiB beta is available only for eligible Pro/Enterprise Node.js projects. The free-tier setup does not rely on that beta. See [Vercel Function limits](https://vercel.com/docs/functions/limitations) and the [20 MiB beta announcement](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib).

Render Free services can spin down after 15 minutes without inbound traffic and take about a minute to spin back up. The frontend calls `/health` in the background on first load and at most once per ten minutes per tab. A failed warm-up does not block the upload, and the parse request starts without waiting for the health check. The parse request has a 120-second timeout and is not automatically retried. See [Render free service limits](https://render.com/docs/free) and [Render health checks](https://render.com/docs/health-checks).

## Privacy and limits

For internal use with real CVs, leave `GROQ_API_KEY` unset until the organization approves provider processing. Use the organization's existing access controls for both the website and API; the browser origin allowlist is not an access control for the API. `API_ACCESS_TOKEN` is an optional lightweight shared gate, not user authentication, and `NEXT_PUBLIC_API_ACCESS_TOKEN` is visible in browser JavaScript; rely on host access controls and provider budget/rate limits for real protection. Use **Upload new CV** and confirm to clear the saved draft on that browser, or clear the site's data in browser settings.

The original PDF is held in Express memory during the request; no upload temp file is written. If `GROQ_API_KEY` is set, extracted CV text is sent to Groq for parsing. Never use the app with a key you have not configured yourself, and do not put provider keys in `NEXT_PUBLIC_*` variables. The browser draft stays in that browser's `localStorage`. Uploaded files and parsed CV content are not written to server logs or disk; fallback/error logs contain only bounded event metadata (reason code, duration, method, path, status). The frontend and API send baseline security headers/CSP, and the API returns `Cache-Control: no-store`.

CVs with no selectable text are rejected; there is no OCR. The parser does not promise exact results for every language, scan, font, or multi-column template. It does not ingest DOCX files or sync drafts between devices. Review extracted content before export, especially if the PDF contains columns, icons, tables, or unusual headings.

## Submission work still requiring real project details

- Record and add the real demo video (the Live application link and CI badge above are already in place).
- Test near-5 MiB uploads, oversized files, incorrect file types, scanned PDFs, and a cold-start parse using the deployed frontend/backend URLs.
- Rotate the Groq API key if it was ever shared outside the host secret settings; keys live only in Render/GitHub secrets, never in the repository.
- Test against VietMentor's private sample CVs if they are provided; this repo only tests its anonymized fixtures.
