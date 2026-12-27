# Ghi chú rà soát & kế hoạch sửa

- **Ngày rà soát:** 2026-12-27
- **Branch:** `experiment/parser-llm-only` @ `251f811`
- **Nền:** `main` @ `c64509c` (branch đi trước `main` 4 commit, không lệch nhánh)
- **Trạng thái:** chỉ ghi chú, **chưa sửa mã nguồn**
- **Định hướng:** LLM làm toàn bộ phần hiểu ngữ nghĩa (phân loại section + trích xuất cấu trúc); code deterministic làm PDF layout, validate, cứu contact dạng regex/annotation, cảnh báo dựa trên bằng chứng; rules parser chỉ còn là fallback khi không có key hoặc LLM lỗi.

---

## 1. Kết quả benchmark hiện tại (36 CV)

| Chỉ số | Kết quả |
|---|---:|
| HTTP 200 (đã parse) | 33 |
| `422 TOO_MANY_PAGES` | 2 |
| `413 FILE_TOO_LARGE` | 1 |
| Method `groq` (LLM-only, không gộp rules) | 32 / 33 |
| Method `rules-fallback` | 1 / 33 |
| Method `rules` (offline) | 0 |

- CV bị từ chối trước khi gọi LLM:
  - `uci-arts-industry-samples`: 32 trang (> 20 trang)
  - `vus-15-cv-samples`: 44 trang (> 20 trang)
  - `vn-hwngphan-fullstack.html`: 7,58 MB (> 5 MiB)
- CV `rules-fallback` còn lại: `vn-thanhtinle-ba.html` — request 8.763 token vượt hạn mức 8.000 TPM của Groq free tier (không phải lỗi schema/parser).
- Grounding contact: email 25/25, phone 23/23 đúng nguồn.
- Tên: 29/33 CV có tên, còn các lỗi:
  - 3 CV template placeholder không có tên.
  - `uga-engineering-resume`: rỗng tên dù nguồn có tên.
  - `vn-congvu-marketing.html`: đọc nhầm `VŨ NGỌC CÔNG` → `VŨNG CÔNG`.
  - `uga-art-cv`: lấy heading `SELECTED EXHIBITIONS` làm tên.
  - `uga-cv`: lấy heading `PROFESSIONAL AFFILIATIONS` làm tên.
- Lưu ý: prompt/schema flat-array đã xử lý 6/6 lỗi `json_validate_failed` trước đó, không thêm retry/repair.
- Báo cáo chi tiết (gitignored): `public-cv-benchmark/BAO-CAO-LLM-ONLY-20261227.md`.

## 2. Điểm đang tốt, nên giữ

- Kiến trúc LLM-only sạch hơn `main`: không trộn record rules vào kết quả LLM, method `groq` rõ ràng.
- Shared contracts + strict Zod schema (`ParsedCvSchema`, `CVContent`) thống nhất backend/frontend.
- Prompt/schema list phẳng đã ổn định, không cần retry/repair.
- Fallback rules có cảnh báo rõ; rate limit 20 request/15 phút; CORS allowlist; không ghi nội dung CV ra log/disk; API key chỉ ở backend.
- Kiểm tra magic bytes, giới hạn 20 trang / 60k ký tự, lỗi riêng cho PDF scan/encrypted/corrupt.
- Persistence localStorage có migration `groq+rules` → `groq`, xử lý JSON hỏng, debounce + flush khi `pagehide`.
- PDF export dùng font Noto Sans tĩnh, giữ tiếng Việt và line break; có test render và trích xuất lại chữ.
- README / spec / AI_USAGE đầy đủ, trung thực.
- Test hiện pass: lint, typecheck, unit (81 backend + 52 frontend), integration 22 test, build, E2E happy path.

## 3. Vấn đề theo mức ưu tiên

### P1 — Chất lượng trích xuất (nên sửa trước khi merge)

