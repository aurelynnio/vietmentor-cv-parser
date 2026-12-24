export interface PdfExtractionResult {
  text: string;
  totalPages: number;
  rawTextLength: number;
  warnings: string[];
  links: string[];
  visualHeadingHints: string[];
}
