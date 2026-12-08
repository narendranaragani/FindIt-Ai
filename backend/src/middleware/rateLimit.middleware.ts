import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../types/errors.js';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message?: string;
}

/**
 * Creates a lightweight in-memory per-user/IP rate limiter for sensitive or expensive endpoints.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, RateLimitBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    // Automated tests share one process and user ids; limits are exercised separately.
    if (env.nodeEnv === 'test') {
      next();
      return;
    }

    const now = Date.now();
    const actorKey = req.user?.uid ?? req.ip ?? 'anonymous';
    const bucketKey = `${options.keyPrefix}:${actorKey}`;

    const existing = buckets.get(bucketKey);
    if (!existing || now >= existing.resetAt) {
      buckets.set(bucketKey, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      next(
        new AppError(
          429,
          options.message ?? 'Too many requests. Please try again later.',
          'RATE_LIMIT_EXCEEDED'
        )
      );
      return;
    }

    existing.count += 1;
    next();
  };
}
