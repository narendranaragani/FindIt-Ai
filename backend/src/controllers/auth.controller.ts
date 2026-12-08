import type { NextFunction, Request, Response } from 'express';
import { AuthService } from '../services/auth.service.js';
import { AppError } from '../types/errors.js';
import { extractLoginIdToken, validateRegisterInput } from '../validators/auth.validator.js';

/**
 * HTTP handlers for authentication endpoints.
 */
export class AuthController {
  /**
   * POST /api/v1/auth/register
   */
  static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = validateRegisterInput(req.body);
      const user = await AuthService.register(input);

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/login
   */
  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const idToken = extractLoginIdToken(req);
      const user = await AuthService.loginWithIdToken(idToken);

      res.status(200).json({
        success: true,
        message: 'Login successful',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/logout
   */
  static async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
      }

      await AuthService.logout(req.user.uid);

      res.status(200).json({
        success: true,
        message: 'Logged out successfully. Client must also sign out from Firebase SDK.',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/auth/me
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
}
