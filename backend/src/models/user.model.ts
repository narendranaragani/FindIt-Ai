import {
  FieldValue,
  GrpcStatus,
  type DocumentData,
  type DocumentSnapshot,
  type UpdateData,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';
import { AppError } from '../types/errors.js';
import type {
  CreateUserInput,
  ListUsersQuery,
  PaginatedUsersResult,
  UpdateUserProfileInput,
  UserDocument,
  UserStatus,
} from '../types/user.types.js';

const USERS_COLLECTION = 'users';

const RESTRICTED_PROFILE_FIELDS = ['uid', 'email', 'role', 'status', 'createdAt'] as const;

function assertValidUid(uid: string): string {
  if (typeof uid !== 'string' || uid.trim().length === 0) {
    throw new AppError(400, 'A valid Firebase Auth UID is required', 'INVALID_USER_UID');
  }
  return uid.trim();
}

function normalizeFullName(fullName: unknown): string {
  if (typeof fullName !== 'string' || fullName.trim().length === 0) {
    throw new AppError(400, 'Full name is required and cannot be empty', 'INVALID_FULL_NAME');
  }
  return fullName.trim();
}

function normalizeEmail(email: unknown): string {
  if (typeof email !== 'string' || email.trim().length === 0) {
    throw new AppError(400, 'Email is required and cannot be empty', 'INVALID_EMAIL');
  }
  return email.trim().toLowerCase();
}

function normalizeProfileImageUrl(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new AppError(400, 'profileImageUrl must be a string or null', 'INVALID_PROFILE_IMAGE_URL');
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isFirestoreErrorCode(error: unknown, grpcCode: GrpcStatus, stringCode: string): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const code = (error as { code: unknown }).code;
  return code === grpcCode || code === stringCode;
}

function toUserDocument(snapshot: DocumentSnapshot<DocumentData>): UserDocument {
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new AppError(404, `User not found with UID: ${snapshot.id}`, 'USER_NOT_FOUND');
  }

  return {
    uid: snapshot.id,
    fullName: data.fullName as string,
    email: data.email as string,
    role: data.role as UserDocument['role'],
    profileImageUrl: (data.profileImageUrl as string | null | undefined) ?? null,
    status: data.status as UserDocument['status'],
    createdAt: data.createdAt as UserDocument['createdAt'],
    updatedAt: data.updatedAt as UserDocument['updatedAt'],
  };
}

/**
 * Firestore data access model for the `users` collection keyed by Firebase Auth UID.
 */
export class UserModel {
  private static collection() {
    return db.collection(USERS_COLLECTION);
  }

  /**
   * Creates a new user document keyed by Firebase Auth UID.
   * Rejects duplicate creation for an existing UID.
   */
  static async create(uid: string, data: CreateUserInput): Promise<UserDocument> {
    const normalizedUid = assertValidUid(uid);
    const fullName = normalizeFullName(data.fullName);
    const email = normalizeEmail(data.email);
    const profileImageUrl = normalizeProfileImageUrl(data.profileImageUrl);

    const docRef = this.collection().doc(normalizedUid);
    const record: WithFieldValue<UserDocument> = {
      uid: normalizedUid,
      fullName,
      email,
      role: 'USER',
      profileImageUrl,
      status: 'ACTIVE',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    try {
      await docRef.create(record);
    } catch (error) {
      if (isFirestoreErrorCode(error, GrpcStatus.ALREADY_EXISTS, 'already-exists')) {
        throw new AppError(409, `User already exists with UID: ${normalizedUid}`, 'USER_ALREADY_EXISTS');
      }
      throw error;
    }

    const createdSnapshot = await docRef.get();
    return toUserDocument(createdSnapshot);
  }

  /**
   * Finds a user document by Firebase Auth UID, returning null if it does not exist.
   */
  static async findById(uid: string): Promise<UserDocument | null> {
    const normalizedUid = assertValidUid(uid);
    const snapshot = await this.collection().doc(normalizedUid).get();

    if (!snapshot.exists) {
      return null;
    }

    return toUserDocument(snapshot);
  }

  /**
   * Lists users with optional role/status filtering and page-based pagination.
   */
  static async findAll(query: ListUsersQuery): Promise<PaginatedUsersResult> {
    const { page, limit, role, status } = query;
    const offset = (page - 1) * limit;

    if (!role && !status) {
      const orderedQuery = this.collection().orderBy('createdAt', 'desc');
      const [countSnapshot, docsSnapshot] = await Promise.all([
        orderedQuery.count().get(),
        orderedQuery.offset(offset).limit(limit).get(),
      ]);

      const total = countSnapshot.data().count;
      const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

      return {
        users: docsSnapshot.docs.map((doc) => toUserDocument(doc)),
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1 && total > 0,
        },
      };
    }

    // Use a single equality filter so Firestore does not require composite indexes.
    const firestoreQuery = role
      ? this.collection().where('role', '==', role)
      : this.collection().where('status', '==', status as UserStatus);

    const snapshot = await firestoreQuery.get();
    let users = snapshot.docs.map((doc) => toUserDocument(doc));

    if (role && status) {
      users = users.filter((user) => user.status === status);
    }

    users.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());

