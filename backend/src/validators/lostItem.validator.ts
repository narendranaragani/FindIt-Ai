import { AppError } from '../types/errors.js';
import { parseAndValidateOwnedStoragePath } from './upload.validator.js';
import type {
  CreateLostItemInput,
  ListLostItemsQuery,
  LostItemStatus,
  UpdateLostItemInput,
} from '../types/lostItem.types.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_DOC_ID_LENGTH = 128;
const FUTURE_DATE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

const VALID_LOST_ITEM_STATUSES = new Set<LostItemStatus>([
  'OPEN',
  'MATCHED',
  'RECOVERED',
  'CLOSED',
]);

const SYSTEM_MANAGED_FIELDS = [
  'id',
  'userId',
  'status',
  'imageUrls',
  'createdAt',
  'updatedAt',
] as const;

const EDITABLE_FIELDS = new Set([
  'title',
  'description',
  'category',
  'brand',
  'color',
  'distinctiveFeatures',
  'lastSeenLocation',
  'lastSeenDate',
]);

const CREATE_ONLY_FIELDS = new Set(['imagePath']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNoSystemOrUnknownFields(
  body: Record<string, unknown>,
  restrictedErrorCode: string,
  unknownErrorCode: string,
  allowedExtra: ReadonlySet<string> = new Set()
): void {
  const restricted = SYSTEM_MANAGED_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined
  );
  if (restricted.length > 0) {
    throw new AppError(
      400,
      `System-managed field(s) cannot be set or modified directly: ${restricted.join(', ')}`,
      restrictedErrorCode
    );
  }

  const unknown = Object.keys(body).filter(
    (key) => !EDITABLE_FIELDS.has(key) && !allowedExtra.has(key) && body[key] !== undefined
  );
  if (unknown.length > 0) {
    throw new AppError(400, `Unsupported field(s): ${unknown.join(', ')}`, unknownErrorCode);
  }
}

function validateRequiredText(
  value: unknown,
  fieldName: string,
  minLen: number,
  maxLen: number,
  errorCode: string
): string {
  if (typeof value !== 'string') {
    throw new AppError(400, `${fieldName} is required and must be a string`, errorCode);
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new AppError(
      400,
      `${fieldName} must be between ${minLen} and ${maxLen} characters`,
      errorCode
    );
  }
  return trimmed;
}

function validateOptionalText(
  value: unknown,
  fieldName: string,
  maxLen: number,
  errorCode: string
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new AppError(400, `${fieldName} must be a string or null`, errorCode);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLen) {
    throw new AppError(400, `${fieldName} cannot exceed ${maxLen} characters`, errorCode);
  }
  return trimmed;
}

function validateLastSeenDate(value: unknown): Date {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(
      400,
      'lastSeenDate is required and must be a valid ISO-8601 date string',
      'INVALID_LAST_SEEN_DATE'
    );
  }

  const parsedDate = new Date(value.trim());
  if (Number.isNaN(parsedDate.getTime())) {
    throw new AppError(
      400,
      'lastSeenDate must be a valid ISO-8601 date string',
      'INVALID_LAST_SEEN_DATE'
    );
  }

  if (parsedDate.getTime() > Date.now() + FUTURE_DATE_TOLERANCE_MS) {
    throw new AppError(
      400,
      'lastSeenDate cannot be in the future',
      'INVALID_LAST_SEEN_DATE'
    );
  }

  return parsedDate;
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
    throw new AppError(400, `Query parameter "${fieldName}" cannot exceed ${maxValue}`, errorCode);
  }

  return parsed;
}

/**
 * Validates and normalizes `POST /api/v1/lost-items` payload.
 */
export function validateCreateLostItemInput(body: unknown): CreateLostItemInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  assertNoSystemOrUnknownFields(body, 'RESTRICTED_FIELD', 'INVALID_LOST_ITEM_FIELDS', CREATE_ONLY_FIELDS);

  return {
    ...(body.imagePath !== undefined
      ? { imagePath: parseAndValidateOwnedStoragePath(body.imagePath).storagePath }
      : {}),
    title: validateRequiredText(body.title, 'title', 3, 120, 'INVALID_TITLE'),
    description: validateRequiredText(body.description, 'description', 10, 2000, 'INVALID_DESCRIPTION'),
    category: validateRequiredText(body.category, 'category', 2, 50, 'INVALID_CATEGORY'),
    brand: validateOptionalText(body.brand, 'brand', 80, 'INVALID_BRAND'),
    color: validateRequiredText(body.color, 'color', 2, 50, 'INVALID_COLOR'),
    distinctiveFeatures: validateOptionalText(
      body.distinctiveFeatures,
      'distinctiveFeatures',
      500,
      'INVALID_DISTINCTIVE_FEATURES'
    ),
    lastSeenLocation: validateRequiredText(
      body.lastSeenLocation,
      'lastSeenLocation',
      2,
      200,
      'INVALID_LAST_SEEN_LOCATION'
    ),
    lastSeenDate: validateLastSeenDate(body.lastSeenDate),
  };
}

