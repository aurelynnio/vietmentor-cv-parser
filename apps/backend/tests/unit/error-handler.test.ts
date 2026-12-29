import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../../src/middleware/error-handler';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('errorHandler', () => {
  it('returns a safe 500 envelope and logs only bounded metadata', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const request = {
      method: 'POST',
      path: '/api/parse',
    } as unknown as Request;
    const response = {
      headersSent: false,
      status,
    } as unknown as Response;
    const next = vi.fn() as unknown as NextFunction;
    const error = new Error('CV confidential text an@example.com sk-secret');
    error.name = 'ProcessingError';
    Object.assign(error, { code: 'E_SENSITIVE_CV_CODE' });

    errorHandler(error, request, response, next);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong while parsing this PDF. Please try again.',
      },
    });
    expect(errorLog).toHaveBeenCalledTimes(1);
    const line = String(errorLog.mock.calls[0]?.[0]);
    expect(line).toContain('"event":"http.unhandled_error"');
    expect(line).toContain('"method":"POST"');
    expect(line).toContain('"path":"/api/parse"');
    expect(line).toContain('"errorName":"ProcessingError"');
    expect(line).toContain('"errorCode":"E_SENSITIVE_CV_CODE"');
    expect(line).not.toContain('confidential');
    expect(line).not.toContain('an@example.com');
    expect(line).not.toContain('sk-secret');
  });
});
