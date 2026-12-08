import type { CorsOptions } from 'cors';
import { env } from './env.js';
import { AppError } from '../types/errors.js';

/**
 * Restrictive CORS configuration backed by the CORS_ORIGIN allowlist.
 */
export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow non-browser requests (e.g. curl, server-to-server, health probes) without an Origin header.
    if (!origin) {
      callback(null, true);
      return;
    }

    if (env.corsOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new AppError(403, `Origin "${origin}" is not allowed by CORS policy`, 'CORS_FORBIDDEN'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 204,
};
