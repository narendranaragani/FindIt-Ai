import { AppError } from '../types/errors.js';
import { parseAndValidateOwnedStoragePath } from './upload.validator.js';
import type {
  CreateFoundItemInput,
  FoundItemPrivateDetailInput,
  FoundItemStatus,
  ListFoundItemsQuery,
  UpdateFoundItemInput,
} from '../types/foundItem.types.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_DOC_ID_LENGTH = 128;
const FUTURE_DATE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

const VALID_FOUND_ITEM_STATUSES = new Set<FoundItemStatus>([
  'AVAILABLE',
  'CLAIMED',
  'RETURNED',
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
  'foundLocation',
  'foundDate',
  'privateDetails',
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

const MAX_PRIVATE_DETAILS = 3;

/**
 * Validates finder-only verification details: up to 3 { question, answer } pairs that are
 * NOT part of the public report. Used later to challenge a claimant.
 */
function validatePrivateDetails(value: unknown): FoundItemPrivateDetailInput[] {
  if (!Array.isArray(value) || value.length > MAX_PRIVATE_DETAILS) {
    throw new AppError(
      400,
      `privateDetails must be an array of at most ${MAX_PRIVATE_DETAILS} { question, answer } objects`,
      'INVALID_PRIVATE_DETAILS'
    );
  }
  return value.map((entry) => {
    if (!isPlainObject(entry)) {
      throw new AppError(400, 'Each private detail must be an object', 'INVALID_PRIVATE_DETAILS');
    }
    return {
      question: validateRequiredText(entry.question, 'privateDetails.question', 5, 200, 'INVALID_PRIVATE_DETAILS'),
      answer: validateRequiredText(entry.answer, 'privateDetails.answer', 2, 200, 'INVALID_PRIVATE_DETAILS'),
    };
  });
}

function validateFoundDate(value: unknown): Date {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(
      400,
      'foundDate is required and must be a valid ISO-8601 date string',
      'INVALID_FOUND_DATE'
    );
  }

  const parsedDate = new Date(value.trim());
  if (Number.isNaN(parsedDate.getTime())) {
    throw new AppError(
      400,
      'foundDate must be a valid ISO-8601 date string',
      'INVALID_FOUND_DATE'
    );
  }

  if (parsedDate.getTime() > Date.now() + FUTURE_DATE_TOLERANCE_MS) {
    throw new AppError(400, 'foundDate cannot be in the future', 'INVALID_FOUND_DATE');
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
 * Validates and normalizes `POST /api/v1/found-items` payload.
 */
export function validateCreateFoundItemInput(body: unknown): CreateFoundItemInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  assertNoSystemOrUnknownFields(body, 'RESTRICTED_FIELD', 'INVALID_FOUND_ITEM_FIELDS', CREATE_ONLY_FIELDS);

  return {
    ...(body.privateDetails !== undefined
      ? { privateDetails: validatePrivateDetails(body.privateDetails) }
      : {}),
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
    foundLocation: validateRequiredText(
      body.foundLocation,
      'foundLocation',
      2,
      200,
      'INVALID_FOUND_LOCATION'
    ),
    foundDate: validateFoundDate(body.foundDate),
  };
}

/**
 * Validates and normalizes `PATCH /api/v1/found-items/:id` payload.
 */
export function validateUpdateFoundItemInput(body: unknown): UpdateFoundItemInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  assertNoSystemOrUnknownFields(body, 'RESTRICTED_FIELD_UPDATE', 'INVALID_FOUND_ITEM_UPDATE');

  const input: UpdateFoundItemInput = {};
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

  if (Object.prototype.hasOwnProperty.call(body, 'foundLocation') && body.foundLocation !== undefined) {
    input.foundLocation = validateRequiredText(
      body.foundLocation,
      'foundLocation',
      2,
      200,
      'INVALID_FOUND_LOCATION'
    );
    hasUpdatableField = true;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'foundDate') && body.foundDate !== undefined) {
    input.foundDate = validateFoundDate(body.foundDate);
    hasUpdatableField = true;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'privateDetails') && body.privateDetails !== undefined) {
    input.privateDetails = validatePrivateDetails(body.privateDetails);
    hasUpdatableField = true;
  }

  if (!hasUpdatableField) {
    throw new AppError(
      400,
      'At least one editable found item field must be provided',
      'EMPTY_FOUND_ITEM_UPDATE'
    );
  }

  return input;
}

/**
 * Validates pagination and filter parameters for `GET /api/v1/found-items`.
 */
export function validateListFoundItemsQuery(query: unknown): ListFoundItemsQuery {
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

  let status: FoundItemStatus | undefined;
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string' || !VALID_FOUND_ITEM_STATUSES.has(query.status as FoundItemStatus)) {
      throw new AppError(
        400,
        'Status filter must be one of: AVAILABLE, CLAIMED, RETURNED, CLOSED',
        'INVALID_STATUS_FILTER'
      );
    }
    status = query.status as FoundItemStatus;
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
 * Validates a Firestore found item document ID route parameter.
 */
export function validateFoundItemIdParam(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new AppError(400, 'A valid found item ID is required', 'INVALID_FOUND_ITEM_ID');
  }

  const trimmed = rawId.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_DOC_ID_LENGTH ||
    trimmed.includes('/') ||
    trimmed === '.' ||
    trimmed === '..'
  ) {
    throw new AppError(400, 'Invalid found item ID format', 'INVALID_FOUND_ITEM_ID');
  }

  return trimmed;
}
