import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { createRateLimiter } from '../../middleware/rateLimit.middleware.js';
import { MatchingController } from './matching.controller.js';

export const matchingAgentRouter = Router();
export const matchesRouter = Router();

const matchingRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  keyPrefix: 'matching-run',
  message: 'Too many matching requests. Please wait a minute before retrying.',
});

matchingAgentRouter.use(authenticate);
matchingAgentRouter.post('/run', matchingRateLimiter, MatchingController.run);

matchesRouter.use(authenticate);
matchesRouter.get('/', MatchingController.list);
matchesRouter.get('/:matchId', MatchingController.getById);
matchesRouter.patch('/:matchId/status', MatchingController.updateStatus);
