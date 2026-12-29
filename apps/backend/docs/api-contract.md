# CV Parse API Contract

The Express API and Next.js frontend are separate workspaces. Their runtime JSON contract comes from Zod schemas in `@cv/contracts`; the frontend validates responses at runtime too.

Browser origins are restricted by the comma-separated `FRONTEND_URLS` environment variable. Entries are exact HTTP(S) origins, with no wildcard. Requests with no `Origin` header remain available for local tooling and health probes; requests with an unlisted origin receive `403 ORIGIN_NOT_ALLOWED`.

## `POST /api/parse`

- Request: `multipart/form-data` with exactly one `file` part and no extra fields or files; extra multipart parts return `400 INVALID_UPLOAD`.
- Accepted: PDF up to 5 MiB, no more than 20 pages, and at most 60,000 extracted text characters.
- Success status: `200`.
- Rate limit: 20 parse requests per IP in 15 minutes. The limiter is in-memory per backend instance; `TRUST_PROXY_HOPS` controls how client IPs are read behind a proxy (local default `0`, Render auto-detects `1`, explicit config wins).
- Optional access gate: set `API_ACCESS_TOKEN` on the backend to require `X-API-Token` or `Authorization: Bearer <token>` on this route. Leave it empty to keep local/offline/test mode frictionless. `GET /health` stays public. The matching frontend `NEXT_PUBLIC_API_ACCESS_TOKEN` is visible in the browser, so treat this as a lightweight gate, not real authentication.

The success envelope is `ParseSuccessEnvelopeSchema` from `@cv/contracts`. Its `data` is a `CvDocument`: editable CV content plus parse metadata (`method`, warnings, section review flags, timestamp, and page count). `method` is one of `groq` (validated LLM output returned without merging rules), `rules` (offline parser), or `rules-fallback` (offline parser used after an LLM failure). The provider's `ParsedCvSchema` is separate and intentionally contains no client IDs. Successful LLM output may include a warning and section review flags when extracted non-contact text cannot be verified against the source CV; invalid contact/project URLs are dropped rather than shown as raw invalid values.

The document content has `contact`, `summary`, `experience[]`, `education[]`, `skills[]`, `projects[]`, and `additionalSections[]`. Contact links use `{ id, label, url }`; education details and project technologies are arrays. Experience, education, projects, and additional sections carry stable editor IDs. Every user-visible content field is editable and the PDF export reads this same document state.

Errors use `ApiErrorEnvelopeSchema`:

```json
{ "error": { "code": "SCANNED_PDF", "message": "No selectable text was found. Please upload a text-based PDF." } }
```

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `MISSING_FILE` | No file was uploaded. |
| 400 | `INVALID_FILE_TYPE` | File name or MIME type is not accepted. |
| 400 | `INVALID_PDF_CONTENT` | The file does not contain a `%PDF-` signature. |
| 400 | `INVALID_UPLOAD` | Multipart upload could not be processed. |
| 413 | `FILE_TOO_LARGE` | More than 5 MiB. |
| 422 | `CORRUPT_PDF` | PDF could not be read. |
| 422 | `ENCRYPTED_PDF` | PDF is password-protected. |
| 422 | `SCANNED_PDF` | No selectable text was found. |
| 422 | `TOO_MANY_PAGES` | More than 20 pages. |
| 422 | `TEXT_TOO_LONG` | More than 60,000 extracted characters. |
| 401 | `UNAUTHORIZED` | Missing or invalid token while `API_ACCESS_TOKEN` is configured. |
| 429 | `RATE_LIMITED` | Client exceeded the request limit. |
| 500 | `INTERNAL_ERROR` | Unexpected server error. |

All API responses include baseline security headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`) and `Cache-Control: no-store`; Express's `X-Powered-By` header is disabled. Fallback and unhandled-error logs are structured single-line JSON with safe metadata only (event name, failure code, duration, method, path, status); they never include CV text, prompts, provider response bodies, or secrets.

## `GET /health`

Returns `{ "status": "ok" }` with status `200` when Express is ready. Playwright waits for this route before running the browser flow.

The frontend may call this route on initial load to wake a Render Free instance. It records a successful warm-up in `sessionStorage` for ten minutes and does not make a failed health request block CV parsing.