1. **Tên người dùng heuristic còn sai**
   - `sanitizeLlmContent` chỉ kiểm tra `looksLikePersonName(fullName)`; chuỗi chữ 2–6 từ nào cũng qua, kể cả heading.
   - `findLikelyPersonName` bỏ qua `classification.kind === 'unknown'` nên có thể chọn heading uppercase làm tên.
   - Test `sections.test.ts` đang khoá hành vi "find person name even when line classified as unknown heading".
   - Không kiểm tra tên có khớp token trong nguồn hay không → `VŨNG CÔNG` vẫn được giữ.
   - Hướng sửa: ưu tiên tên LLM nếu hợp lệ, không trùng heading/placeholder, có token trong nguồn; nếu không hợp lệ mới tìm candidate trong phần đầu CV và phải loại heading; thêm test cho các ca benchmark.

2. **Chưa khôi phục contact deterministic khi LLM bỏ sót**
   - `sanitizeLlmContent` loại email/phone nếu LLM trả thiếu/sai nhưng không tìm lại từ văn bản gốc.
   - `annotatedLinks` từ PDF chỉ dùng để giữ link LLM trả về, không bổ sung link khi LLM quên.
   - `parse-route.test.ts` đang kỳ vọng email/phone rỗng khi mock LLM trả `null`, dù file mẫu có email/phone.
   - Hướng sửa: tách hàm `recoverContactFromSource()` (hoặc module `contact-recovery.ts`), cứu email, phone, link từ contact zone + PDF annotation; không đụng tới record ngữ nghĩa (experience/education/skills/projects).

3. **Review flags còn phụ thuộc heading cứng, chưa có coverage check**
   - `parseCvText()` luôn chạy `parseCvWithRules` trước khi gọi LLM; nếu LLM thành công thì kết quả rules bị bỏ → tốn CPU vô ích.
   - `createSectionReview` dùng `detectExplicitSections(text)` và `detectExplicitAdditional(text)` — heuristic heading cứng; heading lạ có thể không được cảnh báo, còn dòng uppercase trong body có thể gây cảnh báo nhiễu.
   - Chưa cảnh báo khi LLM bỏ sót nội dung so với văn bản gốc.
   - Hướng sửa:
     - Chỉ chạy rules khi không có key hoặc LLM lỗi (fallback).
     - Review dựa trên: section rỗng + semantic validation + grounding + coverage; không dùng aliases cứng để quyết định.
     - Coverage cơ bản: chuẩn hoá token text gốc và output, nếu nhiều dòng/đoạn nội dung lớn không xuất hiện thì thêm cảnh báo chung.

### P2 — Tầng 1 PDF & vận hành

- `groupLines()` ghép text item bằng `.join(' ')` mà không xét khoảng cách ngang → PDF tách chữ thành nhiều run có thể sinh khoảng trắng giữa từ, ảnh hưởng tên/email/heading. Cần ghép theo gap ngang + test PDF tách run.
- Gutter detection (nhận diện 2 cột) là heuristic, dễ nhận nhầm với CV một cột nhiều dòng ngắn; cần thêm test CV một cột.
- `visualHeadingHints` hiện chỉ truyền cho rules parser, không truyền cho prompt LLM; cân nhắc bổ sung như metadata phụ (không trộn vào nội dung).
- Link annotation chỉ lấy ở 40% trên cùng trang 1; cần ghi rõ giới hạn hoặc mở rộng vùng contact.
- Request không có `Origin` vẫn qua CORS; API công khai không có auth nên có thể bị gọi trực tiếp để đốt quota Groq. Rate limit 20/15 phút/IP là in-memory theo process.
- `AbortSignal` của client chưa truyền vào `extractPdfText`; PDF extraction chạy trên event loop chính, chưa có worker/queue.
- `z.toJSONSchema(ParsedCvSchema, ...)` đang tính lại mỗi request → có thể memoize.
- Free tier Groq 8.000 TPM làm CV lớn rơi vào fallback; cần thông báo rõ cho người dùng khi fallback xảy ra.

### P3 — Frontend / test nhỏ

- `EducationEditor`: xoá hết textarea có thể để `details = ['']` thay vì `[]`.
- `AdditionalSectionsEditor`: item nhiều dòng khó sửa vì dùng input một dòng.
- E2E mới có một luồng happy path offline; unit test chưa phủ hết reorder, inline validation, PDF export nhiều trang.
- Benchmark nằm ngoài repo (gitignored), không có regression check tự động trong CI → nên bù bằng unit test cho các lỗi đã gặp.

