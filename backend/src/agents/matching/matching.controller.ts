import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../types/errors.js';
import { MatchingService } from './matching.service.js';
import {
  validateListMatchesQuery,
  validateMatchIdParam,
  validateRunMatchingInput,
  validateUpdateMatchStatusInput,
} from './matching.validator.js';

export class MatchingController {
  /**
   * POST /api/v1/agents/matching/run
   */
  static async run(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const input = validateRunMatchingInput(req.body);
      const matches = await MatchingService.runManualMatching(input, req.user);

      res.status(200).json({
        success: true,
        data: { matches },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/matches
   */
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const query = validateListMatchesQuery(req.query);
      const result = await MatchingService.listMatches(query, req.user);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/matches/:matchId
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const matchId = validateMatchIdParam(req.params.matchId);
      const match = await MatchingService.getMatchById(matchId, req.user);

      res.status(200).json({
        success: true,
        data: { match },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/matches/:matchId/status
   */
  static async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const matchId = validateMatchIdParam(req.params.matchId);
      const status = validateUpdateMatchStatusInput(req.body);
      const match = await MatchingService.updateMatchStatus(matchId, status, req.user);

      res.status(200).json({
        success: true,
        message: `Match status updated to ${status}`,
        data: { match },
      });
    } catch (error) {
      next(error);
    }
  }
}
