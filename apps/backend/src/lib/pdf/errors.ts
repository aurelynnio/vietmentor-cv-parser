import { PDF_ERROR_MESSAGES } from '@cv/contracts';

export type PdfExtractionErrorCode = keyof typeof PDF_ERROR_MESSAGES;
export { PDF_ERROR_MESSAGES };

export class PdfExtractionError extends Error {
  readonly code: PdfExtractionErrorCode;

  constructor(code: PdfExtractionErrorCode) {
    super(PDF_ERROR_MESSAGES[code]);
    this.name = 'PdfExtractionError';
    this.code = code;
  }
}
