import { auth } from '../config/firebase.js';
import { UserModel } from '../models/user.model.js';
import type { AuthenticatedUser } from '../types/auth.types.js';
import { AppError } from '../types/errors.js';
import type {
  ListUsersQuery,
  PaginationMeta,
  UpdateUserProfileInput,
  UserStatus,
} from '../types/user.types.js';
import { toAuthenticatedUser } from './auth.service.js';

export interface PaginatedUserListResponse {
  users: AuthenticatedUser[];
  pagination: PaginationMeta;
}

function getFirebaseErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

/**
 * Business logic for self-service profile operations and admin user management.
 */
export class UserService {
  /**
   * Updates mutable profile fields (`fullName`, `profileImageUrl`) for the authenticated user.
   */
  static async updateMyProfile(
    uid: string,
    input: UpdateUserProfileInput
  ): Promise<AuthenticatedUser> {
    const updatedUser = await UserModel.updateProfile(uid, input);
    return toAuthenticatedUser(updatedUser);
  }

  /**
   * Lists users with pagination and optional role/status filters.
   */
  static async listUsers(query: ListUsersQuery): Promise<PaginatedUserListResponse> {
    const result = await UserModel.findAll(query);
    return {
      users: result.users.map(toAuthenticatedUser),
      pagination: result.pagination,
    };
  }

  /**
   * Retrieves a single user's profile by UID, throwing 404 if not found.
   */
  static async getUserById(uid: string): Promise<AuthenticatedUser> {
    const user = await UserModel.findById(uid);
    if (!user) {
      throw new AppError(404, `User not found with UID: ${uid}`, 'USER_NOT_FOUND');
    }
    return toAuthenticatedUser(user);
  }

  /**
   * Activates or disables a user account. Prevents admins from disabling their own account.
   */
  static async updateUserStatus(
    targetUid: string,
    status: UserStatus,
    actorUid: string
  ): Promise<AuthenticatedUser> {
    if (targetUid === actorUid && status === 'DISABLED') {
      throw new AppError(
        400,
        'Administrators cannot disable their own account',
        'SELF_DISABLE_FORBIDDEN'
      );
    }

    const updatedUser = await UserModel.updateStatus(targetUid, status);

    if (status === 'DISABLED') {
      try {
        await auth.revokeRefreshTokens(targetUid);
      } catch (error) {
        const code = getFirebaseErrorCode(error);
        if (code !== 'auth/user-not-found' && code !== 'auth/configuration-not-found') {
          console.error(
            `[UserService] Failed to revoke refresh tokens for disabled user "${targetUid}":`,
            error instanceof Error ? error.message : 'Unknown error'
          );
        }
      }
    }

    return toAuthenticatedUser(updatedUser);
  }
}
