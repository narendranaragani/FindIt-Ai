import type { Timestamp } from 'firebase-admin/firestore';
import type { PaginationMeta } from '../../types/user.types.js';

export type AgentType = 'VISION' | 'MATCHING' | 'VERIFICATION' | 'RECOVERY';

export type AgentLogStatus = 'STARTED' | 'COMPLETED' | 'FAILED';

export interface AgentLogDocument {
  id: string;
  agentType: AgentType;
  action: string;
  status: AgentLogStatus;
  relatedEntityId: string;
  durationMs: number;
  errorCode: string | null;
  createdAt: Timestamp;
}

export interface AgentLogResponse {
  id: string;
  agentType: AgentType;
  action: string;
  status: AgentLogStatus;
  relatedEntityId: string;
  durationMs: number;
  errorCode: string | null;
  createdAt: string;
}

export interface CreateAgentLogInput {
  agentType: AgentType;
  action: string;
  status: AgentLogStatus;
  relatedEntityId: string;
  durationMs?: number;
  errorCode?: string | null;
}

export interface ListAgentLogsQuery {
  page: number;
  limit: number;
  agentType?: AgentType;
  status?: AgentLogStatus;
}

export interface PaginatedAgentLogsResult {
  logs: AgentLogDocument[];
  pagination: PaginationMeta;
}
