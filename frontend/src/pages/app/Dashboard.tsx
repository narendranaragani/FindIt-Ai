import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bell, HandHeart, PackageCheck, PackageSearch, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { matchesApi } from '../../api/matches.api';
import { recoveryApi } from '../../api/recovery.api';
import { Button, Card, CardHeader, Skeleton } from '../../components/common/ui';
import { EmptyState, ErrorState, PageHeader } from '../../components/common/States';
import { MatchCard } from '../../components/matches/MatchCard';
import { RecoveryRow } from '../../components/recovery/RecoveryRow';
import { ReportsOverviewChart } from '../../components/reports/ReportsOverviewChart';
import { ReportCard } from '../../components/reports/ReportCard';
import { useAuth } from '../../context/AuthContext';
import { retryTransient } from '../../hooks/queries';
import { foundToReport, lostToReport } from '../../utils/reports';

function Stat({ label, value, icon: Icon, loading, to }: { label: string; value: number | undefined; icon: typeof Sparkles; loading: boolean; to: string }) {
  return (
    <Link to={to} className="group rounded-xl">
      <Card className="p-4 transition-shadow group-hover:shadow-pop">
        <div className="flex items-center justify-between">
          <p className="text-sm text-ink-500">{label}</p>
          <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon className="size-4" aria-hidden /></span>
        </div>
        {loading ? <Skeleton className="mt-3 h-8 w-14" /> : <p className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">{value ?? '—'}</p>}
      </Card>
    </Link>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const uid = user!.uid;

  const lost = useQuery({ queryKey: ['dash', 'lost', uid], queryFn: () => lostItemsApi.list({ userId: uid, limit: 5 }), retry: retryTransient });
  const found = useQuery({ queryKey: ['dash', 'found', uid], queryFn: () => foundItemsApi.list({ userId: uid, limit: 5 }), retry: retryTransient });
  const matches = useQuery({ queryKey: ['dash', 'matches'], queryFn: () => matchesApi.list({ status: 'PENDING', limit: 3 }), retry: retryTransient });
  const completed = useQuery({ queryKey: ['dash', 'completed'], queryFn: () => recoveryApi.list({ status: 'COMPLETED', limit: 1 }), retry: retryTransient });
  const recoveries = useQuery({ queryKey: ['dash', 'recoveries'], queryFn: () => recoveryApi.list({ limit: 20 }), retry: retryTransient });

  const recent = [...(lost.data?.items.map(lostToReport) ?? []), ...(found.data?.items.map(foundToReport) ?? [])]
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .slice(0, 4);
  const active = (recoveries.data?.recoveries ?? []).filter((r) => !['COMPLETED', 'CANCELLED', 'DISPUTED'].includes(r.status)).slice(0, 4);
  const refreshing = [lost, found, matches, completed, recoveries].some((q) => q.isFetching);

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome back, ${user!.fullName.split(' ')[0]}`}
        description="Here is what is happening with your reports."
        actions={
          <>
            <Button variant="secondary" loading={refreshing} icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => void queryClient.invalidateQueries()}>Refresh</Button>
            <Link to="/app/report-lost" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-card hover:bg-brand-hover"><PackageSearch className="size-4" aria-hidden />Report lost</Link>
            <Link to="/app/report-found" className="inline-flex h-10 items-center gap-2 rounded-lg border border-ink-200 bg-surface px-4 text-sm font-medium text-ink-800 shadow-card hover:bg-ink-50"><PackageCheck className="size-4" aria-hidden />Report found</Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Lost reports" value={lost.data?.pagination.total} icon={PackageSearch} loading={lost.isLoading} to="/app/reports" />
        <Stat label="Found reports" value={found.data?.pagination.total} icon={PackageCheck} loading={found.isLoading} to="/app/reports" />
        <Stat label="Potential matches" value={matches.data?.pagination.total} icon={Sparkles} loading={matches.isLoading} to="/app/matches" />
        <Stat label="Successful recoveries" value={completed.data?.pagination.total} icon={Trophy} loading={completed.isLoading} to="/app/recoveries" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="lg:col-span-2"><ReportsOverviewChart uid={uid} /></div>
        <Card>
          <CardHeader title="Recent reports" action={<Link to="/app/reports" className="text-sm font-medium text-brand-700 hover:underline">View all</Link>} />
          <div className="space-y-3 p-4">
            {lost.isLoading || found.isLoading ? <Skeleton className="h-24" /> : lost.error || found.error ? (
              <ErrorState error={lost.error ?? found.error} onRetry={() => { void lost.refetch(); void found.refetch(); }} />
            ) : recent.length === 0 ? (
              <EmptyState title="No reports yet" description="Report a lost or found item to get started." />
            ) : recent.map((r) => <ReportCard key={`${r.kind}-${r.id}`} report={r} />)}
          </div>
        </Card>

        <Card>
          <CardHeader title="Potential matches" action={<Link to="/app/matches" className="text-sm font-medium text-brand-700 hover:underline">View all</Link>} />
          <div className="space-y-3 p-4">
            {matches.isLoading ? <Skeleton className="h-40" /> : matches.error ? (
              <ErrorState error={matches.error} onRetry={() => void matches.refetch()} />
            ) : matches.data!.matches.length === 0 ? (
              <EmptyState icon={<Sparkles className="size-5" aria-hidden />} title="No pending matches" description="We will show matches here as soon as a report lines up with yours." />
            ) : matches.data!.matches.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
        </Card>

        <Card>
          <CardHeader title="Active recoveries" action={<Link to="/app/recoveries" className="text-sm font-medium text-brand-700 hover:underline">View all</Link>} />
          {recoveries.isLoading ? <div className="p-4"><Skeleton className="h-20" /></div> : recoveries.error ? (
            <ErrorState error={recoveries.error} onRetry={() => void recoveries.refetch()} />
          ) : active.length === 0 ? (
            <EmptyState icon={<HandHeart className="size-5" aria-hidden />} title="No active recoveries" description="Verified matches will move here once you start a handover." />
          ) : (
            <div className="divide-y divide-ink-100">{active.map((r) => <RecoveryRow key={r.id} recovery={r} to={`/app/recoveries/${r.id}`} />)}</div>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent notifications" action={<Link to="/app/notifications" className="text-sm font-medium text-brand-700 hover:underline">Open <ArrowRight className="inline size-3.5" aria-hidden /></Link>} />
          <EmptyState icon={<Bell className="size-5" aria-hidden />} title="Notifications are not connected yet" description="Updates currently appear under Discover matches and Recoveries." />
        </Card>
      </div>
    </div>
  );
}
