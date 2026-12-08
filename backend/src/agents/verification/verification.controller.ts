import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../types/errors.js';
import { validateMatchIdParam } from '../matching/matching.validator.js';
import { VerificationService } from './verification.service.js';
import {
  validateSubmitAnswersBody,
  validateVerificationIdParam,
} from './verification.validator.js';

export class VerificationController {
  /**
   * POST /api/v1/agents/verification/:matchId/start
   */
  static async start(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const matchId = validateMatchIdParam(req.params.matchId);
      const verification = await VerificationService.startVerification(matchId, req.user);

      res.status(201).json({
        success: true,
        data: { verification },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/agents/verification/:verificationId/submit
   */
  static async submit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const verificationId = validateVerificationIdParam(req.params.verificationId);
      const answers = validateSubmitAnswersBody(req.body);
      const result = await VerificationService.submitAnswers(verificationId, answers, req.user);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/agents/verification/:verificationId
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const verificationId = validateVerificationIdParam(req.params.verificationId);
      const verification = await VerificationService.getVerificationById(verificationId, req.user);

      res.status(200).json({
        success: true,
        data: { verification },
      });
    } catch (error) {
      next(error);
    }
  }
}
