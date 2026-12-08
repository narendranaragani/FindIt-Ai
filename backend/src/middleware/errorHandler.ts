import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../types/errors.js';

interface ErrorResponseBody {
  success: false;
  error: {
    code: string;
    message: string;
    stack?: string;
  };
}

/**
 * Centralized Express error-handling middleware returning a consistent JSON structure.
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
  } else if (err instanceof SyntaxError && 'status' in err && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON in request body';
  } else if (!env.isProduction) {
    message = err.message || message;
  }

  if (statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  }

  const body: ErrorResponseBody = {
    success: false,
    error: {
      code,
      message,
      ...(!env.isProduction && err.stack ? { stack: err.stack } : {}),
    },
  };

  res.status(statusCode).json(body);
}
