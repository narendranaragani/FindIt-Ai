import type { NextFunction, Request, Response } from 'express';
import { UserService } from '../services/user.service.js';
import { AppError } from '../types/errors.js';
import {
  validateListUsersQuery,
  validateUidParam,
  validateUpdateMeInput,
  validateUpdateStatusInput,
} from '../validators/user.validator.js';

/**
 * HTTP handlers for self-service and admin user management endpoints.
 */
export class UserController {
  /**
   * GET /api/v1/users/me
   */
  static getMe(req: Request, res: Response, next: NextFunction): void {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      res.status(200).json({
        success: true,
        data: { user: req.user },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/users/me
   */
  static async updateMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const input = validateUpdateMeInput(req.body);
      const user = await UserService.updateMyProfile(req.user.uid, input);

      res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users (Admin only)
   */
  static async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = validateListUsersQuery(req.query);
      const result = await UserService.listUsers(query);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/:uid (Admin only)
   */
  static async getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = validateUidParam(req.params.uid);
      const user = await UserService.getUserById(uid);

      res.status(200).json({
        success: true,
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/users/:uid/status (Admin only)
   */
  static async updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      const targetUid = validateUidParam(req.params.uid);
      const status = validateUpdateStatusInput(req.body);
      const user = await UserService.updateUserStatus(targetUid, status, req.user.uid);

      res.status(200).json({
        success: true,
        message: `User account status updated to ${status}`,
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }
}
