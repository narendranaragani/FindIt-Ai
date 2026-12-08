import { AppError } from '../../types/errors.js';
import type {
  ListMatchesQuery,
  MatchConfidenceLevel,
  MatchStatus,
  RunMatchingInput,
} from './matching.types.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_ID_LENGTH = 260;

const VALID_MATCH_STATUSES = new Set<MatchStatus>(['PENDING', 'VERIFIED', 'REJECTED', 'COMPLETED']);
const VALID_CONFIDENCE_LEVELS = new Set<MatchConfidenceLevel>(['STRONG', 'POSSIBLE', 'LOW']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateRunMatchingInput(body: unknown): RunMatchingInput {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  const lostItemId = typeof body.lostItemId === 'string' ? body.lostItemId.trim() : undefined;
  const foundItemId = typeof body.foundItemId === 'string' ? body.foundItemId.trim() : undefined;

  if ((!lostItemId && !foundItemId) || (lostItemId && foundItemId)) {
    throw new AppError(
      400,
      'Provide exactly one of "lostItemId" or "foundItemId"',
      'INVALID_MATCHING_REQUEST'
    );
  }

  return {
    ...(lostItemId ? { lostItemId } : {}),
    ...(foundItemId ? { foundItemId } : {}),
  };
}

export function validateMatchIdParam(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new AppError(400, 'A valid matchId parameter is required', 'INVALID_MATCH_ID');
  }
  const trimmed = rawId.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ID_LENGTH || trimmed.includes('/')) {
    throw new AppError(400, 'Invalid matchId format', 'INVALID_MATCH_ID');
  }
  return trimmed;
}

export function validateListMatchesQuery(query: unknown): ListMatchesQuery {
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

  let status: MatchStatus | undefined;
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string' || !VALID_MATCH_STATUSES.has(query.status as MatchStatus)) {
      throw new AppError(
        400,
        'status filter must be one of: PENDING, VERIFIED, REJECTED, COMPLETED',
        'INVALID_STATUS_FILTER'
      );
    }
    status = query.status as MatchStatus;
  }

  let confidenceLevel: MatchConfidenceLevel | undefined;
  if (query.confidenceLevel !== undefined && query.confidenceLevel !== '') {
    if (
      typeof query.confidenceLevel !== 'string' ||
      !VALID_CONFIDENCE_LEVELS.has(query.confidenceLevel as MatchConfidenceLevel)
    ) {
      throw new AppError(
        400,
        'confidenceLevel filter must be one of: STRONG, POSSIBLE, LOW',
        'INVALID_CONFIDENCE_FILTER'
      );
    }
    confidenceLevel = query.confidenceLevel as MatchConfidenceLevel;
  }

  return {
    page,
    limit,
    ...(status ? { status } : {}),
    ...(confidenceLevel ? { confidenceLevel } : {}),
  };
}

export function validateUpdateMatchStatusInput(body: unknown): MatchStatus {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  if (typeof body.status !== 'string' || !VALID_MATCH_STATUSES.has(body.status as MatchStatus)) {
    throw new AppError(
      400,
      'status must be one of: PENDING, VERIFIED, REJECTED, COMPLETED',
      'INVALID_MATCH_STATUS'
    );
  }

  return body.status as MatchStatus;
}
