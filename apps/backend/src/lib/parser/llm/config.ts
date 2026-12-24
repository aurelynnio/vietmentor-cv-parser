export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const DEFAULT_TIMEOUT_MS = 15_000;

export function getLlmConfig(
  env: Record<string, string | undefined> = process.env,
): LlmConfig | null {
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  const parsedTimeout = Number(env.LLM_TIMEOUT_MS);
  const timeoutMs = Number.isSafeInteger(parsedTimeout) && parsedTimeout > 0
    ? Math.min(parsedTimeout, 60_000)
    : DEFAULT_TIMEOUT_MS;

  return {
    apiKey,
    baseUrl: GROQ_BASE_URL,
    model: env.GROQ_MODEL?.trim() || DEFAULT_MODEL,
    timeoutMs,
  };
}
