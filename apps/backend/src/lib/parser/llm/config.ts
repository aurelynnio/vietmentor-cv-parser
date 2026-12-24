import { getBackendConfig } from '../../../config';

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
export function getLlmConfig(
  env: Record<string, string | undefined> = process.env,
): LlmConfig | null {
  const { llmTimeoutMs: timeoutMs } = getBackendConfig(env);
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    baseUrl: GROQ_BASE_URL,
    model: env.GROQ_MODEL?.trim() || DEFAULT_MODEL,
    timeoutMs,
  };
}
