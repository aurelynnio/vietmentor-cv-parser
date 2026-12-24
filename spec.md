# SPEC.md — CV Parser & Editor (VietMentor Abroad Take-Home Project)

> **Source of truth:** The original VietMentor email is authoritative. This document separates (A) what the employer actually asks for from (B) a lean, library-first implementation proposal. A technical choice in Part B is **not** an extra employer requirement. Any implementation that satisfies every item in Part A is valid. Keep the three Stretch Goals optional.

---

# Part A — Employer Requirements (authoritative checklist)

Only the requirements in this part determine whether the submission meets the brief. The checklist mirrors the original email, grouped for implementation and review.

## A1. Product must-haves

- [x] A user can upload a **PDF CV up to 5 MB**.
- [x] Show clear errors for: wrong file type, file larger than 5 MB, and scanned/image-only PDFs that contain no selectable text.
- [x] Parse the CV into these six sections: **contact details, summary, experience, education, skills, and projects**.
- [x] Parsing may use rules, an LLM with structured output, or both.
- [x] **If an LLM is used**, validate its output against a schema (Zod is an example) before displaying it.
- [x] Provide an editor for each section. Users can change text, add and remove entries, and reorder experience items.
- [x] Edits survive a page reload. Either `localStorage` or a database is acceptable.
- [x] Export the edited CV as a PDF using at least one clean, **single-column** template.
- [x] The exported PDF contains exactly what the user edited and renders Vietnamese characters correctly.

## A2. UI and interaction expectations

- [x] Responsive from **360 px mobile** to a wide desktop.
- [x] On desktop, the section list and editor appear side by side.
- [x] On a phone, the section list and editor stack vertically; the page must not scroll sideways.
- [x] The flow is clear: **Upload → Review parsed sections → Edit → Export**. The current step is always obvious.
- [x] Upload has a drag-and-drop area and a file-picker fallback.
- [x] During upload/parsing, show the selected file's name and size, plus progress while parsing.
- [x] Editing provides inline validation. Examples from the brief: invalid email and an end date earlier than a start date.
- [x] Show a visible **Saved** indicator.
- [x] Empty, loading, and error states must look deliberately designed, not like default browser text.
- [x] Use consistent spacing and type scale, visible focus states, and make every control keyboard-usable.
- [x] Touch targets are at least **44 px**.
- [x] Text contrast is at least **4.5:1**.
- [x] Avoid layout jumps while content loads.
- [x] Exported PDF content must match the edited content and support Vietnamese characters.

## A3. Rules, allowed stack, and cost constraints

- [x] **TypeScript is required.**
- [x] Frontend must use **React or Next.js**.
- [x] Backend may use **Next.js Route Handlers, NestJS, or Express**.
- [x] The solution must cost **zero to run**, using free tiers only.
- [x] Do not commit API keys or secrets. Provide a `.env.example` file.
- [x] AI tools are allowed, including Claude Code, Cursor, Copilot, ChatGPT, or other tools.
- [x] Add `AI_USAGE.md` describing which AI tools were used and for which parts.
- [x] `AI_USAGE.md` includes a real anonymized partial Groq result that was changed by the deterministic merge; the exact field was not retained, so no field-level claim is made.
- [ ] The developer must understand every submitted line of code.
- [ ] After submission, the candidate will attend a **60-minute video call**, demo the app, explain files selected by the interviewer, and make a small live change while screen-sharing.

## A4. Testing, CI, and CD

- [x] Add **2–3 anonymized sample CVs** to the repository and use them to test the parser.
- [x] Add unit tests for core logic. External services must be mocked.
- [x] Add integration tests for at least one complete flow through the API. The brief gives upload → parsed → saved CV as an example. Stub any AI provider so tests run without API keys.
- [x] A browser end-to-end test using Playwright or Cypress is a **bonus**, not a core requirement.
- [x] GitHub Actions must run install, lint, typecheck, unit tests, and integration tests on every push and pull request.
- [ ] A failing check must block merging to `main`.
- [ ] Merging to `main` must deploy automatically to the chosen free hosting provider.
- [ ] Add the CI status badge and deployed app URL to `README.md`.
- [ ] Keep secrets in GitHub and hosting-provider secret settings, never in the repository.

