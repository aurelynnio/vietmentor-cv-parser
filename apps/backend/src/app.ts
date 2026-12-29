import express from 'express';
import { getBackendConfig } from './config';
import { logEvent } from './lib/logging';
import { corsMiddleware } from './middleware/cors';
import { errorHandler } from './middleware/error-handler';
import { securityHeaders } from './middleware/security-headers';
import { healthRouter } from './routes/health.route';
import { parseRouter } from './routes/parse.route';

export function createApp(config = getBackendConfig()) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);

  if (process.env.NODE_ENV === 'production' && config.trustProxyHops === 0) {
    logEvent('warn', 'config.proxy_hops_zero', {
      message: 'TRUST_PROXY_HOPS is 0 in production; rate limits may key on the proxy IP.',
    });
  }

  app.use(securityHeaders);
  app.use(corsMiddleware);
  app.use(healthRouter);
  app.use(parseRouter);
  app.use(errorHandler);
  return app;
}
