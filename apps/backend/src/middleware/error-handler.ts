import type { ErrorRequestHandler } from 'express';
import { API_ERROR_MESSAGES, type ApiErrorEnvelope } from '@cv/contracts';
import { logParseRequest } from '../http/request-diagnostics';

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const errorName = error instanceof Error ? error.name : 'UnknownError';
  logParseRequest(response, { status: 500, errorCode: errorName });
  const payload: ApiErrorEnvelope = {
    error: {
      code: 'INTERNAL_ERROR',
      message: API_ERROR_MESSAGES.INTERNAL_ERROR,
    },
  };
  response.status(500).json(payload);
};