/**
 * Validates and normalizes `PATCH /api/v1/lost-items/:id` payload.
 */
export function validateUpdateLostItemInput(body: unknown): UpdateLostItemInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  assertNoSystemOrUnknownFields(body, 'RESTRICTED_FIELD_UPDATE', 'INVALID_LOST_ITEM_UPDATE');

  const input: UpdateLostItemInput = {};
  let hasUpdatableField = false;

  if (Object.prototype.hasOwnProperty.call(body, 'title') && body.title !== undefined) {
    input.title = validateRequiredText(body.title, 'title', 3, 120, 'INVALID_TITLE');
    hasUpdatableField = true;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'description') && body.description !== undefined) {
    input.description = validateRequiredText(
      body.description,
      'description',
      10,
      2000,
      'INVALID_DESCRIPTION'
    );
    hasUpdatableField = true;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'category') && body.category !== undefined) {
    input.category = validateRequiredText(body.category, 'category', 2, 50, 'INVALID_CATEGORY');
    hasUpdatableField = true;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'brand') && body.brand !== undefined) {
    input.brand = validateOptionalText(body.brand, 'brand', 80, 'INVALID_BRAND');
    hasUpdatableField = true;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'color') && body.color !== undefined) {
    input.color = validateRequiredText(body.color, 'color', 2, 50, 'INVALID_COLOR');
    hasUpdatableField = true;
  }

  if (
    Object.prototype.hasOwnProperty.call(body, 'distinctiveFeatures') &&
    body.distinctiveFeatures !== undefined
  ) {
    input.distinctiveFeatures = validateOptionalText(
      body.distinctiveFeatures,
      'distinctiveFeatures',
      500,
      'INVALID_DISTINCTIVE_FEATURES'
    );
    hasUpdatableField = true;
  }

  if (
    Object.prototype.hasOwnProperty.call(body, 'lastSeenLocation') &&
    body.lastSeenLocation !== undefined
  ) {
    input.lastSeenLocation = validateRequiredText(
      body.lastSeenLocation,
      'lastSeenLocation',
      2,
      200,
      'INVALID_LAST_SEEN_LOCATION'
    );
    hasUpdatableField = true;
  }

  if (
    Object.prototype.hasOwnProperty.call(body, 'lastSeenDate') &&
    body.lastSeenDate !== undefined
  ) {
    input.lastSeenDate = validateLastSeenDate(body.lastSeenDate);
    hasUpdatableField = true;
  }

  if (!hasUpdatableField) {
    throw new AppError(
      400,
      'At least one editable lost item field must be provided',
      'EMPTY_LOST_ITEM_UPDATE'
    );
  }

  return input;
}

/**
 * Validates pagination and filter parameters for `GET /api/v1/lost-items`.
 */
export function validateListLostItemsQuery(query: unknown): ListLostItemsQuery {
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

  let category: string | undefined;
  if (query.category !== undefined && query.category !== '') {
    if (typeof query.category !== 'string' || query.category.trim().length < 2) {
      throw new AppError(400, 'Category filter must be at least 2 characters', 'INVALID_CATEGORY_FILTER');
    }
    category = query.category.trim();
  }

  let status: LostItemStatus | undefined;
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string' || !VALID_LOST_ITEM_STATUSES.has(query.status as LostItemStatus)) {
      throw new AppError(
        400,
        'Status filter must be one of: OPEN, MATCHED, RECOVERED, CLOSED',
        'INVALID_STATUS_FILTER'
      );
    }
    status = query.status as LostItemStatus;
  }

  let userId: string | undefined;
  if (query.userId !== undefined && query.userId !== '') {
    if (typeof query.userId !== 'string' || query.userId.trim().length === 0) {
      throw new AppError(400, 'userId filter must be a non-empty string', 'INVALID_USER_ID_FILTER');
    }
    userId = query.userId.trim();
  }

  return {
    page,
    limit,
    ...(category ? { category } : {}),
    ...(status ? { status } : {}),
    ...(userId ? { userId } : {}),
  };
}

/**
 * Validates a Firestore lost item document ID route parameter.
 */
export function validateLostItemIdParam(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new AppError(400, 'A valid lost item ID is required', 'INVALID_LOST_ITEM_ID');
  }

  const trimmed = rawId.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_DOC_ID_LENGTH ||
    trimmed.includes('/') ||
    trimmed === '.' ||
    trimmed === '..'
  ) {
    throw new AppError(400, 'Invalid lost item ID format', 'INVALID_LOST_ITEM_ID');
  }

  return trimmed;
}
