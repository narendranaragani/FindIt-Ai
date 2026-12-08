import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { RecoveryController } from './recovery.controller.js';

export const recoveryAgentRouter = Router();
export const recoveriesRouter = Router();

recoveryAgentRouter.use(authenticate);
recoveryAgentRouter.post('/:matchId/start', RecoveryController.start);
recoveryAgentRouter.patch('/:recoveryId/propose', RecoveryController.propose);
recoveryAgentRouter.patch('/:recoveryId/respond', RecoveryController.respond);
recoveryAgentRouter.patch('/:recoveryId/confirm', RecoveryController.confirm);
recoveryAgentRouter.get('/:recoveryId', RecoveryController.getById);

recoveriesRouter.use(authenticate);
recoveriesRouter.get('/', RecoveryController.list);
