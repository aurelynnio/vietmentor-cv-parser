# Ghi chú rà soát & kế hoạch sửa

- **Ngày rà soát:** 2026-12-27; hoàn thiện triển khai: 2026-12-28
- **Branch:** `experiment/parser-llm-only`, dựa trên `main` @ `c64509c`
- **Trạng thái:** đã triển khai Đợt 1 (1.1–1.6) + P2-1/P2-2/P2-6 (abort signal), gom tuning deterministic và kiểm thử trước khi commit
- **Nguồn yêu cầu:** email nhà tuyển dụng (Part A trong `spec.md`) là chuẩn; Part B của `spec.md` chỉ là đề xuất kỹ thuật nội bộ, không phải scope bắt buộc.
- **Định hướng:** LLM làm toàn bộ phần hiểu ngữ nghĩa (phân loại section + trích xuất cấu trúc); code deterministic làm PDF layout, validate, cứu contact dạng regex/annotation, cảnh báo dựa trên bằng chứng; rules parser chỉ còn là fallback khi không có key hoặc LLM lỗi.

---

## 1. Trạng thái nhánh hiện tại

Nhánh `experiment/parser-llm-only` đi trước `main` bởi 4 commit mã nguồn hướng LLM-only, các commit ghi chú rà soát, và commit triển khai parser dưới đây; không lệch nhánh:

| Commit | Nội dung |
|---|---|
| `3af7ef8` | Bỏ merge kết quả rules vào output LLM |
| `4d4200c` | Bỏ retry LLM, cập nhật tài liệu theo hướng LLM-only |
| `309876d` | Ghi lại kết quả benchmark 36 CV |
| `251f811` | Sửa prompt/schema cho list phẳng |

- Working tree sạch sau khi commit các thay đổi hiện tại; lint/typecheck/unit/integration/build/E2E đều pass.
- Preview endpoints từng chạy được: frontend `localhost:3000`, backend `localhost:3001/health`.
- Benchmark API tạm trên port `3102` đã dừng.

## 2. Kết quả benchmark hiện tại (36 CV)

| Chỉ số | Kết quả |
|---|---:|
| Tổng CV | 36 |
| HTTP 200 (đã parse) | 33 |
| `422 TOO_MANY_PAGES` | 2 |
| `413 FILE_TOO_LARGE` | 1 |
| Method `groq` (LLM-only, không gộp rules) | 32 / 33 |
| Method `rules-fallback` | 1 / 33 |
| Method `rules` (offline) | 0 |

### 3 CV bị từ chối trước khi gọi LLM

| CV | Lỗi | Lý do |
|---|---|---|
| `uci-arts-industry-samples` | `422 TOO_MANY_PAGES` | 32 trang, vượt giới hạn 20 trang |
| `vus-15-cv-samples` | `422 TOO_MANY_PAGES` | 44 trang, vượt giới hạn 20 trang |
| `vn-hwngphan-fullstack.html` | `413 FILE_TOO_LARGE` | 7,58 MB, vượt giới hạn 5 MiB |

### CV `rules-fallback` còn lại

- `vn-thanhtinle-ba.html`: request dùng **8.763 token**, vượt hạn mức **8.000 token/phút** của Groq free tier → HTTP 413 từ Groq → rơi vào rules fallback. Đây là giới hạn hạ tầng, không phải lỗi schema/parser.

### Chất lượng trích xuất

- **Email:** 25/25 trường hợp có email đều khớp nguồn (grounding tự động).
- **Phone:** 23/23 trường hợp có phone đều khớp nguồn.
- **Tên:** 29/33 CV có `fullName` không rỗng; **28/33** dòng tên có đủ token trong văn bản nguồn theo kiểm tra tự động. Tuy nhiên grounding token chưa bắt được lỗi ngữ nghĩa:
  - **4 CV rỗng tên:** 3 CV template placeholder (`uci-resume-template-01`, `uci-resume-template-02`, `uga-basic-resume`) + `uga-engineering-resume` (nguồn có tên nhưng kết quả rỗng).
  - **2 CV lấy heading làm tên** (token vẫn có trong nguồn nên grounding không báo): `uga-art-cv` → `"SELECTED EXHIBITIONS"`, `uga-cv` → `"PROFESSIONAL AFFILIATIONS"`.
  - **1 CV đọc nhầm tên tiếng Việt:** `vn-congvu-marketing.html` → `"VŨNG CÔNG"` thay vì `"VŨ NGỌC CÔNG"`.
