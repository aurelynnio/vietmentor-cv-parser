# AI Usage

## Tools used

| Tool | Confirmed use |
| --- | --- |
| Codex (ChatGPT) | Helped inspect and refactor the shared CV contract, Express parsing flow, Next.js editor/persistence, tests, and project documentation in this work session. |

Add any other tools used during earlier project work if applicable; they are not confirmed in this session record.

## Verification

The Groq integration uses stubbed `fetch` responses in unit and API integration tests. No CI test needs a live key or makes a request to Groq.

The fixture PDFs contain fictional/anonymized sample details and cover English, Vietnamese, two-column layout, image-only scans, and password-protected PDFs. The exported PDF was rendered and visually checked for the required Vietnamese text. Playwright checks overflow at 360 px with a long email and URL, and at 1440 px. Field-by-field review against VietMentor's private CV samples remains to be done.

Final local verification run (2026-12-25):

- `npm run lint` — passed for frontend, backend, and contracts.
- `npm run typecheck` — passed for all three workspaces.
- `npm run test:unit` — passed: 72 backend tests and 44 frontend tests.
- `npm run test:integration` — passed: 23 backend integration tests, including CORS, PDF error mapping, the two-column fixture, Vietnamese filenames, and the rate limit. LLM calls were stubbed.
- `npm run build` — passed: Next.js production build, backend production bundle, and shared-package typecheck.
- `npm run test:e2e` — passed: one browser test covered sample upload, editing, persistence after reload, PDF download, long email/URL fields, and overflow checks at 360 px and 1440 px. Playwright uses a separate Next build directory so it can run while the normal development server is open.
- Production-like API smoke check — started `node dist/server.js` with Groq disabled on a separate local port; `/health` and a fixture PDF parse both returned HTTP 200. The parser used offline rules. No API key or CV text was logged.
- Twelve local Vietnamese industry CV samples were submitted to a separate local API process with no Groq key. All returned HTTP 200 using `rules`, with two experience entries, one education entry, four skill groups, zero or one project, no additional sections, and no warnings. This checks API behavior and broad extraction counts; it is not a field-by-field accuracy score.
- A second run used the configured Groq API without exposing the key or CV contents in logs. All twelve requests returned HTTP 200; three used `groq+rules`, while nine hit Groq `rate_limit` and returned `rules-fallback` with a review warning. This confirms the fallback path under provider limits, not extraction accuracy. The local benchmark files and generator are ignored at the root and were not copied into this report.
- A later live smoke check uploaded the anonymized `sample-cv-en.pdf` to the local API. It returned HTTP 200 with parser method `groq+rules` and the partial-extraction review warning. The merge changed the model result, but the service deliberately does not retain the pre-merge model output or field-level diff, so this report does not claim which individual field changed.
- PDF layout also carries prominent/bold font metadata as conservative heading hints; the unit suite verifies that a styled title-case heading is preserved as an additional section.

## Real corrected model output

- **CV fixture:** anonymized `sample-cv-en.pdf`.
- **Observed output:** the local API returned `groq+rules` and the standard partial-extraction warning. The mode is selected when deterministic merge changes the sanitized Groq result.
- **How it was detected:** `parseCvText` compares the sanitized model content with the content after the rule-based merge. It does not log CV content or raw model output.
- **Correction:** deterministic extraction merged details the rules could identify into the model result. The exact changed field was not retained, so no field-level output is quoted or inferred here.
- **Regression coverage:** `apps/backend/tests/unit/llm-parser.test.ts` — `merges deterministic contact and missing sections into valid Groq content` (stubbed provider response).

## Before submission

Add any other AI tools used if applicable. If a later run captures an exact field-level diff, append it without exposing personal data. Do not include API keys, raw CV text, or personal contact details.
