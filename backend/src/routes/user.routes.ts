import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';
import { authenticate, requireAdmin } from '../middleware/auth.middleware.js';

const userRouter = Router();

// Self-service endpoints (registered before /:uid to avoid route collision)
userRouter.get('/me', authenticate, UserController.getMe);
userRouter.patch('/me', authenticate, UserController.updateMe);

// Admin-only user management endpoints
userRouter.get('/', authenticate, requireAdmin, UserController.listUsers);
userRouter.get('/:uid', authenticate, requireAdmin, UserController.getUserById);
userRouter.patch('/:uid/status', authenticate, requireAdmin, UserController.updateUserStatus);

export default userRouter;
