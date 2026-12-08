import type { PaginationMeta } from '../../types/user.types.js';
import { AgentLogModel } from './agentLog.model.js';
import { AppError } from '../../types/errors.js';
import type {
  AgentLogDocument,
  AgentType,
  AgentLogResponse,
  CreateAgentLogInput,
  ListAgentLogsQuery,
} from './agentLog.types.js';

export interface PaginatedAgentLogsResponse {
  logs: AgentLogResponse[];
  pagination: PaginationMeta;
}

function toAgentLogResponse(doc: AgentLogDocument): AgentLogResponse {
  return {
    id: doc.id,
    agentType: doc.agentType,
    action: doc.action,
    status: doc.status,
    relatedEntityId: doc.relatedEntityId,
    durationMs: doc.durationMs,
    errorCode: doc.errorCode,
    createdAt: doc.createdAt.toDate().toISOString(),
  };
}

/**
 * Lightweight, non-sensitive activity logger for AI and workflow agents.
 */
export class AgentLogService {
  static async record(input: CreateAgentLogInput): Promise<void> {
    try {
      await AgentLogModel.create(input);
    } catch (error) {
      console.error(
        `[AgentLogService] Failed to record ${input.agentType} log:`,
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  /**
   * Runs `fn`, recording STARTED, then COMPLETED or FAILED (with a safe error code and duration).
   */
  static async track<T>(
    agentType: AgentType,
    action: string,
    relatedEntityId: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const startMs = Date.now();
    await this.record({ agentType, action, status: 'STARTED', relatedEntityId });
    try {
      const result = await fn();
      await this.record({
        agentType,
        action,
        status: 'COMPLETED',
        relatedEntityId,
        durationMs: Date.now() - startMs,
      });
      return result;
    } catch (error) {
      await this.record({
        agentType,
        action,
        status: 'FAILED',
        relatedEntityId,
        durationMs: Date.now() - startMs,
        errorCode: error instanceof AppError ? error.code : 'UNEXPECTED_ERROR',
      });
      throw error;
    }
  }

  static async listLogs(query: ListAgentLogsQuery): Promise<PaginatedAgentLogsResponse> {
    const result = await AgentLogModel.findAll(query);
    return {
      logs: result.logs.map(toAgentLogResponse),
      pagination: result.pagination,
    };
  }
}
