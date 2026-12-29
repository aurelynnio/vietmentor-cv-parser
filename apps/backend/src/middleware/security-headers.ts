import type { RequestHandler } from 'express';

const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

/**
 * Thêm header phòng thủ cơ bản cho mọi response của API.
 * Response parse có thể chứa dữ liệu CV nên không được cache dùng chung.
 */
export const securityHeaders: RequestHandler = (_request, response, next) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader('Content-Security-Policy', API_CSP);
  response.setHeader('Cache-Control', 'no-store');
  next();
};