- **Schema:** sau khi làm rõ ràng buộc flat-array trong prompt/schema, toàn bộ 6 CV từng lỗi `json_validate_failed` đã trả `groq` hợp lệ; tỷ lệ `groq` tăng từ 26/33 lên **32/33**, fallback giảm từ 7 còn **1**.
- **Không có retry/repair:** 1 request Groq cho mỗi lần parse.
- **Latency/token (log provider, 28 lượt thành công có ghi log):** median 2,33s; p90 3,84s; max 4,34s; tổng 99.918 token; trung bình 3.569 token/request; max 5.982 token. 4 lượt `groq` thành công ở đợt chạy đầu không có log token (tổng 32 = 28 có log + 4 không log).
- **Cảnh báo:** 20/33 CV có ít nhất 1 cảnh báo; tổng 29 cảnh báo, tối đa 3 cảnh báo/CV.
- **Lưu ý so sánh:** baseline cũ (`public-cv-benchmark/results-baseline-20261227-150443/summary.json`) dùng schema/code cũ: 35 HTTP 200, 32 LLM usable (8 full + 24 merged), 1 fallback, mean 7,35/10, 186 warnings → không phải A/B công bằng.
- Báo cáo đầy đủ (gitignored): `public-cv-benchmark/BAO-CAO-LLM-ONLY-20261227.md`.

## 3. Luồng parse hiện tại (as-is)

1. **Upload & validate file** — `UploadPanel` → `POST /api/parse`; backend kiểm tra metadata file, magic bytes PDF, giới hạn 5 MB.
2. **Đọc PDF** — `apps/backend/src/lib/pdf/extract.ts`:
   - `getDocumentProxy` với `maxImageSize = 16_777_216` pixel.
   - `numPages > 20` → `TOO_MANY_PAGES`.
   - `extractTextItems` + `extractLinkItems` song song.
   - Mỗi trang: `findColumnGutter()` phát hiện cột theo biểu đồ occupancy, `groupLines()` gom text item thành dòng rồi nối theo khoảng cách ngang (run sát nhau không chèn cách), `getVisualHeadingHints()` đoán heading theo font size/bold. Văn bản đi qua `stripUiJunk()` lọc ký hiệu UI trước khi trả về.
   - Ghép text các trang, chuẩn hoá NFC; `> 60.000` ký tự → `TEXT_TOO_LONG`.
   - Phát hiện PDF scan/ảnh hoặc không có text → `SCANNED_PDF`; cảnh báo trang scan/ít text.
   - Link annotation chỉ lấy ở trang 1, vùng 40% trên cùng (`y + height >= pageHeight * 0.6`).
3. **Parse** — `apps/backend/src/lib/parser/index.ts`, hàm `parseCvText()`:
   - **Luôn chạy `parseCvWithRules(text, visualHeadingHints)` trước**, rồi gắn thêm `annotatedLinks` vào rules.
   - Không có `GROQ_API_KEY` → trả kết quả `rules`.
   - Có key → gọi `parseCvWithLlm(text, config, { signal })` **1 lần**; lỗi/timeout/schema invalid → trả `rules` đã tính sẵn với method `rules-fallback`.
   - Thành công → `normalizeLlmContent()` → `sanitizeLlmContent(parsed, text, annotatedLinks)` → trả method `groq`.
4. **Validate & cảnh báo** — `finish()`:
   - `validateCvContentSemantics(content, 'parse')` sinh semantic warnings theo section.
   - `createSectionReview()` dùng `detectExplicitSections(text)` + `detectExplicitAdditional(text)` (đều gọi `classifyHeading()` với alias/keyword cứng) để tạo cảnh báo “có heading nhưng không có nội dung”; cộng thêm cảnh báo section rỗng, semantic warnings, và cảnh báo fallback.
5. **Frontend** — review flags, editor 6 section, `localStorage` persistence có migration `groq+rules` → `groq`, export PDF một cột với font Noto Sans tĩnh.

## 4. Đánh giá theo tầng

| Tầng | Hiện trạng | Điểm tốt | Hạn chế chính |
|---|---|---|---|
| **1. Đọc PDF + layout** | `unpdf` + tái dựng dòng/cột bằng khoảng trắng dọc, nối run theo khoảng cách ngang, lọc ký hiệu UI, gợi ý heading theo font | Xử lý CV 2 cột, giữ tiếng Việt NFC, phát hiện scan/mã hoá/lỗi, giới hạn trang/ký tự/pixel, hết dính chữ `Nguy ễn` | Gutter detection vẫn heuristic với sidebar hẹp (occupancy nhiễu, đã đo ở P2-2); visual hints chưa truyền cho LLM; không OCR (đúng phạm vi); link chỉ trang 1 vùng 40% trên |
| **2. Phân loại section** | LLM quyết định section khi thành công; rules chỉ fallback nội dung | Đúng hướng ngữ nghĩa, không còn merge record rules | `parseCvText()` vẫn chạy rules trước khi gọi LLM; review flags vẫn phụ thuộc heading cứng; chưa kiểm tra coverage |
| **3. Trích xuất có cấu trúc** | Groq strict JSON Schema + Zod `ParsedCvSchema` + normalize | Schema rõ, field bắt buộc, `null`/`[]` nhất quán, flat-array ổn định, không retry/repair | Chưa có grounding cho experience/education/summary; LLM bỏ sót nội dung không được cảnh báo tương ứng; prompt chưa có coverage checklist rõ |
| **4. Chuẩn hoá + hậu kiểm** | Normalize làm sạch list, sanitize contact, semantic validation, review UI | Email/phone/URL/ngày được validate; ngày có warning parse-time + inline error edit-time; cảnh báo fallback rõ | Sanitizer chỉ loại bỏ chứ không khôi phục email/phone/link khi LLM bỏ sót; tên dễ lấy heading/đọc nhầm; `parseDate` chỉ hỗ trợ format phổ biến (có thể cảnh báo nhầm với CV mẫu) |

