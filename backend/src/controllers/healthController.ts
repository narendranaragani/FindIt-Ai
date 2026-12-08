import type { Request, Response } from 'express';
import { env } from '../config/env.js';

/**
 * Returns service health metadata for liveness and readiness checks.
 */
export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'findit-ai-backend',
      environment: env.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
}
