import { request } from './client';
import type { Match, MatchConfidence, MatchStatus, PaginatedBy } from '../types/api';

export interface MatchFilters {
  page?: number;
  limit?: number;
  status?: MatchStatus;
  confidenceLevel?: MatchConfidence;
}

export const matchesApi = {
  list: (params: MatchFilters) => request<PaginatedBy<'matches', Match>>({ method: 'GET', url: '/matches', params }),
  get: (id: string) =>
    request<{ match: Match }>({ method: 'GET', url: `/matches/${encodeURIComponent(id)}` }).then((d) => d.match),
  reject: (id: string) =>
    request<{ match: Match }>({
      method: 'PATCH',
      url: `/matches/${encodeURIComponent(id)}/status`,
      data: { status: 'REJECTED' },
    }).then((d) => d.match),
  setStatus: (id: string, status: MatchStatus) =>
    request<{ match: Match }>({
      method: 'PATCH',
      url: `/matches/${encodeURIComponent(id)}/status`,
      data: { status },
    }).then((d) => d.match),
  run: (target: { lostItemId: string } | { foundItemId: string }) =>
    request<{ matches: Match[] }>({ method: 'POST', url: '/agents/matching/run', data: target }).then((d) => d.matches),
};
