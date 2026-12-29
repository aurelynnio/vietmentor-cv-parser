import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';
import { parseRateLimit } from '../../src/middleware/parse-rate-limit';

const app = createApp();

beforeEach(() => {
  delete process.env.API_ACCESS_TOKEN;
  for (const key of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) {
    void parseRateLimit.resetKey(key);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('API security headers', () => {
  it('sets baseline headers and hides the framework fingerprint', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('keeps health and local no-Origin requests working when an access token is set', async () => {
    vi.stubEnv('API_ACCESS_TOKEN', 'shared-token');

    const health = await request(app).get('/health');
    expect(health.status).toBe(200);

    const parse = await request(app).post('/api/parse');
    expect(parse.status).toBe(401);
    expect(parse.body.error).toMatchObject({ code: 'UNAUTHORIZED' });
  });
});

describe('optional API access token gate', () => {
  it('is disabled by default so offline mode and tests need no secret', async () => {
    const response = await request(app).post('/api/parse');
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'MISSING_FILE' });
  });

  it('accepts matching X-API-Token and Bearer tokens and rejects wrong ones', async () => {
    vi.stubEnv('API_ACCESS_TOKEN', 'shared-token');

    const wrong = await request(app).post('/api/parse').set('X-API-Token', 'wrong');
    expect(wrong.status).toBe(401);

    const viaHeader = await request(app).post('/api/parse').set('X-API-Token', 'shared-token');
    expect(viaHeader.status).toBe(400);
    expect(viaHeader.body.error).toMatchObject({ code: 'MISSING_FILE' });

    const viaBearer = await request(app)
      .post('/api/parse')
      .set('Authorization', 'Bearer shared-token');
    expect(viaBearer.status).toBe(400);
    expect(viaBearer.body.error).toMatchObject({ code: 'MISSING_FILE' });
  });
});
