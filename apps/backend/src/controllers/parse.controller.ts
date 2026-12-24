import type { RequestHandler } from 'express';
import {
  FILE_ERROR_MESSAGES,
  type ApiErrorEnvelope,
  type ParseSuccessEnvelope,
} from '@cv/contracts';
import { PdfExtractionError } from '../lib/pdf-extract';
import { ApiError } from '../http/api-error';
import { parseUploadedPdf } from '../services/parse-cv.service';
import { getRequestDiagnostics, logParseRequest } from '../http/request-diagnostics';

function sendError(
  response: Parameters<RequestHandler>[1],
  code: string,
  message: string,
  status: number,
): void {
  const payload: ApiErrorEnvelope = { error: { code, message } };
  response.status(status).json(payload);
}

export const parseController: RequestHandler = async (
  request,
  response,
  next,
) => {
  const file = request.file;
  if (!file) {
    logParseRequest(response, { status: 400, errorCode: 'MISSING_FILE' });
    sendError(response, 'MISSING_FILE', FILE_ERROR_MESSAGES.MISSING_FILE, 400);
    return;
  }

  const abortController = new AbortController();
  request.once('aborted', () => abortController.abort());
  response.once('close', () => {
    if (!response.writableEnded) abortController.abort();
  });

  try {
    const result = await parseUploadedPdf(
      file,
      abortController.signal,
      getRequestDiagnostics(response),
    );
    const payload: ParseSuccessEnvelope = {
      data: result.data,
      meta: { rawTextLength: result.rawTextLength },
    };
    logParseRequest(response, { status: 200 });
    response.json(payload);
  } catch (error) {
    if (abortController.signal.aborted) return;
    if (error instanceof ApiError) {
      logParseRequest(response, { status: error.status, errorCode: error.code });
      sendError(response, error.code, error.message, error.status);
      return;
    }
    if (error instanceof PdfExtractionError) {
      logParseRequest(response, { status: 422, errorCode: error.code });
      sendError(response, error.code, error.message, 422);
      return;
    }

    next(error);
  }
};
