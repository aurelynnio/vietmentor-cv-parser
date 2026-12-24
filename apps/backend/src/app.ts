import express from 'express';
import { corsMiddleware } from './middleware/cors';
import { errorHandler } from './middleware/error-handler';
import { healthRouter } from './routes/health.route';
import { parseRouter } from './routes/parse.route';

export function createApp() {
  const app = express();
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  if (Number.isSafeInteger(trustProxyHops) && trustProxyHops >= 0) {
    app.set('trust proxy', trustProxyHops);
  }

  app.use(corsMiddleware);
  app.use(healthRouter);
  app.use(parseRouter);
  app.use(errorHandler);
  return app;
}