## 5. Vấn đề chi tiết theo ưu tiên

### P1 — Chất lượng trích xuất (nên sửa trước khi merge)

> **Trạng thái:** đã triển khai Đợt 1 (1.1–1.5) trên nhánh hiện tại; lint/typecheck/unit/integration/build đều pass. Ghi chú dưới đây mô tả hiện trạng **trước khi sửa**, giữ làm bằng chứng.

#### P1-1. Tên người dùng heuristic còn sai

- **Hiện trạng:**
  - `sanitizeLlmContent()` (`apps/backend/src/lib/parser/fallback/sanitize.ts`) chỉ kiểm tra `fullName` bằng `looksLikePersonName()` (1–6 từ, ký tự chữ) nên heading viết hoa như `SELECTED EXHIBITIONS` vẫn qua.
  - **Đã sửa thêm (2026-12-27):** thay bảng placeholder tĩnh (`PLACEHOLDER_VALUES` ~30 từ) bằng **quy tắc động** trong `fallback/placeholders.ts` — regex hình dạng (`[...]`/`{{...}}`/`<...>`, `your/candidate/first name`, `enter/type/insert …`, nhãn giá trị mẫu Anh/việt) áp trên chuỗi đã fold bỏ dấu, nên phủ template lạ hơn và không phụ thuộc đoán trước từng từ. `contact-recovery.ts`/`contact.ts` giữ nguyên lời gọi vì quy tắc mới tương thích.
  - Nếu `fullName` rỗng/không hợp lệ → gọi `findLikelyPersonName(rawText)`.
  - `findLikelyPersonName()` (`fallback/sections.ts`) **bỏ qua điều kiện `classification.kind === 'unknown'`** (chỉ skip `section`/`skipped`), nên dòng heading không nhận diện được vẫn có thể thành tên; đồng thời nhận cả dòng uppercase ≤ 5 từ bất kể đó là heading.
  - Không kiểm tra tên có khớp token trong nguồn hay không → `VŨNG CÔNG` được giữ.
  - Test `sections.test.ts` đang khoá hành vi "find person name even when line classified as unknown heading".
- **Bằng chứng benchmark:** `uga-art-cv` → `SELECTED EXHIBITIONS`; `uga-cv` → `PROFESSIONAL AFFILIATIONS`; `vn-congvu-marketing.html` → `VŨNG CÔNG`; `uga-engineering-resume` rỗng tên dù nguồn có tên.
- **Hướng sửa:**
  1. Tên LLM trả về chỉ được giữ nếu: không rỗng, không placeholder, `looksLikePersonName`, **không trùng/nằm trong danh sách heading** (visual hints, heading đã biết, hoặc dòng uppercase/all-caps trùng heading), và token của tên khớp nguồn (sau khi fold dấu/chuẩn hoá khoảng trắng).
  2. Nếu tên LLM không hợp lệ → tìm candidate trong phần đầu CV nhưng loại mọi heading/placeholder/role keyword; ưu tiên dòng title-case gần đầu; bỏ hành vi nhận `unknown` heading như tên.
  3. Không suy tên từ dòng chứa cả địa chỉ (`isLocationDerivedName` giữ nguyên logic thay thế).
  4. Thêm unit test cho 4 ca trên + ca tên có dấu tiếng Việt hợp lệ.
- **Tiêu chí nghiệm thu:** các ca `uga-art-cv`, `uga-cv` không còn trả heading làm tên; `uga-engineering-resume` lấy được tên từ nguồn; `vn-congvu-marketing.html` không còn `VŨNG CÔNG` (ưu tiên tên đúng nếu tìm được candidate tin cậy, nếu không để rỗng + review flag thay vì tên sai).

#### P1-2. Chưa khôi phục contact deterministic khi LLM bỏ sót

- **Hiện trạng:**
  - `sanitizeLlmContent()` set `email = ''` nếu trống/sai/không có trong nguồn; tương tự phone; không tìm lại từ text gốc.
  - `annotatedLinks` được truyền vào sanitizer nhưng chỉ dùng để giữ link LLM đã trả (`zoneLinks.includes(link.url)`), không bổ sung link LLM quên.
  - Test đang khoá hành vi "xoá contact": `llm-parser.test.ts` kỳ vọng email/phone rỗng khi mock LLM trả `null`; `parse-route.test.ts` (integration) kỳ vọng `phone === ''` khi LLM trả `phone: null`, dù file mẫu có phone.
