import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock } from 'lucide-react';
import { useReport } from '../../hooks/queries';
import type { Recovery } from '../../types/api';
import { formatDateTime } from '../../utils/format';
import { RecoveryStatusBadge } from '../common/Badges';
import { Skeleton } from '../common/ui';

export function RecoveryRow({ recovery, to }: { recovery: Recovery; to: string }) {
  const lost = useReport('lost', recovery.lostItemId);
  const found = useReport('found', recovery.foundItemId);
  return (
    <Link to={to} className="flex flex-col gap-2 px-4 py-3.5 hover:bg-ink-50 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        {lost.data ? <p className="truncate text-sm font-medium text-ink-900">{lost.data.title}</p> : lost.isLoading ? <Skeleton className="h-4 w-40" /> : <p className="text-sm text-ink-500">Report unavailable</p>}
        <p className="truncate text-xs text-ink-500">{found.data ? `Found as “${found.data.title}”` : ' '}</p>
      </div>
      {recovery.proposedDateTime && <p className="flex items-center gap-1.5 text-xs text-ink-500"><CalendarClock className="size-3.5" aria-hidden />{formatDateTime(recovery.proposedDateTime)}</p>}
      <RecoveryStatusBadge status={recovery.status} />
      <ArrowRight className="hidden size-4 text-ink-300 sm:block" aria-hidden />
    </Link>
  );
}
