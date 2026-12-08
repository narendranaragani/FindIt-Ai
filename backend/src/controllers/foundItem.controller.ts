import type { NextFunction, Request, Response } from 'express';
import { FoundItemService } from '../services/foundItem.service.js';
import { AppError } from '../types/errors.js';
import {
  validateCreateFoundItemInput,
  validateFoundItemIdParam,
  validateListFoundItemsQuery,
  validateUpdateFoundItemInput,
} from '../validators/foundItem.validator.js';

/**
 * HTTP handlers for found item reporting endpoints.
 */
export class FoundItemController {
  /**
   * POST /api/v1/found-items
   */
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const input = validateCreateFoundItemInput(req.body);
      const result = await FoundItemService.createFoundItem(req.user.uid, input);

      res.status(201).json({
        success: true,
        message: 'Found item report created successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/found-items
   */
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = validateListFoundItemsQuery(req.query);
      const result = await FoundItemService.listFoundItems(query);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/found-items/:id
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = validateFoundItemIdParam(req.params.id);
      const item = await FoundItemService.getFoundItemById(id);

      res.status(200).json({
        success: true,
        data: { item },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/found-items/:id
   */
  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const id = validateFoundItemIdParam(req.params.id);
      const input = validateUpdateFoundItemInput(req.body);
      const item = await FoundItemService.updateFoundItem(id, input, req.user);

      res.status(200).json({
        success: true,
        message: 'Found item report updated successfully',
        data: { item },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/found-items/:id
   */
  static async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const id = validateFoundItemIdParam(req.params.id);
      await FoundItemService.deleteFoundItem(id, req.user);

      res.status(200).json({
        success: true,
        message: 'Found item report deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}
