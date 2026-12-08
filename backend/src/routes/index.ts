import { Router } from 'express';
import authRouter from './auth.routes.js';
import foundItemRouter from './foundItem.routes.js';
import healthRouter from './healthRoutes.js';
import lostItemRouter from './lostItem.routes.js';
import uploadRouter from './upload.routes.js';
import userRouter from './user.routes.js';
import agentLogRouter from '../agents/shared/agentLog.routes.js';
import { matchesRouter, matchingAgentRouter } from '../agents/matching/matching.routes.js';
import { recoveriesRouter, recoveryAgentRouter } from '../agents/recovery/recovery.routes.js';
import verificationRouter from '../agents/verification/verification.routes.js';
import visionRouter from '../agents/vision/vision.routes.js';

const v1Router = Router();

v1Router.use('/health', healthRouter);
v1Router.use('/auth', authRouter);
v1Router.use('/users', userRouter);
v1Router.use('/lost-items', lostItemRouter);
v1Router.use('/found-items', foundItemRouter);
v1Router.use('/uploads', uploadRouter);
v1Router.use('/agents/vision', visionRouter);
v1Router.use('/agents/matching', matchingAgentRouter);
v1Router.use('/agents/verification', verificationRouter);
v1Router.use('/agents/recovery', recoveryAgentRouter);
v1Router.use('/agents/logs', agentLogRouter);
v1Router.use('/matches', matchesRouter);
v1Router.use('/recoveries', recoveriesRouter);

export default v1Router;
