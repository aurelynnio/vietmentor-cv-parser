import type { RequestHandler } from 'express';
import { API_ERROR_MESSAGES, type ApiErrorEnvelope } from '@cv/contracts';

function toOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

function getAllowedOrigins(): Set<string> {
  const configured = process.env.FRONTEND_URLS ?? '';
  return new Set(
    configured
      .split(',')
      .map(toOrigin)
      .filter((origin): origin is string => origin !== null),
  );
}

export const corsMiddleware: RequestHandler = (request, response, next) => {
  const origin = request.get('origin');
  response.vary('Origin');
  if (!origin) {
    if (request.method === 'OPTIONS') {
      response.sendStatus(204);
      return;
    }
    next();
    return;
  }

  const allowedOrigins = getAllowedOrigins();
  const normalizedOrigin = toOrigin(origin);
  if (!normalizedOrigin || !allowedOrigins.has(normalizedOrigin)) {
    const payload: ApiErrorEnvelope = {
      error: {
        code: 'ORIGIN_NOT_ALLOWED',
        message: API_ERROR_MESSAGES.ORIGIN_NOT_ALLOWED,
      },
    };
    response.status(403).json(payload);
    return;
  }

  response.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Access-Control-Expose-Headers', 'X-Request-Id');
  if (request.method === 'OPTIONS') {
    response.sendStatus(204);
    return;
  }

  next();
};