- **Hướng sửa:**
  1. Tách module/hàm deterministic `recoverContactFromSource(rawText, annotatedLinks)` (ví dụ `apps/backend/src/lib/parser/contact-recovery.ts` hoặc trong `fallback/contact.ts`):
     - **Email:** regex email hợp lệ, ưu tiên trong `extractContactZone(rawText)`; validate bằng `isValidEmail`; dedupe.
     - **Phone:** các chuỗi số trong contact zone, chuẩn hoá digits 9–15, ưu tiên mẫu có dấu `+84`/`0`/dấu cách/gạch nối.
     - **Links:** hợp nhất `annotatedLinks` + URL regex (`https?://`, `www.`, `linkedin.com/in/...`, `github.com/...`) trong contact zone; lọc URL hợp lệ, dedupe, gán label LinkedIn/GitHub/Website.
  2. Chỉ cứu **contact** (email/phone/links); **không** lấy experience/education/skills/projects từ rules.
  3. Thứ tự ưu tiên: giá trị LLM hợp lệ và grounded → giữ; nếu thiếu/sai → giá trị recovered deterministic.
  4. Cập nhật test `parse-route.test.ts` sang kỳ vọng email/phone được cứu; thêm unit test cho trường hợp LLM trả `null`/sai.
- **Tiêu chí nghiệm thu:** mock LLM trả contact rỗng nhưng text có email/phone/link → output vẫn có đúng dữ liệu nguồn; contact LLM bịa (không có trong nguồn) bị thay bằng dữ liệu grounded hoặc rỗng.

#### P1-3. Review flags phụ thuộc heading cứng, chưa có coverage check, chạy rules thừa

- **Hiện trạng:**
  - `parseCvText()` gọi `parseCvWithRules()` trước khi gọi LLM; khi LLM thành công, kết quả rules bị bỏ hoàn toàn → tốn CPU vô ích.
  - `createSectionReview()` dùng `detectExplicitSections()` / `detectExplicitAdditional()` — heuristic alias heading cứng. Heading lạ (ví dụ “Những dự án tôi tâm đắc”) có thể không được cảnh báo; một dòng uppercase trong body có thể làm `hasAdditionalHeading = true` và sinh cảnh báo nhiễu.
  - Chưa có cảnh báo khi LLM bỏ sót nội dung so với văn bản gốc.
- **Hướng sửa:**
  1. `parseCvText()`: chỉ chạy `parseCvWithRules()` khi không có LLM config hoặc khi LLM thất bại (fallback). Trước LLM chỉ trích contact hints deterministic (P1-2) nếu cần.
  2. Review flags không dùng heading aliases cứng để quyết định với kết quả LLM; dựa trên:
     - section rỗng,
     - semantic validation warnings,
     - grounding failures (tên/contact không khớp nguồn),
     - coverage check,
     - fallback flag.
  3. Coverage check cơ bản (chỉ cảnh báo, không tự sửa):
     - Chuẩn hoá token (NFC, lowercase, bỏ dấu câu) của text gốc và text output (`JSON.stringify(content)` đã bỏ meta).
     - Bỏ qua dòng quá ngắn/heading/contact; với các dòng nội dung dài (ví dụ ≥ 40 ký tự hoặc ≥ 6 token), tính tỷ lệ token xuất hiện trong output.
     - Nếu nhiều dòng quan trọng không xuất hiện (ngưỡng cấu hình, ví dụ > 30% token nội dung thiếu) → thêm warning “Some content from the original CV may not have been extracted. Please review.” và/hoặc review flag chung.
  4. Test: heading lạ vẫn không bị bỏ qua bởi review logic; dòng uppercase trong body không tạo cảnh báo giả; mock LLM bỏ 1 section → có cảnh báo coverage.
- **Tiêu chí nghiệm thu:** LLM thành công không chạy rules parser; không còn test phụ thuộc `detectExplicitSections` cho LLM path; coverage warning xuất hiện khi output thiếu nội dung nguồn.

### P2 — Tầng PDF & vận hành

> **Trạng thái:** P2-1 đã sửa (nối run theo khoảng cách ngang) + thêm lọc ký hiệu UI (`stripUiJunk`); P2-2 điều tra xong với bằng chứng occupancy, giữ heuristic + test khóa hành vi (xem ghi chú dưới).

#### P2-1. Ghép text item bằng `.join(' ')` — ĐÃ SỬA (module segmenting.ts)

- **Vị trí:** `groupLines()` trong `apps/backend/src/lib/pdf/extract.ts` + module mới `apps/backend/src/lib/pdf/segmenting.ts`.
- **Vấn đề:** mọi text item trên cùng dòng bị nối bằng dấu cách, kể cả khi PDF tách chữ thành nhiều run sát nhau (ví dụ `Nguy` + `ễn` → `Nguy ễn`), làm hỏng tên, email, URL, heading.
- **Đã sửa — 3 lớp tín hiệu, theo thứ tự ưu tiên:**
  1. **Ranh giới tường minh từ PDF** (quan trọng nhất, phát hiện qua audit): nhiều PDF (đặc biệt HTML→PDF) mã hoá space thành **text item riêng** (`str: " "`, đo được 521 item trong `vn-thanhtinle-ba`, 100 trong `vn-vhnam`, 71 trong `vn-congvu`...) hoặc space đầu/cuối trong str. Code cũ **vứt bỏ** các item này khiến segmenter phải suy đoán hình học. Nay `isSpace`/`edgeSpace` đi thẳng vào `segmentLine` → luôn là ranh giới từ, thắng mọi suy đoán.
  2. **Chính tả tiếng Việt**: ký tự đơn mang dấu (`ế`, `đ`, `ă`…) chỉ dính khi gap chưa đạt mức space thật; space thật → tôn trọng hình học (ca `hình` + `ả` = "hình ảnh").
  3. **Hình học typography + guard**: `gNorm = gap / (0.28 · fontSize)`; zone `JOIN_GADJ = 0.4`, `SPACE_GADJ = 0.65`. Ngưỡng **đo trên corpus**: glyph-split có gNorm ≈ 0.00, ranh giới từ thật có gNorm ≥ 0.82 (space font thật ≈ 0.23–0.28em) — ngưỡng đặt trong khoảng trống, nghiêng về tách bảo thủ. Guard: email/URL/phone chỉ dính khi gNorm < 0.15; số/ngày ↔ chữ < 0.3.
