import { NextFunction, Request, Response } from 'express';
import { env } from '../config';
import { AppError } from '../utils/error';
import { ValidationError } from './requestValidator';

interface ValidationErrorDetail {
  field: string;
  message: string;
}

export function errorHandler(
  error: Error,
  _req: Request,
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
  const statusCode = (error as AppError).statusCode || 500;
  const message = error.message || 'Internal Server Error';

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