## A5. What must be submitted

Reply to the VietMentor email with all three items:

1. [ ] Link to a **public GitHub repository**. Use small commits throughout the week rather than one final dump.
2. [ ] Link to the deployed application. The brief names Vercel, Netlify, Render, and Railway as examples.
3. [ ] Link to a **5–10 minute video** (unlisted YouTube, Loom, or Google Drive) that anyone with the link can view.

The video must:
- [ ] Introduce the candidate.
- [ ] Walk through the application.
- [ ] Explain the main technical details of how it works.
- [ ] Explain technical choices and why they were made.
- [ ] Explain what would be changed with more time.

The `README.md` must cover setup steps, architecture, key decisions and trade-offs, and what the candidate would do next.

## A6. Timeline and scoring

- **Deadline:** Monday, **28 December 2026, 23:59 Vietnam time (UTC+7)**.
- **Expected effort:** approximately **10–15 hours**.
- Start as soon as feasible and submit when ready; reviews happen as submissions arrive, so candidates do not need to wait until the deadline.

| Scoring criterion | Points | Exact implication from the brief |
|---|---:|---|
| Understanding in the interview | **30** | Below 15 means no offer, regardless of how good the app looks. |
| Works end to end and meets UI expectations | **20** | Product flow and UI expectations matter. |
| Parsing accuracy on VietMentor's own sample CVs | **15** | This is the email's wording. The email does not specify when or how those sample CVs will be made available. |
| Tests and CI/CD | **15** | Testing and delivery pipeline are scored. |
| Code quality | **10** | Code quality is scored. |
| README and AI_USAGE.md | **10** | Documentation and honest AI usage reporting are scored. |
| **Total** | **100** | |

## A7. Stretch Goals (optional; not part of the required core)

- [ ] DOCX upload.
- [ ] A second template and a live preview beside the editor.
- [ ] Parser confidence per section, highlighting sections the user should check.

Do not delay or weaken the required core to implement these optional goals.

---

# Part B — Lean Library-First Implementation (design decisions, not employer mandates)

**Guiding goal:** Minimize custom boilerplate and hand-rolled utilities by relying on small, standard, well-known libraries. Every line of application code should be easy to read, explain, and edit live during the 60-minute interview (30/100 points).

These choices are **not** extra employer requirements. Swap any library, host, or architecture as long as Part A holds and trade-offs are documented in `README.md`.

## B0. Boundary between requirements and implementation

- Employer requires: TypeScript + (React or Next.js) + (Next.js Route Handlers, NestJS, or Express) + schema validation *if* an LLM is used.
- Employer does **not** mandate Next.js, Vercel, `unpdf`, `react-dropzone`, `react-hook-form`, `@radix-ui/react-dialog`, `@react-pdf/renderer`, Zod specifically, Tailwind, or Vitest.
- Avoid over-engineering: **do not** write a custom 2-column PDF geometry engine, a 600-line regex CV parser, a multi-model LLM routing/latency pool, a hand-rolled modal focus trap, or custom nested form array/swap state.

## B1. AI coding-assistant workflow (project convention)

1. **Work in small, verifiable phases** (see Part D). Run relevant checks after each phase and keep a plain-language walkthrough of non-trivial code. The latest take-home audit request authorizes completing the full implementation in one continuous task; do not stop at a phase boundary unless a real blocker needs the developer's decision.
2. **Reuse libraries before writing custom helpers.** Only write thin glue code and core CV logic. Do not add Redux/Zustand, heavy ORMs, `@dnd-kit`, or unnecessary abstraction layers.
3. **Strict TypeScript** (`strict: true`); avoid `any`, unexplained `@ts-ignore`, and `eslint-disable`.
4. **No default browser dialogs:** never call `alert()`, `confirm()`, or `prompt()`. Use `@radix-ui/react-dialog`.
5. **Zero cost & zero committed secrets:** free tiers only, secrets only in `process.env`, provide `.env.example`. App and tests must run cleanly **without any API key** (stub LLM in tests; fall back to compact rules when no key is set).
6. **Never fabricate `AI_USAGE.md` examples, screenshots, live URLs, or badge results.** Leave clear `TODO` markers for manual items.
7. **Do not implement Stretch Goals** until Phases 1–8 are complete and green.

