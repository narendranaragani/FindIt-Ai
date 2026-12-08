import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../types/errors.js';
import { validateMatchIdParam } from '../matching/matching.validator.js';
import { RecoveryService } from './recovery.service.js';
import {
  validateListRecoveriesQuery,
  validateProposeHandoverBody,
  validateRecoveryIdParam,
  validateRespondHandoverBody,
} from './recovery.validator.js';

export class RecoveryController {
  /**
   * POST /api/v1/agents/recovery/:matchId/start
   */
  static async start(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const matchId = validateMatchIdParam(req.params.matchId);
      const recovery = await RecoveryService.startRecovery(matchId, req.user);

      res.status(201).json({
        success: true,
        data: { recovery },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/agents/recovery/:recoveryId/propose
   */
  static async propose(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const recoveryId = validateRecoveryIdParam(req.params.recoveryId);
      const input = validateProposeHandoverBody(req.body);
      const recovery = await RecoveryService.proposeHandover(recoveryId, input, req.user);

      res.status(200).json({
        success: true,
        data: { recovery },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/agents/recovery/:recoveryId/respond
   */
  static async respond(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const recoveryId = validateRecoveryIdParam(req.params.recoveryId);
      const input = validateRespondHandoverBody(req.body);
      const recovery = await RecoveryService.respondHandover(recoveryId, input, req.user);

      res.status(200).json({
        success: true,
        data: { recovery },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/agents/recovery/:recoveryId/confirm
   */
  static async confirm(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const recoveryId = validateRecoveryIdParam(req.params.recoveryId);
      const recovery = await RecoveryService.confirmHandover(recoveryId, req.user);

      res.status(200).json({
        success: true,
        data: { recovery },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/agents/recovery/:recoveryId
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const recoveryId = validateRecoveryIdParam(req.params.recoveryId);
      const recovery = await RecoveryService.getRecoveryById(recoveryId, req.user);

      res.status(200).json({
        success: true,
        data: { recovery },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/recoveries
   */
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const query = validateListRecoveriesQuery(req.query);
      const result = await RecoveryService.listRecoveries(query, req.user);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
