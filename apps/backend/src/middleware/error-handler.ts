import type { ErrorRequestHandler } from 'express';
import { API_ERROR_MESSAGES, type ApiErrorEnvelope } from '@cv/contracts';
import { logEvent } from '../lib/logging';

export const errorHandler: ErrorRequestHandler = (error: unknown, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const errorName = (error instanceof Error ? error.name : 'UnknownError').slice(0, 64);
  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined;
  const errorCode =
    typeof rawCode === 'string' || typeof rawCode === 'number'
      ? String(rawCode).slice(0, 64)
      : null;
  logEvent('error', 'http.unhandled_error', {
    method: request.method,
    path: request.path.slice(0, 120),
    status: 500,
    errorName,
    errorCode,
  });

  const payload: ApiErrorEnvelope = {
    error: {
      code: 'INTERNAL_ERROR',
      message: API_ERROR_MESSAGES.INTERNAL_ERROR,
    },
  };
  response.status(500).json(payload);
};