---

## B2. Proposed tech stack & library-first replacements

| Concern | Library / Choice | What it replaces (keeps code small & readable) |
| :--- | :--- | :--- |
| Language | **TypeScript** (`strict: true`) | Required by brief (`strict` is a recommended code-quality setting). |
| Framework | **Next.js App Router frontend + Express backend** in an npm-workspaces Turborepo | Deploy the frontend and backend separately (Vercel + Render); keep `packages/contracts` shared and non-deployable. |
| Styling & UI Font | **Tailwind CSS** + `next/font/google` (`subsets: ['latin', 'vietnamese']`) | Consistent spacing/type scale, WCAG >= 4.5:1 palette, Vietnamese UI glyphs with low CLS. |
| Icons | `lucide-react` | Crisp SVG icons (`aria-hidden="true"` decorative, `aria-label` icon buttons). |
| PDF text extraction | **`unpdf`** with coordinate-aware line/column reconstruction | Extract text items and their positions in the Express service; group by column before rebuilding reading order. |
| Primary parser | **Groq strict JSON Schema structured output** through one small `fetch` client + **shared Zod** | One configurable Groq model with offline rules fallback. No Gemini/Google provider or multi-model pool. |
| Offline fallback parser | Compact, modular rules under `apps/backend/src/lib/parser/` | Runs when no API key is configured or Groq fails, while preserving additional sections and deterministic contact details. |
| Drag & drop upload | **`react-dropzone`** | Replaces custom `onDragOver`/`onDrop` state, keyboard file picker wiring, file-type filter, size limit, and multi-file rejection. |
| Forms, arrays, reorder & inline validation | **`react-hook-form`** (`useFieldArray`) + **`@hookform/resolvers`** (`zodResolver`) | Replaces custom nested array React state, manual swap/reorder helpers (`useFieldArray.move()`), and per-field error maps. |
| Confirmation dialog | **`@radix-ui/react-dialog`** (standalone or via `shadcn/ui` Dialog) | Replaces hand-coded focus trap, scroll lock, `Escape` handling, and focus restoration. |
| Persistence | **`localStorage`** (versioned key, auto-save) | Permitted by brief, $0 cost, zero auth friction. Flush writes immediately (or on `pagehide`), and wait for hydration before saving. Trade-off noted in `README.md`: browser-local only. |
| PDF export | **`@react-pdf/renderer`** (client-only dynamic import) + static Unicode TTF (`Roboto` or `Noto Sans`) | Declarative JSX single-column A4 PDF matching exact edited state, with verified Vietnamese glyphs. |
| Testing | **Vitest** (`environment: 'node'` default; `// @vitest-environment jsdom` only in browser-dependent storage and component tests) | Fast native TS/ESM runner. Playwright/Cypress E2E is optional bonus. |
| CI/CD | **GitHub Actions**, frontend on Vercel, backend on Render | Each platform builds its workspace from the root npm lockfile. The browser posts uploads directly to Express; keep platform settings manual until the repository is connected. |

*Note on Node version:* Check the `engines` requirements of installed packages (for example, recent `react-dropzone` majors) and the chosen host, then pin one matching Node LTS version (e.g., Node 22 LTS) consistently locally and in CI.

---

## B3. Shared data model & validation (`packages/contracts`)

`packages/contracts/src/index.ts` is the source of truth for Groq input/output shape, editor content, API responses, and local-storage validation. It exports:

- `ParsedCvSchema`: strict Groq output with required keys, nullable scalar values, empty arrays for absent lists, and no editor IDs.
- `CvDocumentSchema` / `CvDocumentContentSchema`: editable data with stable IDs, `contact.links`, all six required sections, and `additionalSections` so certifications, languages, awards, and unfamiliar CV sections are preserved.
- `ParseSuccessEnvelopeSchema` and `ApiErrorEnvelopeSchema`: shared HTTP response contracts, validated again by the frontend.
- Shared IDs, upload limits, date helpers, and semantic validation.

The actual model includes `contact.headline` and `contact.links[]`; education `details[]`; projects `description`, `technologies[]`, and `isCurrent`; and `additionalSections[]`. Parser methods are `groq`, `groq+rules`, `rules`, and `rules-fallback`. Keep these names in sync with the shared package instead of duplicating an older app-local schema.

