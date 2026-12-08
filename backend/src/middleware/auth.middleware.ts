import type { NextFunction, Request, Response } from 'express';
import { AuthService } from '../services/auth.service.js';
import { AppError } from '../types/errors.js';
import type { UserRole } from '../types/user.types.js';
import { extractBearerToken } from '../validators/auth.validator.js';

/**
 * Verifies the Firebase ID token from the Authorization Bearer header,
 * loads the user's Firestore profile, and rejects missing or DISABLED users.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idToken = extractBearerToken(req);
    req.user = await AuthService.verifyTokenAndLoadActiveUser(idToken);
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Restricts route access to authenticated users holding one of the allowed roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'Insufficient permissions to access this resource', 'FORBIDDEN'));
      return;
    }

    next();
  };
}

/**
 * Convenience middleware restricting route access to ADMIN users.
 */
export const requireAdmin = requireRole('ADMIN');
