import type { NextFunction, Request, Response } from 'express';
import { VisionAgentService } from './vision.service.js';
import { AppError } from '../../types/errors.js';
import { validateAnalyzeVisionRequest } from './vision.validator.js';

/**
 * HTTP handler for the Gemini Vision Agent endpoint.
 */
export class VisionController {
  /**
   * POST /api/v1/agents/vision/analyze
   */
  static async analyze(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const { storagePath, ownerUid } = validateAnalyzeVisionRequest(req.body);
      const result = await VisionAgentService.analyzeImage(storagePath, ownerUid, req.user);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