Date checks accept common year, month/year, English month, and Vietnamese month formats. Parse-time issues become warnings; editor-time issues are inline errors. Unusual values remain editable and saveable. Present markers are normalized to `isCurrent: true` and an empty `endDate` for experience, education, and project entries.

---
## B4. Compact folder structure

```text
.
├── AGENTS.md
├── .github/workflows/ci.yml
├── public-cv-benchmark/                # Local-only corpus; ignored pending rights/anonymization review
├── packages/contracts/                 # Shared Zod schemas and validation
├── apps/
│   ├── backend/                        # Express API workspace
│   │   ├── src/{controllers,http,lib,middleware,routes,services}/
│   │   ├── docs/api-contract.md
│   │   ├── scripts/generate-fixtures.mjs
│   │   ├── tests/{fixtures,integration,unit}/
│   │   ├── .env.example
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── frontend/                       # Next.js App Router workspace
│       ├── e2e/upload-edit-export.spec.ts
│       ├── public/fonts/               # Static Noto Sans TTF with Vietnamese glyphs
│       ├── src/{app,components,lib}/
│       ├── tests/unit/
│       ├── .env.example
│       ├── package.json
│       └── tsconfig.json
├── package.json                        # npm workspace definitions and root scripts
├── package-lock.json                   # One lockfile for both workspaces
├── .nvmrc
├── turbo.json                          # Task graph, caching and persistent dev tasks
├── .gitignore
├── AI_USAGE.md
├── README.md
└── spec.md
```

The root owns dependency installation, the Turborepo task graph, and common commands. Each workspace owns its app code and environment configuration; the frontend calls the Express API through the documented multipart `POST /api/parse` contract.

---

## B5. API contract — `POST /api/parse`

The frontend calls the standalone Express service directly with one multipart `file` field. The 5 MiB file limit and `%PDF-` signature check are enforced by shared validation and memory-backed Multer. The API also limits PDFs to 20 pages and 60,000 extracted characters.

- Success (`200`): `{ data: CvDocument, meta: { rawTextLength } }`.
- Errors: `{ error: { code, message } }`, using the shared Zod envelope.
- Missing/invalid files, corrupt/encrypted/scanned PDFs, page/text limits, multi-CV documents, rate limits, and internal failures have explicit status/code mappings. Multer size errors return `413 FILE_TOO_LARGE`.
- `GET /health` is a lightweight `200` probe. CORS uses exact origins from comma-separated `FRONTEND_URLS`; requests without `Origin` remain available to health probes and local tooling.
- The frontend uses `NEXT_PUBLIC_API_URL`, performs a background `/health` warm-up no more than once every ten minutes per tab, and sends a single parse request with a 120-second timeout. A failed warm-up does not block upload.

Backend configuration is in `apps/backend/.env.example`: `GROQ_API_KEY` (empty for offline rules), `GROQ_MODEL`, `LLM_TIMEOUT_MS`, `API_PORT` (local; Render supplies `PORT`), `FRONTEND_URLS`, and `TRUST_PROXY_HOPS`. Frontend configuration is in `apps/frontend/.env.example`. Never put Groq credentials in frontend or root examples.

---
## B6. Core engineering details (lean by design)

### B6.1 PDF extraction (`apps/backend/src/lib/pdf-extract.ts`)
- `unpdf` inspects page count and extracts positioned text items, font metadata, and link annotations in memory.
- Text items are grouped by Y into lines, ordered by X within a line, and arranged by detected columns while retaining page boundaries. Font size participates in line grouping and prominent/bold font metadata provides conservative heading hints for the rules parser. This remains a heuristic and needs evaluation against VietMentor's private CV samples.
- Pages are joined with blank lines and normalized to Unicode NFC. Image-only PDFs return `SCANNED_PDF`; encrypted and corrupt files have separate errors; short text gets a review warning.

