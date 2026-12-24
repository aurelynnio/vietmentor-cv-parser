import { rateLimit } from 'express-rate-limit';
import { API_ERROR_MESSAGES, type ApiErrorEnvelope } from '@cv/contracts';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_PARSE_REQUESTS_PER_WINDOW = 20;

export const parseRateLimit = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  limit: MAX_PARSE_REQUESTS_PER_WINDOW,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, response) => {
    const payload: ApiErrorEnvelope = {
      error: {
        code: 'RATE_LIMITED',
        message: API_ERROR_MESSAGES.RATE_LIMITED,
      },
    };
    response.status(429).json(payload);
  },
});
