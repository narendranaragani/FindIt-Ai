import { useQuery } from '@tanstack/react-query';
import { matchesApi } from '../api/matches.api';
import { recoveryApi } from '../api/recovery.api';
import { retryTransient } from './queries';

const CLOSED = ['COMPLETED', 'CANCELLED', 'DISPUTED'];

/**
 * Real "needs your attention" counts derived from existing endpoints.
 * (The backend has no notifications service, so nothing is invented.)
 * Shares cache keys with the dashboard.
 */
export function useAttention() {
  const matches = useQuery({ queryKey: ['dash', 'matches'], queryFn: () => matchesApi.list({ status: 'PENDING', limit: 3 }), retry: retryTransient, staleTime: 60_000 });
  const recoveries = useQuery({ queryKey: ['dash', 'recoveries'], queryFn: () => recoveryApi.list({ limit: 20 }), retry: retryTransient, staleTime: 60_000 });
  const pendingMatches = matches.data?.pagination.total ?? 0;
  const activeRecoveries = (recoveries.data?.recoveries ?? []).filter((r) => !CLOSED.includes(r.status)).length;
  return { pendingMatches, activeRecoveries, total: pendingMatches + activeRecoveries, loading: matches.isLoading || recoveries.isLoading, error: matches.isError && recoveries.isError };
}