- **Regression đã phát hiện và sửa trong quá trình làm:**
  - Adaptive median-of-line → join nhầm trên dòng justified → bỏ.
  - Rule chính tả nguyên bản join hết ký tự dấu Việt → `hìnhảnh` → sửa thành "chỉ dính khi không phải space thật".
  - Threshold 0.55/0.9 quá rộng với font space 0.23em (`phục vụ272`, `cơhội`, `Kỹnăng`...) → calibration 0.4/0.65.
  - Mất tín hiệu space item → thêm `isSpace`/`edgeSpace` (fix triệt để `Dựán`, `Hệthống`, `Tựnhiên`...).
- **Audit toàn bộ 9 `vn-*.pdf` + 12 CV local (ground-truth generator):** sau fix, không còn từ tiếng Việt bị fuse do segmentation (`dự án`, `hệ thống`, `kỹ năng`, `tự nhiên`, `cơ hội`, `phục vụ 272`... đều đúng); `thiết kế`, `VŨ NGỌC CÔNG`, `MISA PLUS 8/2023 - 5/2024`, `hình ảnh`, `– Đại học FPT` đúng; 0 dòng junk UI. Eval corpus: recovery 1.0000, CER 0.6206, bndF1 0.2658 (không đổi so sánh baseline — corpus local vẽ text nguyên khối).
- **Test:** `segmenting.test.ts` (25 unit test) + `pdf-segmenting.test.ts` (8 test PDF tổng hợp với font Noto embed) + `pdf-extract.test.ts` hiện có.
- **Eval harness:** `scripts/eval-text-quality.ts` + `tests/helpers/word-metrics.ts` — CER, word boundary P/R/F1, Exact Line Match, content recovery trên 12 CV ground-truth.
- **Cờ mơ hồ → warning:** `segmentLine()` trả `lowConfidence` (có biên quyết định không chắc chắn: vùng [0.4, 0.65) hoặc token-fuse conf 0.55/0.55); `extract.ts` đếm dòng mơ hồ và push `SEGMENTATION_WARNING` vào `meta.warnings` — nhất quán nguyên tắc "code chỉ cảnh báo, không tự sửa". Wiring test: `pdf-extract-warning.test.ts` (mock segmentLine, vì pdf.js tự gộp/chen space trước segmenter nên không tạo được biên mơ hồ tin cậy bằng PDF tổng hợp — đã probe xác nhận).
- **Dọn dead code kèm theo:** `RulesParseResult` rút còn `{ content }` (bỏ `warnings` luôn rỗng + `hasSummaryHeading` không ai đọc); xóa alias `llmCvContentSchema` trong `llm/schema.ts`.
- **Giới hạn còn lại (đã xác nhận không phải do segmentation):**
  - `Featured ProjectsHuynh Long Ho` (vn-hlongho): fuse có từ trước trong output cũ — artifact thiết kế HTML→PDF (phần tử chồng lấn), không có space item cũng không gap.
  - Chuỗi dính ngay trong **một** text item của PDF (ví dụ `2D, 3D - Media 47`) — cần OCR/tái tạo font, ngoài phạm vi.
  - Gộp dòng sidebar/nội dung ở CV 2 cột (gutter không dò được — xem P2-2).

#### P2-2. Gutter detection heuristic — GIỮ NGUYÊN, CÓ BẰNG CHỨNG

- **Điều tra (2026-12-27):** đo occupancy 100 bin của trang 1 `vn-le-cong-tien-php.pdf`: **không có bin nào rỗng** (longest empty run = 0), nên `findColumnGutter()` trả `null` một cách đúng. Nguyên nhân: các dòng nội dung dài (~190–270pt, dưới ngưỡng 50% chiều trang) trải qua vùng trống giữa sidebar và cột phải, phủ bin đó. Đây là layout 2 cột thật (sidebar contact + content) nhưng gutter không dò được vì occupancy nhiễu.
- **Quyết định:** không nới ngưỡng (`≥3 item/bên`) vì sẽ tách nhầm các dòng `role + date phải` (đã có test khóa hành vi chống hồi quy). Ghi nhận giới hạn: CV sidebar-hơi-hẹp có thể bị gộp dòng contact vào dòng nội dung; LLM path vẫn đọc được vì text giữ đúng thứ tự.
- **Test thêm:** `pdf-extract.test.ts` — CV một cột nhiều dòng ngắn không bị tách lane nhầm; role + date giữ một dòng; 2 cột thật tách đúng.

