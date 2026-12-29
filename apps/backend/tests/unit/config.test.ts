import { describe, expect, it } from 'vitest';
import { getBackendConfig } from '../../src/config';
import { getLlmConfig } from '../../src/lib/parser/llm/config';

describe('backend configuration', () => {
  it('keeps defaults and optional provider credentials valid', () => {
    expect(getBackendConfig({})).toEqual({
      port: 3001,
      trustProxyHops: 0,
      llmTimeoutMs: 15_000,
    });
    expect(getLlmConfig({ LLM_TIMEOUT_MS: '9000' })).toBeNull();
  });

  it('caps the provider budget at 60 seconds', () => {
    expect(getBackendConfig({ LLM_TIMEOUT_MS: '999999' }).llmTimeoutMs).toBe(60_000);
  });

  it('defaults to one trusted proxy hop on Render and lets explicit config win', () => {
    expect(getBackendConfig({ RENDER: 'true' }).trustProxyHops).toBe(1);
    expect(getBackendConfig({ RENDER_SERVICE_ID: 'srv-123' }).trustProxyHops).toBe(1);
    expect(
      getBackendConfig({ RENDER: 'true', TRUST_PROXY_HOPS: '0' }).trustProxyHops,
    ).toBe(0);
    expect(
      getBackendConfig({ RENDER: 'true', TRUST_PROXY_HOPS: '2' }).trustProxyHops,
    ).toBe(2);
    expect(getBackendConfig({}).trustProxyHops).toBe(0);
  });

  it.each([
    ['PORT', { PORT: 'not-a-port' }],
    ['API_PORT', { API_PORT: '65536' }],
    ['TRUST_PROXY_HOPS', { TRUST_PROXY_HOPS: '-1' }],
    ['TRUST_PROXY_HOPS', { TRUST_PROXY_HOPS: '11' }],
    ['LLM_TIMEOUT_MS', { LLM_TIMEOUT_MS: '0' }],
    ['LLM_TIMEOUT_MS', { LLM_TIMEOUT_MS: '1.5' }],
  ])('rejects an invalid %s value', (name, env) => {
    expect(() => getBackendConfig(env)).toThrow(name);
  });

  it('rejects malformed provider settings even when offline mode is selected', () => {
    expect(() => getLlmConfig({ LLM_TIMEOUT_MS: 'invalid' })).toThrow('LLM_TIMEOUT_MS');
  });
});