### B6.2 Single-model Groq parser (`apps/backend/src/lib/parser/llm-parser.ts`)
- Run only when backend `GROQ_API_KEY` is non-empty. Use one configurable `GROQ_MODEL`, strict JSON Schema, low reasoning effort, bounded output, and an explicit timeout.
- Treat CV text as untrusted content. Preserve wording and language; do not invent IDs or absent facts.
- Separate transport/provider, syntax, schema, and semantic failures. Safely salvage fenced or surrounded JSON, then validate with shared Zod. Retry provider `429`/`5xx` separately with bounded backoff and `Retry-After` handling. Retry a schema-invalid result once with field-path issues; do not spend a repair call on irrecoverable syntax or semantic warnings.
- If configuration or parsing fails, merge or fall back to deterministic rules and return a safe warning. Logs contain only a safe failure code, never a key, prompt, provider body, or raw CV.

### B6.3 Deterministic parser and fallback (`apps/backend/src/lib/parser`)
- The parser uses small modules for bilingual heading detection, contact extraction, experience/education/project entries, and skill groups. Unknown or non-core headings are preserved in `additionalSections`.
- Rules run locally when no key is configured and provide contact/detail salvage when Groq output is partial. The shared semantic validator adds review warnings without rejecting structurally valid CV content.
- Keep the implementation explainable; do not force the current parser back into one file or a fixed line count.
### B6.4 Vietnamese-safe single-column PDF export (`apps/frontend/src/components/pdf/CvPdfDocument.tsx`)
- Bundle **static** TrueType weights in `public/fonts/`: `Roboto-Regular.ttf` and `Roboto-Bold.ttf` (or `NotoSans-Regular.ttf` / `NotoSans-Bold.ttf`).
  - **Do NOT use variable fonts** (`Roboto[wdth,wght].ttf`) — `@react-pdf/renderer` breaks on variable fonts. Verify full Vietnamese glyph coverage (`U+0102–U+01B0`, `U+1EA0–U+1EF9`).
- Register fonts with `Font.register(...)` and disable word hyphenation (`Font.registerHyphenationCallback((word) => [word])`).
- Run `pdf(<CvPdfDocument data={data} />).toBlob()` **client-side only** inside the download click handler (dynamic import inside a `'use client'` component) so `next build` / SSR stays clean.
- Single-column A4 layout:
  - Bold full name + non-empty contact bar (including `otherDetails`).
  - Omit completely empty sections.
  - Render **exact** edited strings and preserve explicit `\n` line breaks in `summary` and `education.details`.
  - Display `Present` (or user-friendly label) for experience entries with `isCurrent: true` while keeping stored `endDate: ""`.
  - Use `wrap={false}` on entry headers only so long bullet lists flow smoothly across pages.
- Download filename: safe ASCII slug of `contact.fullName` (e.g., `le-minh-khoi-cv.pdf`), fallback `cv-edited.pdf`.
- Mandatory visual check string (anonymized): `"Lê Minh Khôi — Kỹ sư phần mềm, Đắk Lắk, TP. Hồ Chí Minh (ă â đ ê ô ơ ư ỳ ý ỷ ỹ ỵ Ắ Ẳ Ẵ Ặ)"`.

---

## B7. UI implementation checklist mapped to Part A

