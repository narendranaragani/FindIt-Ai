import type { Request } from 'express';
import { AppError } from '../types/errors.js';
import type { RegisterInput } from '../types/auth.types.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_FULL_NAME_LENGTH = 2;
const MAX_FULL_NAME_LENGTH = 100;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const FORBIDDEN_REGISTRATION_FIELDS = ['role', 'status', 'uid'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates and normalizes the request payload for user registration.
 */
export function validateRegisterInput(body: unknown): RegisterInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  const forbiddenFields = FORBIDDEN_REGISTRATION_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined
  );
  if (forbiddenFields.length > 0) {
    throw new AppError(
      400,
      `Restricted field(s) cannot be set during registration: ${forbiddenFields.join(', ')}`,
      'RESTRICTED_REGISTRATION_FIELD'
    );
  }

  if (typeof body.fullName !== 'string') {
    throw new AppError(400, 'Full name is required', 'INVALID_FULL_NAME');
  }
  const fullName = body.fullName.trim();
  if (fullName.length < MIN_FULL_NAME_LENGTH || fullName.length > MAX_FULL_NAME_LENGTH) {
    throw new AppError(
      400,
      `Full name must be between ${MIN_FULL_NAME_LENGTH} and ${MAX_FULL_NAME_LENGTH} characters`,
      'INVALID_FULL_NAME'
    );
  }

  if (typeof body.email !== 'string') {
    throw new AppError(400, 'Email is required', 'INVALID_EMAIL');
  }
  const email = body.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'A valid email address is required', 'INVALID_EMAIL');
  }

  if (typeof body.password !== 'string') {
    throw new AppError(400, 'Password is required', 'INVALID_PASSWORD');
  }
  if (body.password.length < MIN_PASSWORD_LENGTH || body.password.length > MAX_PASSWORD_LENGTH) {
    throw new AppError(
      400,
      `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`,
      'INVALID_PASSWORD'
    );
  }

  let profileImageUrl: string | null = null;
  if (body.profileImageUrl !== undefined && body.profileImageUrl !== null) {
    if (typeof body.profileImageUrl !== 'string') {
      throw new AppError(400, 'profileImageUrl must be a valid URL string', 'INVALID_PROFILE_IMAGE_URL');
    }
    const trimmedUrl = body.profileImageUrl.trim();
    if (trimmedUrl.length > 0) {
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
      profileImageUrl = trimmedUrl;
    }
  }

  return {
    fullName,
    email,
    password: body.password,
    profileImageUrl,
  };
}

/**
 * Extracts a Firebase ID token from the Authorization Bearer header.
 */
export function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    throw new AppError(401, 'Authorization header is required', 'AUTH_TOKEN_MISSING');
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || parts[1].length === 0) {
    throw new AppError(
      401,
      'Authorization header must follow the format: Bearer <token>',
      'INVALID_AUTH_HEADER'
    );
  }

  return parts[1];
}

/**
 * Extracts a Firebase ID token from either the Authorization Bearer header or `req.body.idToken`.
 */
export function extractLoginIdToken(req: Request): string {
  if (req.headers.authorization) {
    return extractBearerToken(req);
  }

  if (isPlainObject(req.body) && typeof req.body.idToken === 'string' && req.body.idToken.trim().length > 0) {
    return req.body.idToken.trim();
  }

  throw new AppError(
    400,
    'A Firebase ID token is required via body.idToken or Authorization Bearer header',
    'ID_TOKEN_REQUIRED'
  );
}
