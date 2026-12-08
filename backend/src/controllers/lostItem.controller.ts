import type { NextFunction, Request, Response } from 'express';
import { LostItemService } from '../services/lostItem.service.js';
import { AppError } from '../types/errors.js';
import {
  validateCreateLostItemInput,
  validateListLostItemsQuery,
  validateLostItemIdParam,
  validateUpdateLostItemInput,
} from '../validators/lostItem.validator.js';

/**
 * HTTP handlers for lost item reporting endpoints.
 */
export class LostItemController {
  /**
   * POST /api/v1/lost-items
   */
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const input = validateCreateLostItemInput(req.body);
      const result = await LostItemService.createLostItem(req.user.uid, input);

      res.status(201).json({
        success: true,
        message: 'Lost item report created successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/lost-items
   */
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = validateListLostItemsQuery(req.query);
      const result = await LostItemService.listLostItems(query);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/lost-items/:id
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = validateLostItemIdParam(req.params.id);
      const item = await LostItemService.getLostItemById(id);

      res.status(200).json({
        success: true,
        data: { item },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/lost-items/:id
   */
  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const id = validateLostItemIdParam(req.params.id);
      const input = validateUpdateLostItemInput(req.body);
      const item = await LostItemService.updateLostItem(id, input, req.user);

      res.status(200).json({
        success: true,
        message: 'Lost item report updated successfully',
        data: { item },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/lost-items/:id
   */
  static async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const id = validateLostItemIdParam(req.params.id);
      await LostItemService.deleteLostItem(id, req.user);

      res.status(200).json({
        success: true,
        message: 'Lost item report deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}
