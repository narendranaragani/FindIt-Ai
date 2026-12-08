import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { recoveryApi } from '../../api/recovery.api';
import { Card, Skeleton } from '../../components/common/ui';
import { ErrorState } from '../../components/common/States';
import { RecoveryPanel } from '../../components/recovery/RecoveryPanel';
import { ReportCard } from '../../components/reports/ReportCard';
import { qk, retryTransient, useReport } from '../../hooks/queries';

export default function RecoveryDetail() {
  const { recoveryId } = useParams<{ recoveryId: string }>();
  const query = useQuery({ queryKey: qk.recovery(recoveryId ?? ''), enabled: Boolean(recoveryId), queryFn: () => recoveryApi.get(recoveryId!), retry: retryTransient });
  const lost = useReport('lost', query.data?.lostItemId);
  const found = useReport('found', query.data?.foundItemId);

  if (query.isLoading) return <div className="space-y-4"><Skeleton className="h-8 w-40" /><Skeleton className="h-72" /></div>;
  if (query.error || !query.data) return <Card><ErrorState error={query.error} title="Recovery unavailable" onRetry={() => void query.refetch()} /></Card>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/app/recoveries" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900"><ArrowLeft className="size-4" aria-hidden /> Recoveries</Link>
      <RecoveryPanel recovery={query.data} />
      <div className="grid gap-3 sm:grid-cols-2">
        {lost.data && <ReportCard report={lost.data} />}
        {found.data && <ReportCard report={found.data} />}
      </div>
      <p className="text-sm"><Link className="font-medium text-brand-700 hover:underline" to={`/app/matches/${query.data.matchId}`}>View the match →</Link></p>
    </div>
  );
}
