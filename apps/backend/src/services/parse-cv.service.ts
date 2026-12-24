import {
  API_ERROR_MESSAGES,
  FILE_ERROR_MESSAGES,
  hasPdfMagicBytes,
  type CVData,
} from '@cv/contracts';
import { validateFileMeta } from '../lib/file-validation';
import { extractPdfText } from '../lib/pdf-extract';
import { parseCvText } from '../lib/parser/index';
import { isLikelyMultiCvDocument } from '../lib/parser/sections';
import { ApiError } from '../http/api-error';

export async function parseUploadedPdf(
  file: Express.Multer.File,
  signal?: AbortSignal,
): Promise<{ data: CVData; rawTextLength: number }> {
  const metaResult = validateFileMeta({
    name: file.originalname,
    type: file.mimetype,
    size: file.size,
  });
  if (!metaResult.ok) {
    throw new ApiError(metaResult.code, metaResult.message, metaResult.status);
  }

  if (!hasPdfMagicBytes(file.buffer)) {
    throw new ApiError(
      'INVALID_PDF_CONTENT',
      FILE_ERROR_MESSAGES.INVALID_PDF_CONTENT,
      400,
    );
  }

  const extracted = await extractPdfText(file.buffer);
  if (isLikelyMultiCvDocument(extracted.text)) {
    throw new ApiError(
      'MULTI_CV_DOCUMENT',
      API_ERROR_MESSAGES.MULTI_CV_DOCUMENT,
      422,
    );
  }
  const parsed = await parseCvText(
    extracted.text,
    process.env,
    extracted.links,
    extracted.visualHeadingHints,
    signal,
  );
  const warnings = Array.from(new Set([...extracted.warnings, ...parsed.warnings]));
  const data: CVData = {
    ...parsed.content,
    meta: {
      fileName: file.originalname,
      fileSize: file.size,
      method: parsed.method,
      warnings,
      sectionReview: parsed.sectionReview,
      parsedAt: new Date().toISOString(),
      pageCount: extracted.totalPages,
    },
  };

  return { data, rawTextLength: extracted.rawTextLength };
}
