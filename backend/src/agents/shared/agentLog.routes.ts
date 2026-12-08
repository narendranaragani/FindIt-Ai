import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware.js';
import { AgentLogController } from './agentLog.controller.js';

const agentLogRouter = Router();

agentLogRouter.get('/', authenticate, requireAdmin, AgentLogController.list);

export default agentLogRouter;