#### P2-1b. Lọc ký hiệu UI (thêm mới ngoài kế hoạch)

- **Vấn đề:** `vn-hlongho-salesforce.html.pdf` đưa vào text cả `☰`, `▹`, `✉`, `📞`, `💼`, `❤` (web CV render icon) — nhiễu cho LLM và bộ dò contact.
- **Đã sửa:** `stripUiJunk()` trong `extract.ts` — bỏ `\p{Extended_Pictographic}` + `☰ ▹ ▸`, giữ nguyên newline và mũi tên `→` (dùng trong nội dung thật). Áp dụng cho text và `visualHeadingHints`.
- **Bằng chứng:** sau sửa, không còn dòng nào chứa glyph UI trong output của `vn-hlongho-salesforce.html.pdf` (trước: 30+ dòng nhiễu).

#### P2-3. Visual heading hints chưa dùng cho LLM — HOÃN CÓ CHỦ ĐÍCH

- **Hiện trạng:** `extractPdfText()` trả `visualHeadingHints`; `parseCvText()` truyền vào `parseCvWithRules`; `parseCvWithLlm` không nhận.
- **Hướng sửa:** cân nhắc truyền danh sách hints dưới dạng metadata trong user prompt (ví dụ block “Visual heading hints (from PDF layout, not content): ...”) để LLM tham khảo, không trộn vào text chính và không bắt buộc. Cần test prompt không làm tăng đáng kể token và không ảnh hưởng schema.

#### P2-4. Link annotation chỉ lấy trang 1, vùng 40% trên

- **Vị trí:** `extractPdfText()` dùng `linkResult.links[0]` và lọc `y + height >= firstPageHeight * 0.6`.
- **Hướng sửa:** ghi rõ giới hạn trong tài liệu, hoặc mở rộng lấy toàn bộ link trang 1/đầu trang 2 nếu cần; nhưng tránh lấy link rác ở body/footer. Với phạm vi hiện tại, ghi chú + giữ filter là chấp nhận được.

#### P2-5. CORS & quota API công khai

- **Hiện trạng:** request không có `Origin` vẫn qua CORS; API `/api/parse` không auth; rate limit 20 request/15 phút/IP là in-memory theo process.
- **Rủi ro:** bị gọi trực tiếp để đốt quota Groq; restart nhiều process reset rate limit; deploy serverless có thể không share state.
- **Hướng sửa (cân nhắc):** chặn request không có `Origin` (hoặc chỉ cho phép khi có header nội bộ) nếu triển khai public; thêm lớp bảo vệ quota (ví dụ token bucket theo IP + process/Redis nếu có hạ tầng); ghi rõ giới hạn trong README.

#### P2-6. Abort signal & event loop

- **Hiện trạng:** controller parse tạo `AbortController` và truyền signal vào `parseCvText()` → LLM, nhưng `parse-cv.service.ts` gọi `extractPdfText(file.buffer)` **không truyền signal**; PDF extraction chạy trên event loop chính.
- **Đã sửa (2026-12-28):** `parseUploadedPdf()` truyền `signal` vào `extractPdfText()`; extraction kiểm tra `AbortSignal` trước/sau các bước và trước khi dựng từng trang, ném lỗi huỷ thay vì bọc thành `CORRUPT_PDF`. PDF extraction vẫn chạy trên event loop chính; worker thread là tối ưu tải cao chưa làm.

#### P2-7. Schema JSON tạo lại mỗi request

- **Vị trí:** `parseCvWithLlm()` gọi `z.toJSONSchema(ParsedCvSchema, { target: 'draft-7' })` mỗi lần gọi.
- **Hướng sửa:** tính một lần ở module scope (const `PARSED_CV_JSON_SCHEMA`) và tái sử dụng.

#### P2-8. Thông báo khi rơi vào fallback do giới hạn token

- **Hiện trạng:** CV lớn vượt 8.000 TPM của Groq free tier → `rules-fallback` với cảnh báo chung.
- **Hướng sửa:** giữ cảnh báo chung nhưng có thể bổ sung lý do trong log server (không log nội dung CV); UI đã hiển thị fallback warning. Không thêm retry/repair.

### P3 — Frontend / test nhỏ

- **P3-1 `EducationEditor`:** `event.target.value.split(/\r?\n/)` khi textarea rỗng tạo `['']`; nên `.filter((line) => line.trim().length > 0)` hoặc giữ semantics phù hợp với test.
- **P3-2 `AdditionalSectionsEditor`:** item dùng input một dòng, khó sửa nội dung nhiều dòng; cân nhắc textarea hoặc giữ nguyên nếu UI hiện tại đủ.
- **P3-3 Test coverage:** E2E mới có một luồng happy path offline; unit test chưa phủ hết reorder, inline validation, PDF export nhiều trang.
- **P3-4 Benchmark không nằm trong repo (gitignored):** không có regression check tự động trong CI; bù bằng unit test cho các lỗi đã gặp (tên, contact, PDF join, coverage).

