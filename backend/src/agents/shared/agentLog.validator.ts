import { AppError } from '../../types/errors.js';
import type { AgentLogStatus, AgentType, ListAgentLogsQuery } from './agentLog.types.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const VALID_AGENT_TYPES = new Set<AgentType>(['VISION', 'MATCHING', 'VERIFICATION', 'RECOVERY']);
const VALID_LOG_STATUSES = new Set<AgentLogStatus>(['STARTED', 'COMPLETED', 'FAILED']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateListAgentLogsQuery(query: unknown): ListAgentLogsQuery {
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

  let agentType: AgentType | undefined;
  if (query.agentType !== undefined && query.agentType !== '') {
    if (typeof query.agentType !== 'string' || !VALID_AGENT_TYPES.has(query.agentType as AgentType)) {
      throw new AppError(
        400,
        'agentType filter must be one of: VISION, MATCHING, VERIFICATION, RECOVERY',
        'INVALID_AGENT_TYPE_FILTER'
      );
    }
    agentType = query.agentType as AgentType;
  }

  let status: AgentLogStatus | undefined;
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string' || !VALID_LOG_STATUSES.has(query.status as AgentLogStatus)) {
      throw new AppError(
        400,
        'status filter must be one of: STARTED, COMPLETED, FAILED',
        'INVALID_LOG_STATUS_FILTER'
      );
    }
    status = query.status as AgentLogStatus;
  }

  return {
    page,
    limit,
    ...(agentType ? { agentType } : {}),
    ...(status ? { status } : {}),
  };
}
