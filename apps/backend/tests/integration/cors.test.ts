import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';

describe('CORS allowlist', () => {
  beforeEach(() => {
    vi.stubEnv('FRONTEND_URLS', 'https://cv-studio.example,https://preview.example');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('allows configured exact origins for health and API methods', async () => {
    const response = await request(createApp())
      .get('/health')
      .set('Origin', 'https://preview.example');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('https://preview.example');
    expect(response.headers['access-control-allow-methods']).toBe('GET, POST, OPTIONS');
    expect(response.headers['access-control-allow-headers']).toContain('X-API-Token');
  });

  it('rejects an origin that is not on the exact allowlist', async () => {
    const response = await request(createApp())
      .get('/health')
      .set('Origin', 'https://unrelated.example');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('allows CORS preflight only for an exact configured origin', async () => {
    const allowed = await request(createApp())
      .options('/api/parse')
      .set('Origin', 'https://cv-studio.example')
      .set('Access-Control-Request-Method', 'POST');
    const rejected = await request(createApp())
      .options('/api/parse')
      .set('Origin', 'https://fake-cv-studio.example')
      .set('Access-Control-Request-Method', 'POST');

    expect(allowed.status).toBe(204);
    expect(rejected.status).toBe(403);
  });
});
