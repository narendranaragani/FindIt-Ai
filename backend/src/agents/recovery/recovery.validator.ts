import { AppError } from '../../types/errors.js';
import type {
  ListRecoveriesQuery,
  ProposeHandoverInput,
  RecoveryRespondAction,
  RecoveryStatus,
  RespondHandoverInput,
} from './recovery.types.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_ID_LENGTH = 260;

const VALID_ACTIONS = new Set<RecoveryRespondAction>(['ACCEPT', 'COUNTER', 'CANCEL', 'DISPUTE']);
const VALID_STATUSES = new Set<RecoveryStatus>([
  'INITIATED',
  'PROPOSED',
  'ACCEPTED',
  'HANDED_OVER',
  'COMPLETED',
  'CANCELLED',
  'DISPUTED',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateLocationAndDate(
  location: unknown,
  dateTime: unknown
): { proposedLocation: string; proposedDateTime: Date } {
  if (typeof location !== 'string' || location.trim().length < 2 || location.trim().length > 200) {
    throw new AppError(
      400,
      'proposedLocation must be between 2 and 200 characters',
      'INVALID_HANDOVER_LOCATION'
    );
  }

  if (typeof dateTime !== 'string' || dateTime.trim().length === 0) {
    throw new AppError(
      400,
      'proposedDateTime must be a valid ISO-8601 date string',
      'INVALID_HANDOVER_DATETIME'
    );
  }

  const parsedDate = new Date(dateTime.trim());
  if (Number.isNaN(parsedDate.getTime())) {
    throw new AppError(
      400,
      'proposedDateTime must be a valid ISO-8601 date string',
      'INVALID_HANDOVER_DATETIME'
    );
  }

  const now = Date.now();
  if (parsedDate.getTime() < now - 5 * 60 * 1000 || parsedDate.getTime() > now + 365 * 24 * 60 * 60 * 1000) {
    throw new AppError(
      400,
      'proposedDateTime must be in the future and within one year',
      'INVALID_HANDOVER_DATETIME'
    );
  }

  return {
    proposedLocation: location.trim(),
    proposedDateTime: parsedDate,
  };
}

export function validateRecoveryIdParam(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new AppError(400, 'A valid recoveryId parameter is required', 'INVALID_RECOVERY_ID');
  }
  const trimmed = rawId.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ID_LENGTH || trimmed.includes('/')) {
    throw new AppError(400, 'Invalid recoveryId format', 'INVALID_RECOVERY_ID');
  }
  return trimmed;
}

export function validateProposeHandoverBody(body: unknown): ProposeHandoverInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  return validateLocationAndDate(body.proposedLocation, body.proposedDateTime);
}

export function validateRespondHandoverBody(body: unknown): RespondHandoverInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  if (typeof body.action !== 'string' || !VALID_ACTIONS.has(body.action as RecoveryRespondAction)) {
    throw new AppError(
      400,
      'action must be one of: ACCEPT, COUNTER, CANCEL, DISPUTE',
      'INVALID_RECOVERY_ACTION'
    );
  }

  const action = body.action as RecoveryRespondAction;
  if (action === 'COUNTER') {
    const proposal = validateLocationAndDate(body.proposedLocation, body.proposedDateTime);
    return { action, ...proposal };
  }

  return { action };
}

export function validateListRecoveriesQuery(query: unknown): ListRecoveriesQuery {
  if (!isPlainObject(query)) {
    return { page: DEFAULT_PAGE, limit: DEFAULT_LIMIT };
  }

  let page = DEFAULT_PAGE;
  if (query.page !== undefined && query.page !== '') {
    const parsed = Number(query.page);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new AppError(400, 'Query parameter "page" must be an integer >= 1', 'INVALID_PAGINATION_PAGE');
    }
    page = parsed;
  }

  let limit = DEFAULT_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_LIMIT) {
      throw new AppError(
        400,
        `Query parameter "limit" must be an integer between 1 and ${MAX_LIMIT}`,
        'INVALID_PAGINATION_LIMIT'
      );
    }
    limit = parsed;
  }

  let status: RecoveryStatus | undefined;
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string' || !VALID_STATUSES.has(query.status as RecoveryStatus)) {
      throw new AppError(
        400,
        'status filter must be one of: INITIATED, PROPOSED, ACCEPTED, HANDED_OVER, COMPLETED, CANCELLED, DISPUTED',
        'INVALID_STATUS_FILTER'
      );
    }
    status = query.status as RecoveryStatus;
  }

  return {
    page,
    limit,
    ...(status ? { status } : {}),
  };
}
