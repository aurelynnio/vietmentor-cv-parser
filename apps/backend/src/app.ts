import express from 'express';
import { getBackendConfig } from './config';
import { corsMiddleware } from './middleware/cors';
import { errorHandler } from './middleware/error-handler';
import { requestDiagnostics } from './http/request-diagnostics';
import { healthRouter } from './routes/health.route';
import { parseRouter } from './routes/parse.route';

export function createApp(config = getBackendConfig()) {
  const app = express();
  app.set('trust proxy', config.trustProxyHops);

  app.use(requestDiagnostics);
  app.use(corsMiddleware);
  app.use(healthRouter);
  app.use(parseRouter);
  app.use(errorHandler);
  return app;
}
