# AI Usage

## Tools and scope

- **Tool name:** AI coding assistants — one general label because no fixed tool was used; different assistants were used interchangeably.
- **AI-assisted parts:** the full implementation — workspace/tooling configuration, shared CV/API contracts, PDF upload validation and extraction, rule-based and Groq parsers, Express API, Next.js editor, Vietnamese-safe PDF export, unit/integration/E2E tests, CI configuration, and documentation.
- **Human role:** set requirements and direction, reviewed and approved generated changes, and is responsible for the final submission. Per-file or per-tool attribution was not tracked.

## Example: AI output rejected/fixed

After the AI generated the initial project, I wrote tests, collected test data, and found that the AI's model did not perform well. I stepped in, researched alternatives online, and re-implemented a new model with a simpler, cleaner approach.

Concretely, the parser was simplified to an LLM-only path with a rules fallback. See commits `3af7ef8` and `4d4200c`, and the 36-CV benchmark under Verification.

## Verification

- Tests stub Groq `fetch` responses; CI needs no live key and makes no provider calls.
- Fixture PDFs are fictional/anonymized and cover English, Vietnamese, two-column layout, image-only scans, and password-protected PDFs. Exported PDF was visually checked for Vietnamese text. Playwright checks overflow at 360 px (long email/URL) and 1440 px. Field-by-field review against VietMentor's private CV samples is still pending.
- Local checks on `experiment/parser-llm-only` (2026-12-27): `lint`, `typecheck`, `build`, `test:unit` (81 backend tests in 8 files; 52 frontend tests in 9 files), `test:integration` (22 tests in 3 files), and `test:e2e` all passed. Integration tests cover CORS, PDF error mapping, two-column fixture, Vietnamese filenames, rate limit, and fallback with a failing stubbed provider. Playwright uses a separate Next build directory.
- PDF layout uses prominent/bold font metadata as heading hints; a unit test verifies a styled title-case heading is kept as an additional section.
- 36-CV local benchmark (2026-12-27, real Groq key, `openai/gpt-oss-120b`): 33 HTTP 200 (32 `groq`, 1 `rules-fallback` due to the 8,000 tokens/minute limit), 2 `422 TOO_MANY_PAGES`, 1 `413 FILE_TOO_LARGE` (7.58 MB). First pass had 6 `json_validate_failed` results from nested arrays in `additionalSections[].items`; fixed prompt/schema wording to flat string arrays, re-ran those 6 CVs and all returned `groq`. No retry or output-repair logic was added.
  - A gitignored local harness paced requests via Groq reset headers; product code still sends one request per parse with no delay or retry. 35 paced calls logged: 28 successes (median 2.33 s, p90 3.84 s, max 4.34 s; 99,918 tokens), 6 old schema failures, 1 token-limit failure. The 4 earliest `groq` successes came from an unpaced batch and are not in the log.
  - Source-grounding checks on the final 33: 25/25 emails and 23/23 phones matched source text; 28/33 names matched. Known name issues: 3 placeholder templates empty; `uga-engineering-resume` empty despite a name in source; `vn-congvu-marketing.html` misread `VŨ NGỌC CÔNG` as `VŨNG CÔNG`; two templates picked headings (`SELECTED EXHIBITIONS`, `PROFESSIONAL AFFILIATIONS`). Manual review/cleanup still needed.
  - No new 10-point quality scores were assigned; the older 7.35/10 is not reused. Details stay in the gitignored `public-cv-benchmark/` folder; no benchmark tooling or extra CV data is committed.
- Earlier checks before the LLM-only branch: 12 local Vietnamese CVs without a Groq key returned HTTP 200 with `rules` (API behavior check only, not accuracy); a live smoke upload of `sample-cv-en.pdf` returned HTTP 200 with `groq+rules` (merge path later removed, no field-level diff kept); an earlier Groq run got 12/12 HTTP 200 (3 `groq+rules`, 9 `rules-fallback` from `rate_limit`); and `node dist/server.js` with Groq disabled returned HTTP 200 on `/health` and a fixture parse using offline rules.

## Product runtime handling of model output

This is the product's built-in handling of LLM output, separate from the AI-code review example above.

- **Validation:** `parseCvWithLlm` (`apps/backend/src/lib/parser/llm/parser.ts`) requests strict JSON Schema output, accepts fenced or surrounded JSON, and validates with the shared Zod schema before the UI. It sends one request with a timeout and does not retry or send repair requests.
- **LLM-only content:** on success, `parseCvText` (`apps/backend/src/lib/parser/index.ts`) normalizes and sanitizes contact fields and links, returning `groq` without merging rule-parsed content. The sanitizer can drop placeholder or ungrounded contact details/links and can recover a printed name from the CV.
- **Safe fallback:** if the provider fails or no key is configured, `parseCvText` returns the rules result (`rules-fallback` with a visible warning on failure, or `rules` offline) and flags sections for review.
- **Regression coverage:** `apps/backend/tests/unit/llm-parser.test.ts` covers schema/JSON rejection, the flat-list prompt/schema guard, one-request behavior on provider/network/timeout failures, the no-merge orchestration result, and rules fallback; `apps/backend/tests/integration/parse-route.test.ts` covers both paths through `POST /api/parse`.

## Notes and limits

This disclosure covers the AI tools used for the project as a whole. If a later run captures an exact field-level Groq diff, it can be appended without exposing personal data. Never include API keys, raw CV text, or personal contact details here.
