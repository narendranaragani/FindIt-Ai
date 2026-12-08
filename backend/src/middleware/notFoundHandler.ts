import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../types/errors.js';

/**
 * Forwards unmatched routes as a 404 AppError to the centralized error handler.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
}
