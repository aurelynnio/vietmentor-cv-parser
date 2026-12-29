import multer from 'multer';
import type { RequestHandler } from 'express';
import {
  API_ERROR_MESSAGES,
  FILE_ERROR_MESSAGES,
  MAX_FILE_SIZE,
  type ApiErrorEnvelope,
} from '@cv/contracts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 0,
    parts: 2,
    fieldNameSize: 100,
  },
  // Browsers send UTF-8 filenames in multipart headers; busboy defaults to latin1.
  defParamCharset: 'utf8',
});

export const uploadFile: RequestHandler = (request, response, next) => {
  upload.single('file')(request, response, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      response.status(413).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: FILE_ERROR_MESSAGES.FILE_TOO_LARGE,
        },
      });
      return;
    }

    if (error instanceof multer.MulterError) {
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
