import { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { env } from '../config';
import { AppError } from '../utils/error';
import { ValidationError } from './requestValidator';

interface ValidationErrorDetail {
  field: string;
  message: string;
}

export function errorHandler(
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Handle validation errors from custom middleware
  if ('isJoi' in error && error.isJoi) {
    const validationError = {
      message: 'Validation failed',
      details: (error as ValidationError).details.map(
        (detail): ValidationErrorDetail => ({
          field: detail.path.join('.'),
          message: detail.message,
        })
      ),
    };

    res.status(400).json({
      error: validationError,
    });
    return;
  }

  // Handle other errors
  const uploadStatus = error instanceof MulterError
    ? error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    : undefined;
  const statusCode = (error as AppError).statusCode || uploadStatus || 500;
  const message =
    uploadStatus === 413
      ? 'The image is too large. The limit is 15 MB.'
      : error.message || 'Internal Server Error';

  // The 5xx response body is sanitized below, so this is the only record of the cause.
  if (statusCode >= 500) {
    console.error(`[${statusCode}] ${req.method} ${req.originalUrl} — ${message}`);
    console.error(error.stack);
  }

  if (env.nodeEnv === 'development') {
    res.status(statusCode).json({
      error: {
        message,
        stack: error.stack,
        statusCode,
      },
    });
  } else {
    res.status(statusCode).json({
      error: {
        message: statusCode === 500 ? 'Internal Server Error' : message,
        statusCode,
      },
    });
  }
}
