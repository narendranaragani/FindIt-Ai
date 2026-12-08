import type { DecodedIdToken, UserRecord } from 'firebase-admin/auth';
import { auth } from '../config/firebase.js';
import { UserModel } from '../models/user.model.js';
import type { AuthenticatedUser, RegisterInput } from '../types/auth.types.js';
import { AppError } from '../types/errors.js';
import type { UserDocument } from '../types/user.types.js';

function getFirebaseErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

export function toAuthenticatedUser(user: UserDocument): AuthenticatedUser {
  return {
    uid: user.uid,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    profileImageUrl: user.profileImageUrl,
    status: user.status,
    createdAt: user.createdAt.toDate().toISOString(),
    updatedAt: user.updatedAt.toDate().toISOString(),
  };
}

function mapCreateUserError(error: unknown): AppError {
  const code = getFirebaseErrorCode(error);
  switch (code) {
    case 'auth/email-already-exists':
      return new AppError(409, 'An account with this email already exists', 'EMAIL_ALREADY_EXISTS');
    case 'auth/invalid-email':
      return new AppError(400, 'Invalid email address', 'INVALID_EMAIL');
    case 'auth/invalid-password':
      return new AppError(400, 'Password does not meet security requirements', 'INVALID_PASSWORD');
    case 'auth/invalid-photo-url':
      return new AppError(400, 'Invalid profile image URL', 'INVALID_PROFILE_IMAGE_URL');
    case 'auth/configuration-not-found':
      return new AppError(
        503,
        'Firebase Authentication is not configured for this project. Enable Authentication in Firebase Console.',
        'AUTH_NOT_CONFIGURED'
      );
    default:
      return new AppError(500, 'Failed to create authentication account', 'AUTH_REGISTRATION_FAILED');
  }
}

function mapVerifyTokenError(error: unknown): AppError {
  const code = getFirebaseErrorCode(error);
  switch (code) {
    case 'auth/id-token-revoked':
      return new AppError(401, 'Session has been revoked. Please sign in again.', 'TOKEN_REVOKED');
    case 'auth/id-token-expired':
      return new AppError(401, 'Authentication token has expired. Please sign in again.', 'TOKEN_EXPIRED');
    case 'auth/user-disabled':
      return new AppError(403, 'User account is disabled', 'ACCOUNT_DISABLED');
    case 'auth/user-not-found':
      return new AppError(401, 'Authentication account no longer exists', 'USER_NOT_FOUND');
    case 'auth/argument-invalid':
    case 'auth/invalid-id-token':
      return new AppError(401, 'Invalid authentication token', 'INVALID_TOKEN');
    default:
      return new AppError(401, 'Authentication failed', 'AUTHENTICATION_FAILED');
  }
}

/**
 * Coordinates Firebase Authentication operations with Firestore user profiles.
 */
export class AuthService {
  /**
   * Registers a Firebase Auth user and creates the corresponding Firestore profile.
   * Rolls back the Firebase Auth user if Firestore profile creation fails.
   */
  static async register(input: RegisterInput): Promise<AuthenticatedUser> {
    let userRecord: UserRecord;

    try {
      userRecord = await auth.createUser({
        email: input.email,
        password: input.password,
        displayName: input.fullName,
        ...(input.profileImageUrl ? { photoURL: input.profileImageUrl } : {}),
      });
    } catch (error) {
      throw mapCreateUserError(error);
    }

    try {
      const createdProfile = await UserModel.create(userRecord.uid, {
        fullName: input.fullName,
        email: input.email,
        profileImageUrl: input.profileImageUrl,
      });
      return toAuthenticatedUser(createdProfile);
    } catch (profileError) {
      try {
        await auth.deleteUser(userRecord.uid);
      } catch (rollbackError) {
        console.error(
          `[AuthService] Failed to roll back Firebase Auth user "${userRecord.uid}" after profile creation failure:`,
          rollbackError instanceof Error ? rollbackError.message : 'Unknown error'
        );
      }
      throw profileError;
    }
  }

  /**
   * Verifies a Firebase ID token (including revocation status) and loads the active Firestore user.
   */
  static async verifyTokenAndLoadActiveUser(idToken: string): Promise<AuthenticatedUser> {
    let decodedToken: DecodedIdToken;

    try {
      decodedToken = await auth.verifyIdToken(idToken, true);
    } catch (error) {
      throw mapVerifyTokenError(error);
    }

    const user = await UserModel.findById(decodedToken.uid);
    if (!user) {
      throw new AppError(401, 'User profile not found', 'USER_PROFILE_NOT_FOUND');
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError(403, 'User account is disabled', 'ACCOUNT_DISABLED');
    }

    return toAuthenticatedUser(user);
  }

  /**
   * Verifies a Firebase ID token obtained from client-side Firebase sign-in and returns the user profile.
   */
  static async loginWithIdToken(idToken: string): Promise<AuthenticatedUser> {
    return this.verifyTokenAndLoadActiveUser(idToken);
  }

  /**
   * Revokes all Firebase refresh tokens for the authenticated user so previously issued sessions are rejected.
   */
  static async logout(uid: string): Promise<void> {
    try {
      await auth.revokeRefreshTokens(uid);
    } catch (error) {
      if (getFirebaseErrorCode(error) === 'auth/user-not-found') {
        throw new AppError(404, 'Authentication account not found', 'USER_NOT_FOUND');
      }
      throw new AppError(500, 'Failed to revoke authentication session', 'LOGOUT_FAILED');
    }
  }
}
