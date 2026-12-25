export interface BackendConfig {
  port: number;
  trustProxyHops: number;
  llmTimeoutMs: number;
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
  };
}
