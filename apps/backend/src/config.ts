import { DEFAULT_PARSER_TUNING, type ParserTuning } from './lib/tuning';

export type { ParserTuning } from './lib/tuning';

export interface BackendConfig {
  port: number;
  trustProxyHops: number;
  llmTimeoutMs: number;
  /** Ngưỡng phân tích PDF/coverage, ghi đè bằng env; mặc định = giá trị đo trên corpus. */
  tuning: ParserTuning;
}

function optionalNumber(
  name: string,
  value: string | undefined,
  defaultValue: number,
  min: number,
  max: number,
): number {
  const trimmed = value?.trim();
  if (!trimmed) return defaultValue;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}.`);
  }
  return parsed;
}

function optionalInteger(
  name: string,
  value: string | undefined,
  defaultValue: number,
  min: number,
  max: number,
): number {
  const trimmed = value?.trim();
  if (!trimmed) return defaultValue;
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
}

/** Đọc riêng ngưỡng parser từ env (không phụ thuộc cấu hình server). */
export function getParserTuning(
  env: Record<string, string | undefined> = process.env,
): ParserTuning {
  return {
    wordSpaceEm: optionalNumber(
      'PARSER_WORD_SPACE_EM',
      env.PARSER_WORD_SPACE_EM,
      DEFAULT_PARSER_TUNING.wordSpaceEm,
      0.05,
      1,
    ),
    coverageGapRatio: optionalNumber(
      'PARSER_COVERAGE_GAP_RATIO',
      env.PARSER_COVERAGE_GAP_RATIO,
      DEFAULT_PARSER_TUNING.coverageGapRatio,
      0.05,
      1,
    ),
    coverageMinLineChars: optionalNumber(
      'PARSER_COVERAGE_MIN_LINE_CHARS',
      env.PARSER_COVERAGE_MIN_LINE_CHARS,
      DEFAULT_PARSER_TUNING.coverageMinLineChars,
      10,
      500,
    ),
    earlyNameLines: optionalInteger(
      'PARSER_EARLY_NAME_LINES',
      env.PARSER_EARLY_NAME_LINES,
      DEFAULT_PARSER_TUNING.earlyNameLines,
      0,
      20,
    ),
  };
}

export function getBackendConfig(
  env: Record<string, string | undefined> = process.env,
): BackendConfig {
  const portValue = env.PORT?.trim() || env.API_PORT;
  const configuredPort = optionalInteger('PORT/API_PORT', portValue, 3001, 1, 65_535);
  const configuredTimeout = optionalInteger(
    'LLM_TIMEOUT_MS',
    env.LLM_TIMEOUT_MS,
    15_000,
    1,
    Number.MAX_SAFE_INTEGER,
  );

  return {
    port: configuredPort,
    trustProxyHops: optionalInteger(
      'TRUST_PROXY_HOPS',
      env.TRUST_PROXY_HOPS,
      0,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    llmTimeoutMs: Math.min(configuredTimeout, 60_000),
    tuning: getParserTuning(env),
  };
}
