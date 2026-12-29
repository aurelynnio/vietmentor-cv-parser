import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { API_ERROR_MESSAGES, type ApiErrorEnvelope } from '@cv/contracts';

function tokenMatches(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

/**
 * Cổng truy cập tùy chọn cho `/api/parse`.
 * Khi `API_ACCESS_TOKEN` trống, API chạy như cũ (local/tests không cần khóa).
 * Khi được cấu hình, yêu cầu `X-API-Token` hoặc `Authorization: Bearer ...`.
 */
export const apiAccessGuard: RequestHandler = (request, response, next) => {
  const expected = process.env.API_ACCESS_TOKEN?.trim();
  if (!expected) {
    next();
    return;
  }

  const directToken = request.get('x-api-token')?.trim() ?? '';
  const authorization = request.get('authorization')?.trim() ?? '';
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authorization);
  const provided = directToken || bearerMatch?.[1]?.trim() || '';

  if (!provided || !tokenMatches(provided, expected)) {
    const payload: ApiErrorEnvelope = {
      error: {
        code: 'UNAUTHORIZED',
        message: API_ERROR_MESSAGES.UNAUTHORIZED,
      },
    };
    response.status(401).json(payload);
    return;
  }

  next();
};
