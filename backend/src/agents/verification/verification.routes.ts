import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { createRateLimiter } from '../../middleware/rateLimit.middleware.js';
import { VerificationController } from './verification.controller.js';

const verificationRouter = Router();

const verificationRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 15,
  keyPrefix: 'verification-attempt',
  message: 'Too many verification requests. Please wait before trying again.',
});

verificationRouter.use(authenticate);

verificationRouter.post('/:matchId/start', verificationRateLimiter, VerificationController.start);
verificationRouter.post(
  '/:verificationId/submit',
  verificationRateLimiter,
  VerificationController.submit
);
verificationRouter.get('/:verificationId', VerificationController.getById);

export default verificationRouter;
