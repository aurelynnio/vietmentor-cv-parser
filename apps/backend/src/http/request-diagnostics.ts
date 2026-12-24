import { randomUUID } from 'node:crypto';
import type { RequestHandler, Response } from 'express';

export interface RequestDiagnostics {
  requestId: string;
  startedAt: number;
  stagesMs: Record<string, number>;
  parseMethod?: string;
  fallbackReason?: string;
}

const requestContexts = new WeakMap<Response, RequestDiagnostics>();

export const requestDiagnostics: RequestHandler = (_request, response, next) => {
  const diagnostics: RequestDiagnostics = {
    requestId: randomUUID(),
    startedAt: performance.now(),
    stagesMs: {},
  };
  requestContexts.set(response, diagnostics);
  response.setHeader('X-Request-Id', diagnostics.requestId);
  const cleanup = () => requestContexts.delete(response);
  response.once('finish', cleanup);
  response.once('close', cleanup);
  next();
};

export function getRequestDiagnostics(response: Response): RequestDiagnostics | undefined {
  return requestContexts.get(response);
}

export function recordStage(
  diagnostics: RequestDiagnostics | undefined,
  stage: string,
  startedAt: number,
): void {
  if (diagnostics) diagnostics.stagesMs[stage] = Math.round(performance.now() - startedAt);
}

export function logParseRequest(
  response: Response,
  details: { status: number; errorCode?: string },
): void {
  const diagnostics = getRequestDiagnostics(response);
  if (!diagnostics) return;
  const line = JSON.stringify({
    event: 'parse.request',
    requestId: diagnostics.requestId,
    status: details.status,
    totalMs: Math.round(performance.now() - diagnostics.startedAt),
    stagesMs: diagnostics.stagesMs,
    parseMethod: diagnostics.parseMethod,
    fallbackReason: diagnostics.fallbackReason,
    errorCode: details.errorCode,
  });
  if (details.status >= 500) console.error(line);
  else if (details.status >= 400) console.warn(line);
  else console.info(line);
}
