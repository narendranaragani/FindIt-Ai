import { AppError } from '../types/errors.js';
import type {
  ListUsersQuery,
  UpdateUserProfileInput,
  UserRole,
  UserStatus,
} from '../types/user.types.js';

const MIN_FULL_NAME_LENGTH = 2;
const MAX_FULL_NAME_LENGTH = 100;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_UID_LENGTH = 128;

const RESTRICTED_PROFILE_FIELDS = ['uid', 'email', 'role', 'status', 'createdAt', 'updatedAt'] as const;
const ALLOWED_PROFILE_FIELDS = new Set(['fullName', 'profileImageUrl']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePositiveIntegerQuery(
  rawValue: unknown,
  defaultValue: number,
  fieldName: string,
  errorCode: string,
  maxValue?: number
): number {
  if (rawValue === undefined || rawValue === '') {
    return defaultValue;
  }

  if (typeof rawValue !== 'string' && typeof rawValue !== 'number') {
    throw new AppError(400, `Query parameter "${fieldName}" must be a positive integer`, errorCode);
  }

  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError(400, `Query parameter "${fieldName}" must be an integer >= 1`, errorCode);
  }

  if (maxValue !== undefined && parsed > maxValue) {
    throw new AppError(
      400,
      `Query parameter "${fieldName}" cannot exceed ${maxValue}`,
      errorCode
    );
  }

  return parsed;
}

/**
 * Validates and normalizes `PATCH /api/v1/users/me` input.
 * Allows updating `fullName` and `profileImageUrl` only.
 */
export function validateUpdateMeInput(body: unknown): UpdateUserProfileInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  const restrictedFields = RESTRICTED_PROFILE_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined
  );
  if (restrictedFields.length > 0) {
    throw new AppError(
      400,
      `Restricted field(s) cannot be modified via profile update: ${restrictedFields.join(', ')}`,
      'RESTRICTED_FIELD_UPDATE'
    );
  }

  const unknownFields = Object.keys(body).filter(
    (key) => !ALLOWED_PROFILE_FIELDS.has(key) && body[key] !== undefined
  );
  if (unknownFields.length > 0) {
    throw new AppError(
      400,
      `Unsupported profile field(s): ${unknownFields.join(', ')}`,
      'INVALID_PROFILE_UPDATE'
    );
  }

  const input: UpdateUserProfileInput = {};
  let hasField = false;

  if (Object.prototype.hasOwnProperty.call(body, 'fullName') && body.fullName !== undefined) {
    if (typeof body.fullName !== 'string') {
      throw new AppError(400, 'fullName must be a string', 'INVALID_FULL_NAME');
    }
    const trimmedName = body.fullName.trim();
    if (trimmedName.length < MIN_FULL_NAME_LENGTH || trimmedName.length > MAX_FULL_NAME_LENGTH) {
      throw new AppError(
        400,
        `Full name must be between ${MIN_FULL_NAME_LENGTH} and ${MAX_FULL_NAME_LENGTH} characters`,
        'INVALID_FULL_NAME'
      );
    }
    input.fullName = trimmedName;
    hasField = true;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'profileImageUrl') && body.profileImageUrl !== undefined) {
    if (body.profileImageUrl === null) {
      input.profileImageUrl = null;
      hasField = true;
    } else if (typeof body.profileImageUrl === 'string') {
      const trimmedUrl = body.profileImageUrl.trim();
      if (trimmedUrl.length === 0) {
        input.profileImageUrl = null;
      } else {
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(trimmedUrl);
        } catch {
          throw new AppError(400, 'profileImageUrl must be a valid URL', 'INVALID_PROFILE_IMAGE_URL');
        }
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          throw new AppError(
            400,
            'profileImageUrl must use http or https protocol',
            'INVALID_PROFILE_IMAGE_URL'
          );
        }
        input.profileImageUrl = trimmedUrl;
      }
      hasField = true;
    } else {
      throw new AppError(400, 'profileImageUrl must be a URL string or null', 'INVALID_PROFILE_IMAGE_URL');
    }
  }

  if (!hasField) {
    throw new AppError(
      400,
      'At least one updatable field (fullName or profileImageUrl) must be provided',
      'EMPTY_PROFILE_UPDATE'
    );
  }

  return input;
}

/**
 * Validates pagination and filter parameters for `GET /api/v1/users`.
 */
export function validateListUsersQuery(query: unknown): ListUsersQuery {
  if (!isPlainObject(query)) {
    return { page: DEFAULT_PAGE, limit: DEFAULT_LIMIT };
  }

  const page = parsePositiveIntegerQuery(query.page, DEFAULT_PAGE, 'page', 'INVALID_PAGINATION_PAGE');
  const limit = parsePositiveIntegerQuery(
    query.limit,
    DEFAULT_LIMIT,
    'limit',
    'INVALID_PAGINATION_LIMIT',
    MAX_LIMIT
  );

  let role: UserRole | undefined;
  if (query.role !== undefined && query.role !== '') {
    if (query.role !== 'USER' && query.role !== 'ADMIN') {
      throw new AppError(400, 'Role filter must be "USER" or "ADMIN"', 'INVALID_ROLE_FILTER');
    }
    role = query.role;
  }

  let status: UserStatus | undefined;
  if (query.status !== undefined && query.status !== '') {
    if (query.status !== 'ACTIVE' && query.status !== 'DISABLED') {
      throw new AppError(400, 'Status filter must be "ACTIVE" or "DISABLED"', 'INVALID_STATUS_FILTER');
    }
    status = query.status;
  }

  return {
    page,
    limit,
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
  };
}

/**
 * Validates the `:uid` route parameter.
 */
export function validateUidParam(rawUid: unknown): string {
  if (typeof rawUid !== 'string') {
    throw new AppError(400, 'A valid user UID parameter is required', 'INVALID_USER_UID');
  }

  const trimmedUid = rawUid.trim();
  if (trimmedUid.length === 0 || trimmedUid.length > MAX_UID_LENGTH || trimmedUid.includes('/')) {
    throw new AppError(400, 'Invalid user UID format', 'INVALID_USER_UID');
  }

  return trimmedUid;
}

/**
 * Validates the request body for `PATCH /api/v1/users/:uid/status`.
 */
export function validateUpdateStatusInput(body: unknown): UserStatus {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  const extraFields = Object.keys(body).filter((key) => key !== 'status' && body[key] !== undefined);
  if (extraFields.length > 0) {
    throw new AppError(
      400,
      `Unsupported field(s) in status update: ${extraFields.join(', ')}`,
      'INVALID_STATUS_UPDATE'
    );
  }

  if (body.status !== 'ACTIVE' && body.status !== 'DISABLED') {
    throw new AppError(
      400,
      'Invalid account status. Expected "ACTIVE" or "DISABLED"',
      'INVALID_USER_STATUS'
    );
  }

  return body.status;
}
