# AI Usage

## Tools used

This project was built end-to-end with AI coding assistants. The tools used across the work were **ChatGPT / Codex**, **Claude / Claude Code**, **Cursor / GitHub Copilot**, and **Trae**.

AI generated the full implementation: workspace and tooling configuration, shared CV/API contracts, PDF upload validation and extraction, the rule-based and Groq parsers, the Express API, the Next.js editor and Vietnamese-safe PDF export, unit/integration/E2E tests, CI configuration, and project documentation.

The human author set the requirements and direction, approved the generated changes, and is responsible for the final submission. Exact per-file or per-tool attribution was not tracked; the tools were used interchangeably across the project, so no finer-grained authorship claim is made here.

## Example: rejecting a generated change

The brief asks for one case where the AI's output was rejected or fixed. Concrete instance from this project:

The AI-generated upload flow (`apps/frontend/src/components/UploadPanel.tsx`) rendered a three-step parsing progress list that included a "Connecting to the backend…" step. When the backend warm-up was changed to run in the background instead of blocking the parse — so a cold free-tier host does not delay the first upload — that step became dead code: it stayed declared in the `ParseStage` type and the `STAGES` list, but nothing ever set it, so the UI showed a progress row that could never run.

During review I rejected the leftover step, removed it from the stage type and list, and added a regression test asserting the progress list only contains steps that actually execute. See commit `338c968` ("fix(web): drop dead connecting stage from parsing progress") and the test `lists only the parsing steps that really run while a request is in flight` in `apps/frontend/tests/unit/upload-panel.test.tsx`.

## Verification

The Groq integration uses stubbed `fetch` responses in unit and API integration tests. No CI test needs a live key or makes a request to Groq.

The fixture PDFs contain fictional/anonymized sample details and cover English, Vietnamese, two-column layout, image-only scans, and password-protected PDFs. The exported PDF was rendered and visually checked for the required Vietnamese text. Playwright checks overflow at 360 px with a long email and URL, and at 1440 px. Field-by-field review against VietMentor's private CV samples remains to be done.

Final local verification run after simplification (2026-12-25):

- `npm run lint` — passed for frontend, backend, and contracts.
- `npm run typecheck` — passed for all three workspaces.
- `npm run test:unit` — passed: 75 backend tests in 8 files and 49 frontend tests in 9 files.
- `npm run test:integration` — passed: 22 backend integration tests in 3 files, including CORS, PDF error mapping, the two-column fixture, Vietnamese filenames, the rate limit, and rule fallback when the stubbed provider fails. No live provider calls were made.
- `npm run build` — passed: Next.js production build, backend production bundle, and shared-package typecheck.
- `npm run test:e2e` — passed: one browser test covered sample upload, editing, persistence after reload, PDF download, long email/URL fields, and overflow checks at 360 px and 1440 px. Playwright uses a separate Next build directory so it can run while the normal development server is open.
- PDF layout also carries prominent/bold font metadata as conservative heading hints; the unit suite verifies that a styled title-case heading is preserved as an additional section.

Earlier local checks before simplification:

- Twelve local Vietnamese industry CV samples were submitted to a separate local API process with no Groq key. All returned HTTP 200 using `rules`, with two experience entries, one education entry, four skill groups, zero or one project, no additional sections, and no warnings. This checks API behavior and broad extraction counts; it is not a field-by-field accuracy score.
- An earlier live smoke check uploaded the anonymized `sample-cv-en.pdf` to the local API. It returned HTTP 200 with parser method `groq+rules` and the partial-extraction review warning. The merge changed the model result, but the service does not retain the pre-merge model output or field-level diff, so this report does not claim which individual field changed.
- An earlier run used the configured Groq API: all twelve requests returned HTTP 200; three used `groq+rules`, while nine hit Groq `rate_limit` and returned `rules-fallback` with a review warning. This confirms the fallback path under provider limits, not extraction accuracy.
- A production-like API smoke check started `node dist/server.js` with Groq disabled on a separate local port; `/health` and a fixture PDF parse both returned HTTP 200 using offline rules.

## Product runtime correction of model output

This section documents the *product's* runtime handling of LLM output (a built-in feature), which is separate from the AI-code review example above that the brief asks for.

- **CV fixture:** anonymized `sample-cv-en.pdf`.
- **Observed output:** the local API returned `groq+rules` and the standard partial-extraction warning. The mode is selected when deterministic merge changes the sanitized Groq result.
- **How it was detected:** `parseCvText` compares the sanitized model content with the content after the rule-based merge. It does not log CV content or raw model output.
- **Correction:** deterministic extraction merged details the rules could identify into the model result. The exact changed field was not retained, so no field-level output is quoted or inferred here.
- **Regression coverage:** `apps/backend/tests/unit/llm-parser.test.ts` — `merges deterministic contact and missing sections into valid Groq content` (stubbed provider response).

## Notes and limits

This disclosure covers the AI tools used for the project as a whole. If a later run captures an exact field-level Groq diff, it can be appended without exposing personal data. Do not include API keys, raw CV text, or personal contact details here.
