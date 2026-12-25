import multer from 'multer';
import type { RequestHandler } from 'express';
import {
  API_ERROR_MESSAGES,
  FILE_ERROR_MESSAGES,
  MAX_FILE_SIZE,
  type ApiErrorEnvelope,
} from '@cv/contracts';
import { getRequestDiagnostics, logParseRequest, recordStage } from '../http/request-diagnostics';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  // Browsers send UTF-8 filenames in multipart headers; busboy defaults to latin1.
  defParamCharset: 'utf8',
});

export const uploadFile: RequestHandler = (request, response, next) => {
  const startedAt = performance.now();
  upload.single('file')(request, response, (error: unknown) => {
    recordStage(getRequestDiagnostics(response), 'upload', startedAt);
    if (!error) {
      next();
      return;
    }

    if (
      error instanceof multer.MulterError &&
      error.code === 'LIMIT_FILE_SIZE'
    ) {
      logParseRequest(response, { status: 413, errorCode: 'FILE_TOO_LARGE' });
      response.status(413).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: FILE_ERROR_MESSAGES.FILE_TOO_LARGE,
        },
      });
      return;
    }

    if (error instanceof multer.MulterError) {
      logParseRequest(response, { status: 400, errorCode: 'INVALID_UPLOAD' });
      const payload: ApiErrorEnvelope = {
        error: {
          code: 'INVALID_UPLOAD',
          message: API_ERROR_MESSAGES.INVALID_UPLOAD,
        },
      };
      response.status(400).json(payload);
      return;
    }

    next(error);
  });
};
