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

Local verification on `experiment/parser-llm-only` (2026-12-27):

- `npm run lint` — passed for frontend, backend, and contracts.
- `npm run typecheck` — passed for all three workspaces.
- `npm run test:unit` — passed: 81 backend tests in 8 files and 52 frontend tests in 9 files.
- `npm run test:integration` — passed: 22 backend integration tests in 3 files, including CORS, PDF error mapping, the two-column fixture, Vietnamese filenames, the rate limit, and rule fallback when the stubbed provider fails. No live provider calls were made.
- `npm run build` — passed: Next.js production build, backend production bundle, and shared-package typecheck.
- `npm run test:e2e` — passed: one browser test covered sample upload, editing, persistence after reload, PDF download, long email/URL fields, and overflow checks at 360 px and 1440 px. Playwright uses a separate Next build directory so it can run while the normal development server is open.
- PDF layout also carries prominent/bold font metadata as conservative heading hints; the unit suite verifies that a styled title-case heading is preserved as an additional section.
- 36-CV local benchmark re-run on this branch (2026-12-27, real Groq key, model `openai/gpt-oss-120b`): 33 returned HTTP 200, 2 were rejected as `422 TOO_MANY_PAGES` (32- and 44-page multi-CV files over the 20-page limit), and 1 as `413 FILE_TOO_LARGE` (7.58 MB file over the 5 MiB limit). Of the 33 parsed CVs, 32 used `groq` and 1 used `rules-fallback`, with no merge path. The remaining fallback was a Groq HTTP 413 token rate-limit rejection (an 8,763-token request over the free-tier 8,000 tokens/minute limit).
  - The first pass had 6 extra `rules-fallback` results where the model returned nested arrays in `additionalSections[].items` and Groq rejected its own strict-schema output (`json_validate_failed`). The fix was prompt/schema wording only: every list field is now described and prompted as a flat array of plain strings, with no nested arrays or objects. After that change, the 6 affected CVs were re-run and all 6 returned valid `groq` output (no retry or output-repair logic was added to product code).
  - To obtain real LLM results under the free-tier token limit, a gitignored local benchmark harness paced requests using Groq's reset headers; product code still sends one request per parse with no delay or retry. Across the first pass and the 6-CV schema-fix re-run, 35 paced provider calls were logged: 28 successes (median 2.33 s, p90 3.84 s, max 4.34 s; 99,918 tokens total, mean 3,569, max 5,982 per call), 6 old `json_validate_failed` attempts, and 1 token-limit failure. The 4 earliest `groq` successes were from an unpaced initial batch and are not in that provider-call log.
  - Automatic source-grounding checks on the final 33 parsed results: 25/25 non-empty emails and 23/23 non-empty phones matched the extracted CV text; 28/33 contact names matched source tokens. Known name weaknesses: 3 placeholder templates have empty names, `uga-engineering-resume` returned an empty name despite a name in the source, `vn-congvu-marketing.html` misread `VŨ NGỌC CÔNG` as `VŨNG CÔNG`, and two templates picked section headings (`SELECTED EXHIBITIONS`, `PROFESSIONAL AFFILIATIONS`) as names; review flags and manual contact cleanup are still needed there.
  - No subjective 10-point quality scores were reassigned for this run, so the older baseline's 7.35/10 score is not reused. Detailed results remain only in the gitignored `public-cv-benchmark/` folder; no benchmark tooling or additional CV data is committed to the repository.

Earlier local checks before the LLM-only branch:

- Twelve local Vietnamese industry CV samples were submitted to a separate local API process with no Groq key. All returned HTTP 200 using `rules`, with two experience entries, one education entry, four skill groups, zero or one project, no additional sections, and no warnings. This checks API behavior and broad extraction counts; it is not a field-by-field accuracy score.
- An earlier live smoke check uploaded the anonymized `sample-cv-en.pdf` to the local API. It returned HTTP 200 with parser method `groq+rules` and the partial-extraction review warning. That pre-branch merge path has since been removed on `experiment/parser-llm-only`; the earlier run did not retain a field-level diff.
- An earlier run used the configured Groq API: all twelve requests returned HTTP 200; three used `groq+rules`, while nine hit Groq `rate_limit` and returned `rules-fallback` with a review warning. This documents provider-limit fallback behavior, not extraction accuracy.
- A production-like API smoke check started `node dist/server.js` with Groq disabled on a separate local port; `/health` and a fixture PDF parse both returned HTTP 200 using offline rules.

## Product runtime handling of model output

This section documents the *product's* runtime handling of LLM output (a built-in feature), which is separate from the AI-code review example above that the brief asks for.

- **Validation:** `parseCvWithLlm` in `apps/backend/src/lib/parser/llm/parser.ts` requests strict JSON Schema output, accepts fenced or surrounded JSON, and validates the result with the shared Zod schema before it reaches the UI. It sends one provider request with a timeout and does not retry or send repair requests.
- **LLM-only content:** on success, `parseCvText` in `apps/backend/src/lib/parser/index.ts` normalizes the model result and sanitizes contact fields and links, returning method `groq` without merging rule-parsed record content. The sanitizer can drop placeholder or ungrounded contact details and links, and can recover a printed name from the CV.
- **Safe fallback:** when the provider fails or no key is configured, `parseCvText` returns the rules parser result (`rules-fallback` with a visible warning on failure, or `rules` offline) and flags sections for review.
- **Regression coverage:** `apps/backend/tests/unit/llm-parser.test.ts` covers schema/JSON rejection, the flat-list prompt/schema guard, one-request behavior on provider/network/timeout failures, the no-merge orchestration result, and the rules fallback; `apps/backend/tests/integration/parse-route.test.ts` covers both paths through `POST /api/parse`.

## Notes and limits

This disclosure covers the AI tools used for the project as a whole. If a later run captures an exact field-level Groq diff, it can be appended without exposing personal data. Do not include API keys, raw CV text, or personal contact details here.