### Color & contrast palette (WCAG AA >= 4.5:1)
Avoid `text-slate-400` / `text-gray-400` for readable text or placeholders on white backgrounds.
- Page: `bg-slate-50`; Card: `bg-white`; Border: `border-slate-300`.
- Primary text: `text-slate-900`; Secondary/helper/placeholder: `text-slate-600` (always add **`placeholder:opacity-100`** for Firefox).
- Primary button/accent: `bg-indigo-700 hover:bg-indigo-800 text-white` (`text-indigo-700` links).
- Saved: `text-emerald-800 bg-emerald-50 border-emerald-300`.
- Warning: `text-amber-900 bg-amber-50 border-amber-300`.
- Error: `text-red-800 bg-red-50 border-red-300`.
- Focus ring: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-700 focus-visible:ring-offset-2`.

### Layout, responsiveness & accessibility (`360px` → `1440px+`)
- Zero horizontal overflow (`scrollWidth <= innerWidth`) at `360px`, `768px`, `1280px`, `1440px`. Use `min-w-0` on flex/grid children and `break-words` / `break-all` on long emails, URLs, and filenames.
- **No horizontal-scrolling tab strips on mobile:** `< lg` stacks `SectionNav` cleanly above the editor; `>= lg` places them side by side (`lg:grid lg:grid-cols-[260px_1fr] lg:gap-6`).
- Touch targets `>= 44px × 44px` (`min-h-[44px] min-w-[44px]`) on all interactive controls, including `isCurrent` checkbox labels and individual skill/tech-tag edit/delete buttons.
- Full keyboard operability (`react-dropzone` handles Enter/Space picker activation; `@radix-ui/react-dialog` handles focus trap, `Escape`, scroll lock, and focus restoration).
- Fixed height on `StatusIndicator` / `StepIndicator` and dimension-matched skeletons during hydration to avoid CLS.

### 4-Step Flow (`StepIndicator.tsx`)
Compact layout on `360px` (e.g., 2×2 grid or stacked step badges) with `aria-current="step"` on the active step.
- **Reload behavior:** When valid `CVData` exists in `localStorage`, restore straight into Review/Edit (last active step). **Do not** trigger auto-save until hydration finishes, so initial blank state never overwrites saved data.

1. **Upload (`UploadPanel.tsx` using `react-dropzone`):**
   - Configure `multiple: false`, `accept: { 'application/pdf': ['.pdf'] }`, `maxSize: MAX_FILE_SIZE` (verify case-insensitive `.PDF` and mobile MIME quirks carefully; let server magic-bytes check be final authority).
   - Map `fileRejections` to styled inline error cards (`too-many-files`, `file-invalid-type`, `file-too-large`).
   - Show selected file name (wrapped safely on `360px`), formatted size, and honest stage-based progress (local validation → backend connection/warm-up → upload and analysis). Disable duplicate upload while parsing.
   - Warm up `GET /health` in the background on first load, and no more than once per ten minutes per browser tab. A failed warm-up must not block upload. Give one parse request up to 120 seconds; do not automatically retry it because that could call Groq twice.
   - Check `content-type` before parsing a response so non-JSON host errors (`413`, `502`, `504`) always render a clean styled error state.
2. **Review (`ReviewPanel.tsx`):**
   - Overview card per section (counts, contact preview, `meta.method` badge, warnings), `min-h-[44px]` button to jump straight to editing each section, and `"Upload new CV"` guarded by `ConfirmDialog` (`@radix-ui/react-dialog`).
3. **Edit (`CvEditorForm.tsx` using `react-hook-form` + `zodResolver`):**
   - Side-by-side nav + editor on desktop; stacked on mobile.
   - `StatusIndicator` (`Saving...` → `Saved HH:MM`, `aria-live="polite"`), fed by `watch()` persisting immediately (or flushing debounce on `pagehide`).
   - Required controls across all 6 sections using `useFieldArray`:
     - `contact`: edit all fields + `otherDetails`, inline email & URL errors.
     - `summary`: multi-line textarea + character count.
     - `experience`: `append`, `remove`, **Move Up / Move Down via `move(i, i - 1)` / `move(i, i + 1)`** (descriptive `aria-label`s, disabled ends), `isCurrent` toggle (`min-h-[44px]` label), individual editable `highlights` bullets, inline date-range errors.
     - `education`: `append`, `remove`, edit fields, inline date-range errors.
     - `skills`: `append`/`remove` groups, edit category, add/edit/remove individual skill items (`>= 44px` controls).
     - `projects`: `append`/`remove` entries, add/edit/remove individual `techStack` tags and `highlights` bullets (`>= 44px` controls), inline date-range errors.
   - Designed empty state with `"Add ..."` button when any list section is empty.
4. **Export (`ExportPanel.tsx`):**
   - Summary of non-empty sections + inline validation warnings with jump-to-section links.
   - Exact edited content + Vietnamese diacritics confirmation note.
   - Styled empty notice if all 6 sections are empty (disabling download is optional).
   - Prominent `"Download PDF"` button (`min-h-[44px]`) with generating state and styled error banner on failure.

---

## B8. Testing strategy (offline, zero API keys)

- Vitest config: default `environment: 'node'`. Put `// @vitest-environment jsdom` on line 1 of frontend browser-dependent storage and component tests.
1. **Committed anonymized fixtures (`apps/backend/tests/fixtures/`):** generated reproducibly by `apps/backend/scripts/generate-fixtures.mjs` (`pdf-lib` + `@pdf-lib/fontkit`):
   - `sample-cv-en.pdf` — clean anonymized English SWE CV (all 6 sections).
   - `sample-cv-vi.pdf` — anonymized Vietnamese CV with full diacritics (`ă â đ ê ô ơ ư` + tones) and Vietnamese headers.
   - `sample-cv-messy.pdf` — messy / 2-column-like layout, mixed date formats, alternate headers.
   - `sample-scanned.pdf` — valid PDF containing a **rasterized image-only** CV page with zero selectable text layer (triggers `422 SCANNED_PDF`, **not** `CORRUPT_PDF`).
