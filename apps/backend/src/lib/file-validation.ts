import {
  ALLOWED_PDF_MIME_TYPES,
  FILE_ERROR_MESSAGES,
  MAX_FILE_SIZE,
  type FileValidationResult,
} from '@cv/contracts';

export interface FileMeta {
  name: string;
  type: string;
  size: number;
}

export function validateFileMeta(meta: FileMeta): FileValidationResult {
  if (meta.size === 0) {
    return { ok: false, code: 'EMPTY_FILE', message: FILE_ERROR_MESSAGES.EMPTY_FILE, status: 400 };
  }
  const extensionOk = meta.name.toLowerCase().endsWith('.pdf');
  const mimeType = meta.type.toLowerCase();
  const mimeOk = ALLOWED_PDF_MIME_TYPES.has(mimeType);

  if (!extensionOk || !mimeOk) {
    return {
      ok: false,
      code: 'INVALID_FILE_TYPE',
      message: FILE_ERROR_MESSAGES.INVALID_FILE_TYPE,
      status: 400,
    };
  }

  if (meta.size > MAX_FILE_SIZE) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      message: FILE_ERROR_MESSAGES.FILE_TOO_LARGE,
      status: 413,
    };
  }

  return { ok: true };
}
