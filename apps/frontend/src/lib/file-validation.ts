import {
  ALLOWED_PDF_MIME_TYPES,
  FILE_ERROR_MESSAGES,
  MAX_FILE_SIZE,
  PDF_MAGIC_BYTE_WINDOW,
  hasPdfMagicBytes,
  type FileValidationResult,
} from '@cv/contracts';

function validateFileMeta(file: File): FileValidationResult {
  if (file.size === 0) {
    return {
      ok: false,
      code: 'EMPTY_FILE',
      message: FILE_ERROR_MESSAGES.EMPTY_FILE,
      status: 400,
    };
  }
  const extensionOk = file.name.toLowerCase().endsWith('.pdf');
  const mimeOk = ALLOWED_PDF_MIME_TYPES.has(file.type.toLowerCase());

  if (!extensionOk || !mimeOk) {
    return {
      ok: false,
      code: 'INVALID_FILE_TYPE',
      message: FILE_ERROR_MESSAGES.INVALID_FILE_TYPE,
      status: 400,
    };
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      message: FILE_ERROR_MESSAGES.FILE_TOO_LARGE,
      status: 413,
    };
  }

  return { ok: true };
}

export async function validatePdfFile(
  file: File,
): Promise<FileValidationResult> {
  const metaResult = validateFileMeta(file);
  if (!metaResult.ok) return metaResult;

  try {
    const header = new Uint8Array(
      await file.slice(0, PDF_MAGIC_BYTE_WINDOW).arrayBuffer(),
    );
    if (!hasPdfMagicBytes(header)) {
      return {
        ok: false,
        code: 'INVALID_PDF_CONTENT',
        message: FILE_ERROR_MESSAGES.INVALID_PDF_CONTENT,
        status: 400,
      };
    }
  } catch {
    return {
      ok: false,
      code: 'INVALID_PDF_CONTENT',
      message: FILE_ERROR_MESSAGES.INVALID_PDF_CONTENT,
      status: 400,
    };
  }

  return { ok: true };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