2. **Unit tests (`apps/backend/tests/unit/` and `apps/frontend/tests/unit/`):**
   - `file-validation.test.ts`: valid PDF, uppercase `.PDF`, wrong type/MIME, `> 5 MB`, disguised `.pdf` lacking `%PDF-`, leading-offset `%PDF-`.
   - `date-utils.test.ts`: common formats (`YYYY`, `MM/YYYY`, `YYYY-MM`, `Jan 2023`, `Tháng 3/2023`, `Present`/`Hiện tại`), `"09/2023"` vs `"02/2024"`, year-only end, invalid `end < start`.
   - `fallback-rules.test.ts`: runs compact fallback parser on all 3 CV fixtures — contact, 6 sections, Vietnamese diacritics, `isCurrent: true` / `endDate: ""` normalization, unrecognized header warning.
   - `llm-parser.test.ts`: mocks the LLM call/SDK — valid JSON, valid structure with quirky email (still accepted!), malformed JSON, invalid structural type rejected by Zod, timeout/abort, HTTP error, fallback to `fallback-rules.ts`.
   - `storage.test.ts`: SSR guard (`window` undefined), save/load round-trip with active step, corrupted JSON recovery, clear.
3. **Express integration tests (`apps/backend/tests/integration/parse-route.test.ts`):**
   - Calls the real Express `POST /api/parse` route with fixture PDFs (`multipart/form-data`), with the LLM stubbed so tests run **100% offline with zero keys**.
   - Asserts `200` happy paths (EN & VI fixtures), LLM-fallback path, and error paths (`400` missing/wrong type/fake magic bytes, `413` oversized, `422` scanned image-only PDF, plus short-text warning path not misclassified as scanned).
   - Add JSON branch tests **only** if a host-specific workaround is added in B5.
   - Note clearly in `README.md` that API upload/parse is covered by `parse-route.test.ts` while browser `localStorage` persistence is covered by `storage.test.ts`.

---

## B9. CI/CD and repository files

- **`.github/workflows/ci.yml`** (runs on every `push` and `pull_request`, pinned to matching Node LTS): installs once with root `npm ci`, then uses Turborepo root commands for lint, typecheck, unit tests, API integration tests, frontend production build, and Playwright E2E.
- **`README.md`:** setup, architecture, Vercel/Render dashboard commands and environment variables, trade-offs, and explicit placeholders for the real deployed URL and CI badge.
- **`AI_USAGE.md`:** tools used, parts assisted, verification workflow, and an anonymized real partial Groq result with the deterministic merge behavior and its evidence limits.
- **`.env.example`:** neutral, empty secret values.

Deployment dashboard values are prepared, not applied: Vercel Root Directory `apps/frontend`; Render Root Directory left blank so commands run from the workspace root; Render build `npm ci && npm run typecheck --workspace=@cv/api && npm run build --workspace=@cv/api`; Render start `npm run start --workspace=@cv/api`; health path `/health`.

---

# Part C — Developer-owned setup, verification & submission checklist

