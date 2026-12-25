import type { ErrorRequestHandler } from 'express';
import { API_ERROR_MESSAGES, type ApiErrorEnvelope } from '@cv/contracts';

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

  const payload: ApiErrorEnvelope = {
    error: {
      code: 'INTERNAL_ERROR',
      message: API_ERROR_MESSAGES.INTERNAL_ERROR,
    },
  };
  response.status(500).json(payload);
};
