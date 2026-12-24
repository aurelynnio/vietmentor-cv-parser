export type LlmParseErrorCode =
  | 'syntax'
  | 'schema'
  | 'auth'
  | 'rate_limit'
  | 'timeout'
  | 'payload_too_large'
  | 'cancelled'
  | 'transient'
  | 'other';

export class LlmParseError extends Error {
  readonly code: LlmParseErrorCode;
  readonly rawOutput?: string;
  readonly validationIssues?: string[];
  readonly retryAfterMs?: number;

  constructor(
    message: string,
    code: LlmParseErrorCode = 'other',
    details: {
      rawOutput?: string;
      validationIssues?: string[];
      retryAfterMs?: number;
    } = {},
  ) {
    super(message);
    this.name = 'LlmParseError';
    this.code = code;
    this.rawOutput = details.rawOutput;
    this.validationIssues = details.validationIssues;
    this.retryAfterMs = details.retryAfterMs;
  }
}
