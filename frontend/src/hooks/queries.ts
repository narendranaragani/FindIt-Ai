import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { foundItemsApi } from '../api/foundItems.api';
import { lostItemsApi } from '../api/lostItems.api';
import { matchesApi, type MatchFilters } from '../api/matches.api';
import { recoveryApi, type RecoveryFilters } from '../api/recovery.api';
import { verificationApi } from '../api/verification.api';
import { ApiError } from '../api/client';
import type { Match, Report, ReportKind } from '../types/api';
import { foundToReport, lostToReport } from '../utils/reports';

export const qk = {
  lost: (params: object) => ['lost-items', params] as const,
  found: (params: object) => ['found-items', params] as const,
  report: (kind: ReportKind, id: string) => ['report', kind, id] as const,
  matches: (params: object) => ['matches', 'list', params] as const,
  match: (id: string) => ['matches', 'detail', id] as const,
  verification: (id: string) => ['verification', id] as const,
  recovery: (id: string) => ['recovery', id] as const,
  recoveries: (params: object) => ['recoveries', 'list', params] as const,
};

/** Never retry on 4xx: those are deterministic (not found, forbidden, validation). */
export const retryTransient = (count: number, error: unknown): boolean =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2;

export function useReport(kind: ReportKind, id: string | undefined) {
  return useQuery<Report>({
    queryKey: qk.report(kind, id ?? ''),
    enabled: Boolean(id),
    retry: retryTransient,
    queryFn: async () =>
      kind === 'lost' ? lostToReport(await lostItemsApi.get(id!)) : foundToReport(await foundItemsApi.get(id!)),
  });
}

export function useMatches(filters: MatchFilters) {
  return useQuery({
    queryKey: qk.matches(filters),
    queryFn: () => matchesApi.list(filters),
    placeholderData: keepPreviousData,
    retry: retryTransient,
  });
}

export function useMatch(id: string | undefined) {
  return useQuery({
    queryKey: qk.match(id ?? ''),
    enabled: Boolean(id),
    queryFn: () => matchesApi.get(id!),
    retry: retryTransient,
  });
}

/** Loads both reports referenced by a match (cached and shared across cards). */
export function useMatchReports(match: Pick<Match, 'lostItemId' | 'foundItemId'> | undefined) {
  const lost = useReport('lost', match?.lostItemId);
  const found = useReport('found', match?.foundItemId);
  return { lost, found };
}

/** Loads the verification session of a match; a missing session (404) is a normal state, not an error. */
export function useVerificationSession(matchId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.verification(matchId ?? ''),
    enabled: Boolean(matchId) && enabled,
    retry: retryTransient,
    queryFn: async () => {
      try {
        return await verificationApi.get(matchId!);
      } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
        throw error;
      }
    },
  });
}

export function useRecoveryForMatch(matchId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.recovery(matchId ?? ''),
    enabled: Boolean(matchId) && enabled,
    retry: retryTransient,
    queryFn: async () => {
      try {
        return await recoveryApi.get(matchId!);
      } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
        throw error;
      }
    },
  });
}

export function useRecoveries(filters: RecoveryFilters) {
  return useQuery({
    queryKey: qk.recoveries(filters),
    queryFn: () => recoveryApi.list(filters),
    placeholderData: keepPreviousData,
    retry: retryTransient,
  });
}