## 6. Kiến trúc đích

```text
PDF
 → 1. Đọc file + dựng lại text/layout          (code, deterministic)
 → 2. LLM phân loại section + trích cấu trúc    (LLM, 1 request, strict schema)
 → 3. Validate + normalize + grounding          (code + Zod)
 → 4. Cứu contact deterministic                 (code + regex/PDF annotation)
 → 5. Kiểm tra độ phủ + tạo review flags        (code, không heading cứng)
 → Review UI → Edit → localStorage → Export PDF (giữ nguyên)
```

### Phân chia trách nhiệm

| Việc | Ai làm | Ghi chú |
|---|---|---|
| Đọc PDF, dựng dòng/cột, link annotation, visual hints | Code deterministic | `unpdf`, layout heuristics |
| Phân loại section, trích summary/experience/education/skills/projects/additionalSections | LLM | 1 request, strict JSON Schema |
| Validate cấu trúc | Zod | `ParsedCvSchema`, `CVContent` |
| Normalize nhẹ | Code | NFC, trim, bỏ item rỗng, `isCurrent` từ `Present`, giữ wording gốc |
| Grounding | Code | Chỉ cảnh báo/sửa contact deterministic; không thay record semantic bằng rules |
| Cứu contact (email, phone, link, tên nếu cần) | Code deterministic | Regex + contact zone + PDF annotation |
| Review flags | Code | Rỗng + semantic + grounding + coverage + fallback |
| Rules parser | Chỉ fallback | Khi thiếu key hoặc LLM lỗi/timeout/schema invalid |

### Defaults / tuning deterministic (trả lời câu hỏi “sao vẫn có biến đặt sẵn?”)

- **Phần ngữ nghĩa là dynamic:** khi LLM thành công, phân loại section và trích xuất cấu trúc do LLM quyết định; không dùng bảng heading của rules parser để quyết định section hay tạo review flag.
- **Phần deterministic vẫn cần ngưỡng số:** dựng lại layout PDF (khoảng trắng chuẩn, vùng gap mơ hồ), coverage warning và cửa sổ dò tên là các guardrail hình học/kiểm chứng, cần giá trị cố định để tái lập kết quả. Các mặc định được gom một chỗ tại `apps/backend/src/lib/tuning.ts`; `getParserTuning(env)` cho phép ghi đè `PARSER_WORD_SPACE_EM`, `PARSER_COVERAGE_GAP_RATIO`, `PARSER_COVERAGE_MIN_LINE_CHARS`, `PARSER_EARLY_NAME_LINES`.
- **Không còn biến global bị ghi đè theo request:** đã bỏ `applyParserTuning()` và các object mutable `SEGMENTATION_TUNING`/`COVERAGE_TUNING`/`NAME_TUNING`. Tuning được truyền tường minh qua tham số; `parseUploadedPdf()` đọc tuning trước khi gọi `extractPdfText()` nên env segmentation có hiệu lực ngay cho lần extract đó và không rò rỉ giữa các request/test.
- `DEFAULT_SEGMENTATION_TUNING` còn các tỷ lệ thuật toán cố định (`joinGap`, `spaceGap`, `tokenFuseGap`, `numberGuardGap`); đổi phải chạy lại test/eval segmentation. `placeholders.ts` nhận diện chữ mẫu bằng quy tắc hình dạng (regex) thay vì bảng ~30 từ cố định.

### Nguyên tắc prompt LLM (giữ nguyên, có thể bổ sung coverage)

- Một request duy nhất, strict JSON Schema, không retry/repair.
- Map mọi biến thể heading (Anh/Việt, heading sáng tạo) vào đúng `summary/experience/education/skills/projects`; heading lạ (chứng chỉ, giải thưởng, ngôn ngữ, xuất bản phẩm…) vào `additionalSections`.
- Không bỏ sót nội dung; giữ nguyên ngôn ngữ, dấu tiếng Việt, không viết lại.
- Mọi list là mảng phẳng toàn chuỗi; dùng `null`/`[]` cho dữ liệu vắng.
- Không đưa kết quả rules parser vào prompt.

## 7. Kế hoạch sửa theo đợt

### Đợt 1 — Chất lượng trích xuất (ưu tiên trước khi merge)

