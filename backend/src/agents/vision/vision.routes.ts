import { Router } from 'express';
import { VisionController } from './vision.controller.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { createRateLimiter } from '../../middleware/rateLimit.middleware.js';

const visionRouter = Router();

const visionRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  keyPrefix: 'vision-analyze',
  message: 'Too many vision analysis requests. Please wait a minute before retrying.',
});

visionRouter.use(authenticate);

visionRouter.post('/analyze', visionRateLimiter, VisionController.analyze);

export default visionRouter;