    const total = users.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      users: users.slice(offset, offset + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && total > 0,
      },
    };
  }

  /**
   * Updates mutable profile fields (`fullName`, `profileImageUrl`) only.
   * Rejects attempts to modify `role`, `status`, `uid`, `email`, or `createdAt`.
   */
  static async updateProfile(uid: string, data: UpdateUserProfileInput): Promise<UserDocument> {
    const normalizedUid = assertValidUid(uid);

    if (typeof data !== 'object' || data === null) {
      throw new AppError(400, 'Profile update payload must be an object', 'INVALID_PROFILE_UPDATE');
    }

    const rawPayload = data as Record<string, unknown>;
    const attemptedRestricted = RESTRICTED_PROFILE_FIELDS.filter(
      (field) => Object.prototype.hasOwnProperty.call(rawPayload, field) && rawPayload[field] !== undefined
    );

    if (attemptedRestricted.length > 0) {
      throw new AppError(
        400,
        `Cannot update restricted user field(s): ${attemptedRestricted.join(', ')}`,
        'RESTRICTED_FIELD_UPDATE'
      );
    }

    const updates: UpdateData<UserDocument> = {};
    let hasUpdatableField = false;

    if (Object.prototype.hasOwnProperty.call(data, 'fullName') && data.fullName !== undefined) {
      updates.fullName = normalizeFullName(data.fullName);
      hasUpdatableField = true;
    }

    if (
      Object.prototype.hasOwnProperty.call(data, 'profileImageUrl') &&
      data.profileImageUrl !== undefined
    ) {
      updates.profileImageUrl = normalizeProfileImageUrl(data.profileImageUrl);
      hasUpdatableField = true;
    }

    if (!hasUpdatableField) {
      throw new AppError(
        400,
        'At least one updatable profile field (fullName or profileImageUrl) must be provided',
        'EMPTY_PROFILE_UPDATE'
      );
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    return this.applyUpdateAndFetch(normalizedUid, updates);
  }

  /**
   * Updates the account lifecycle status (`ACTIVE` or `DISABLED`) for an existing user.
   */
  static async updateStatus(uid: string, status: UserStatus): Promise<UserDocument> {
    const normalizedUid = assertValidUid(uid);

    if (status !== 'ACTIVE' && status !== 'DISABLED') {
      throw new AppError(
        400,
        'Invalid account status. Expected "ACTIVE" or "DISABLED"',
        'INVALID_USER_STATUS'
      );
    }

    return this.applyUpdateAndFetch(normalizedUid, {
      status,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  private static async applyUpdateAndFetch(
    uid: string,
    updates: UpdateData<UserDocument>
  ): Promise<UserDocument> {
    const docRef = this.collection().doc(uid);
    try {
      await docRef.update(updates);
    } catch (error) {
      if (isFirestoreErrorCode(error, GrpcStatus.NOT_FOUND, 'not-found')) {
        throw new AppError(404, `User not found with UID: ${uid}`, 'USER_NOT_FOUND');
      }
      throw error;
    }

    const updatedSnapshot = await docRef.get();
    return toUserDocument(updatedSnapshot);
  }
}