- [x] **1.1** Siết sanitizer tên: loại heading/placeholder, đối chiếu token nguồn, ưu tiên tên LLM hợp lệ; sửa `findLikelyPersonName()` không nhận `unknown` heading làm tên.
- [x] **1.2** Thêm `recoverContactFromSource()` (email, phone, links) từ contact zone + PDF annotation; dùng trong `parseCvText()`/`sanitizeLlmContent()`; không lấy record từ rules.
- [x] **1.3** `parseCvText()` chỉ chạy rules khi fallback; lấy contact hints deterministic mà không chạy full rules.
- [x] **1.4** Review flags: bỏ phụ thuộc heading cứng cho LLM path; thêm coverage warning + grounding cơ bản (chỉ cảnh báo).
- [x] **1.5** Cập nhật/thêm test: các ca tên sai benchmark, email/phone/link bị LLM bỏ sót, mock LLM trả `null`, review flags/coverage.
- [x] **1.6** Gom ngưỡng deterministic vào `lib/tuning.ts`, bỏ biến global mutable; truyền tuning tường minh vào parse/extraction; tài liệu hoá `PARSER_*` trong README và `.env.example`.
- **File dự kiến:** `apps/backend/src/lib/parser/index.ts`, `apps/backend/src/lib/parser/fallback/sanitize.ts`, `apps/backend/src/lib/parser/fallback/sections.ts` (hoặc module mới `apps/backend/src/lib/parser/contact-recovery.ts`), `apps/backend/tests/unit/*`, `apps/backend/tests/integration/parse-route.test.ts`.

### Đợt 2 — Tầng PDF

- [x] **2.1** Sửa `groupLines()` ghép text item theo khoảng cách ngang; thêm test PDF tách run. (kèm lọc ký hiệu UI `stripUiJunk`)
- [x] **2.2** Rà lại gutter detection; thêm test CV một cột nhiều dòng ngắn. (kết luận: giữ heuristic + test khóa hành vi, xem P2-2)
- [ ] **2.3** Cân nhắc truyền visual heading hints cho LLM dưới dạng metadata. (hoãn: giữ prompt/schema ổn định trong đợt này; hints vẫn được trích xuất và dùng cho rules fallback)
- **File dự kiến:** `apps/backend/src/lib/pdf/extract.ts`, `apps/backend/tests/unit/pdf-extract.test.ts`.

### Đợt 3 — Vận hành & hoàn thiện

- [x] **3.1** Truyền abort signal vào extraction (đã làm, xem P2-6). Chặn request không có `Origin` / thêm lớp quota: chưa làm, giữ CORS allowlist và rate limit hiện có.
- [ ] **3.2** Memoize JSON schema của `ParsedCvSchema`.
- [ ] **3.3** Sửa chi tiết nhỏ ở editor (`EducationEditor`, `AdditionalSectionsEditor`); bổ sung unit test/E2E còn thiếu.
- [x] **3.4** Cập nhật tài liệu: README, `apps/backend/.env.example`, `fix.md` (tuning, grounding, fallback).

## 8. Những thứ không nên làm

- Không quay lại `groq+rules` merge semantic records.
- Không thêm retry/repair LLM trong code sản phẩm.
- Không thêm LLM call thứ hai để kiểm tra lại (trừ khi sau này có ngân sách và yêu cầu cao hơn).
- Không cố OCR trong phạm vi hiện tại.
- Không dùng heading rules để quyết định section khi LLM thành công.
- Không tự động thay record ngữ nghĩa bằng kết quả rules parser.

## 9. Rủi ro, deploy & việc thủ công

- **Contract method:** `groq+rules` đã bị retire; frontend mới gặp backend cũ sẽ mismatch → deploy backend trước hoặc deploy đồng thời.
- **localStorage:** migration hiện chỉ xử lý draft cũ trong `apps/frontend/src/lib/storage/schema.ts`.
- **Free tier Groq:** 8.000 TPM; CV lớn có thể fallback. Không xoá/ẩn cảnh báo fallback.
- **Bảo mật:** không để lộ `GROQ_API_KEY` trong `apps/backend/.env` hoặc log; nếu key từng bị lộ thì xoay key.
- **Hạng mục nộp bài thủ công:** demo video, smoke check trên bản deploy, rà CV mẫu riêng tư.
- **Quyết định đã chốt trong đợt này:**
  1. Phạm vi cứu contact: contact zone (header + mục contact) và link annotation PDF; không quét toàn văn bản để tránh nhặt email/URL trong mô tả dự án.
  2. Visual heading hints: chưa truyền cho LLM trong đợt này (giữ prompt/schema ổn định); vẫn dùng cho rules fallback.
  3. Chặn request không có `Origin`: giữ nguyên CORS allowlist + rate limit hiện có, chưa thêm lớp quota mới.

## 10. Checklist xác minh sau khi sửa

- [x] `npm run lint`
- [x] `npm run typecheck`
- [x] `npm run test:unit`
- [x] `npm run test:integration`
- [x] `npm run build`
- [x] `npm run test:e2e`
- [ ] Chạy lại benchmark 36 CV (harness ngoài repo) và so sánh với baseline hiện tại
- [ ] Kiểm tra tên, contact grounding trên các ca lỗi đã ghi ở mục 2:
  - `uga-art-cv`, `uga-cv` không lấy heading làm tên
  - `uga-engineering-resume` có tên từ nguồn
  - `vn-congvu-marketing.html` không còn `VŨNG CÔNG`
  - email/phone/link được cứu khi LLM trả thiếu
- [ ] Xác nhận không tăng số CV `rules-fallback` ngoài ca vượt TPM
- [ ] Kiểm tra lại preview UI trên desktop và 360px
