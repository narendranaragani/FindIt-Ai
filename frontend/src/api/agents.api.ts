import { request } from './client';
import type { AgentLog, AgentLogStatus, AgentType, PaginatedBy } from '../types/api';

export interface AgentLogFilters {
  page?: number;
  limit?: number;
  agentType?: AgentType;
  status?: AgentLogStatus;
}

export const agentsApi = {
  logs: (params: AgentLogFilters) => request<PaginatedBy<'logs', AgentLog>>({ method: 'GET', url: '/agents/logs', params }),
};