## 4. Kiến trúc đích

```text
PDF
 → 1. Đọc file + dựng lại text/layout          (code, deterministic)
 → 2. LLM phân loại section + trích cấu trúc    (LLM, 1 request, strict schema)
 → 3. Validate + normalize + grounding          (code + Zod)
 → 4. Cứu contact deterministic                 (code + regex/PDF annotation)
 → 5. Kiểm tra độ phủ + tạo review flags        (code, không heading cứng)
 → Review UI → Edit → localStorage → Export PDF (giữ nguyên)
```

Nguyên tắc:
- LLM quyết định toàn bộ section/record ngữ nghĩa (`contact` ngoài phần deterministic, `summary`, `experience`, `education`, `skills`, `projects`, `additionalSections`).
- Không merge record rules vào output LLM.
- Không retry/repair LLM trong code sản phẩm; 1 request duy nhất.
- Không OCR trong phạm vi hiện tại.
- Rules parser chỉ chạy fallback khi thiếu key hoặc LLM lỗi.

## 5. Kế hoạch sửa theo đợt

### Đợt 1 — Chất lượng trích xuất (ưu tiên trước khi merge)
- Siết sanitizer tên: loại heading/placeholder, đối chiếu token nguồn, ưu tiên tên LLM hợp lệ.
- Thêm contact recovery deterministic (email, phone, links) từ text gốc + PDF annotation.
- `parseCvText()`: chỉ gọi rules khi fallback; lấy contact hints deterministic mà không chạy full rules.
- Review flags: bỏ phụ thuộc heading cứng; thêm coverage warning + grounding cơ bản (chỉ cảnh báo, không tự thay record).
- Cập nhật/thêm test: các ca tên sai trong benchmark, email/phone/link bị LLM bỏ sót, mock LLM trả `null`, review flags.
- File dự kiến: `apps/backend/src/lib/parser/index.ts`, `apps/backend/src/lib/parser/fallback/sanitize.ts`, `apps/backend/src/lib/parser/fallback/sections.ts` (hoặc module `contact-recovery.ts`), test backend.

### Đợt 2 — Tầng PDF
- Sửa `groupLines()` ghép text item theo khoảng cách ngang; thêm test PDF tách run.
- Rà lại gutter detection; thêm test CV một cột.
- Cân nhắc truyền visual heading hints cho LLM dưới dạng metadata.
- File dự kiến: `apps/backend/src/lib/pdf/extract.ts`, test PDF.

### Đợt 3 — Vận hành & hoàn thiện
- Cân nhắc chặn request không có `Origin` hoặc thêm lớp bảo vệ quota; truyền abort signal vào extraction.
- Memoize JSON schema.
- Sửa chi tiết nhỏ ở editor; bổ sung unit test/E2E còn thiếu.
- Cập nhật tài liệu nếu hành vi/API thay đổi.

## 6. Những thứ không nên làm

- Không quay lại `groq+rules` merge semantic records.
- Không thêm retry/repair LLM trong code sản phẩm.
- Không thêm LLM call thứ hai để kiểm tra lại (trừ khi sau này có ngân sách và yêu cầu cao hơn).
- Không cố OCR trong phạm vi hiện tại.
- Không dùng heading rules để quyết định section khi LLM thành công.

## 7. Ghi chú vận hành / deploy

- Contract method `groq+rules` đã bị retire; nếu frontend mới gặp backend cũ sẽ mismatch → deploy backend trước hoặc deploy đồng thời.
- Migration localStorage hiện chỉ xử lý draft cũ trong `apps/frontend/src/lib/storage/schema.ts`.
- Các hạng mục nộp bài còn phụ thuộc thao tác tay: demo video, smoke check trên bản deploy, xoay key nếu từng lộ, rà CV mẫu riêng tư.
- Không để lộ `GROQ_API_KEY` trong `apps/backend/.env`.

## 8. Checklist xác minh sau khi sửa

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm run test:unit`
- [ ] `npm run test:integration`
- [ ] `npm run build`
- [ ] Chạy lại benchmark 36 CV (harness ngoài repo) và so sánh với baseline hiện tại
- [ ] Kiểm tra tên, contact grounding trên các ca lỗi đã ghi ở mục 1
