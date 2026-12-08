import { request } from './client';
import type { PaginatedBy, Recovery, RecoveryRespondAction, RecoveryStatus } from '../types/api';

export interface RecoveryFilters {
  page?: number;
  limit?: number;
  status?: RecoveryStatus;
}

const base = (id: string) => `/agents/recovery/${encodeURIComponent(id)}`;

export const recoveryApi = {
  list: (params: RecoveryFilters) =>
    request<PaginatedBy<'recoveries', Recovery>>({ method: 'GET', url: '/recoveries', params }),
  /** A match has at most one recovery whose id equals the match id. */
  get: (recoveryId: string) =>
    request<{ recovery: Recovery }>({ method: 'GET', url: base(recoveryId) }).then((d) => d.recovery),
  start: (matchId: string) =>
    request<{ recovery: Recovery }>({ method: 'POST', url: `${base(matchId)}/start` }).then((d) => d.recovery),
  propose: (id: string, input: { proposedLocation: string; proposedDateTime: string }) =>
    request<{ recovery: Recovery }>({ method: 'PATCH', url: `${base(id)}/propose`, data: input }).then((d) => d.recovery),
  respond: (
    id: string,
    input: { action: RecoveryRespondAction; proposedLocation?: string; proposedDateTime?: string }
  ) => request<{ recovery: Recovery }>({ method: 'PATCH', url: `${base(id)}/respond`, data: input }).then((d) => d.recovery),
  confirm: (id: string) =>
    request<{ recovery: Recovery }>({ method: 'PATCH', url: `${base(id)}/confirm` }).then((d) => d.recovery),
};