- [ ] Keep GitHub repo **public**; push small incremental commits over the week (not one dump).
- [ ] Enable **Branch Protection / ruleset** on `main` requiring all CI checks to pass before merging; open/merge at least one **Pull Request** to demonstrate gating.
- [ ] Connect repo to chosen **free hosting provider** for auto-deploy from `main`; put optional LLM keys only in GitHub/host settings.
- [ ] Test uploading a real **near-5 MB PDF** on the **deployed live URL** to confirm the host handles it end to end.
- [ ] Replace `TODO` markers in `README.md` with the **real** CI status badge and deployed URL.
- [x] Visually inspect an exported Vietnamese PDF containing `"Lê Minh Khôi — Kỹ sư phần mềm, Đắk Lắk, TP. Hồ Chí Minh (ă â đ ê ô ơ ư ỳ ý ỷ ỹ ỵ Ắ Ẳ Ẵ Ặ)"` and check `360px` mobile width in DevTools (zero horizontal scroll, even with long URLs/emails).
- [ ] Confirm zero personal CVs or API keys exist in `tests/fixtures/` or git history.
- [x] Record the real anonymized partial Groq output and deterministic correction in `AI_USAGE.md`; exact field-level diff was not retained.
- [ ] Record a **5–10 minute video** (unlisted YouTube, Loom, or Google Drive set to "Anyone with the link can view") covering: intro, live app walkthrough, main technical details, choices/trade-offs, and what you would change with more time.
- [ ] Practice walking through every file and making a small live edit for the **60-minute video call** (30/100 pts; below 15 = no offer).
- [ ] Reply to VietMentor's email with all 3 links: public GitHub repo, deployed app, and demo video.

---

# Part D — Phased implementation plan

The phases below describe a sensible implementation order. They do not require stopping between phases: the latest take-home audit request asks to carry out the full repair in one continuous task. Only stretch goals remain optional.

- **Phase 1 — Monorepo Scaffold & Tooling:** Root npm workspaces, one lockfile, `turbo.json`, and Turbo task scripts; `apps/frontend/` Next.js App Router and `apps/backend/` Express packages; strict TypeScript, Tailwind, `next/font/google` Vietnamese subset, ESLint, Vitest, app-owned `.env.example` files, and root CI.
- **Phase 2 — Fonts, Shared Schemas, Date Helpers, Upload Validation & Fixtures:** Static Vietnamese TTFs in `apps/frontend/public/fonts/`; provider/editor/API/storage schemas in `packages/contracts/`; date and upload helpers in each app; generate English, Vietnamese, two-column, scanned, and encrypted PDF fixtures and cover validation/date behavior with unit tests.
- **Phase 3 — PDF Extraction, Single-Model LLM Parser & Compact Fallback:** Backend `unpdf` extraction, one structured-output provider, Zod validation, and `fallback-rules.ts`; fixture-based parser tests mock the provider and run offline.
- **Phase 4 — Express API & Offline Integration Tests:** `apps/backend/src/routes/parse.route.ts`, upload middleware, controller and service (multipart up to 5 MiB, short-text warning) plus `apps/backend/tests/integration/parse-route.test.ts` for success, fallback, and error paths.
- **Phase 5 — Frontend Storage, Shell, Upload & Review:** Frontend storage and `storage.test.ts`, step indicator, designed states, Radix confirmation dialog, upload via `react-dropzone`, API warm-up, and review screen. Reload restores Review/Edit state after hydration without overwriting the saved draft.
- **Phase 6 — Frontend Editors:** React Hook Form `FormProvider` + `zodResolver` + auto-save, section navigation, six required section editors, and preservation/editor support for additional sections. Object entry arrays use `useFieldArray`; simple string arrays keep small field handlers.
- **Phase 7 — Vietnamese-Safe PDF Export:** Client-side `@react-pdf/renderer`, static fonts from `apps/frontend/public/fonts/`, exact edited state, preserved line breaks, and Vietnamese PDF checks.
- **Phase 8 — Monorepo CI, Docs & A11y/Responsive Audit:** Root GitHub Actions installs once, runs workspace lint/typecheck/unit/integration checks, builds the frontend, and runs Playwright E2E. Document architecture and verify responsive, keyboard, focus, touch-target, contrast, and layout-shift behavior.
- **Phase 9 (OPTIONAL Stretch Goals — ONLY after Phases 1–8 are shipped & green):**
  1. Parser confidence per section + highlight sections to check.
  2. Second PDF template + live preview beside the editor on desktop.
  3. DOCX upload support (`mammoth`).
  4. Optional testing bonus: one Playwright or Cypress E2E test covering upload → edit → reload → export.
