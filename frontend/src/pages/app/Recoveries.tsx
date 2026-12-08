import { useState } from 'react';
import { HandHeart } from 'lucide-react';
import { Card, Skeleton } from '../../components/common/ui';
import { EmptyState, ErrorState, PageHeader } from '../../components/common/States';
import { Pagination } from '../../components/common/Pagination';
import { Tabs } from '../../components/common/Tabs';
import { RecoveryRow } from '../../components/recovery/RecoveryRow';
import { useRecoveries } from '../../hooks/queries';
import type { RecoveryStatus } from '../../types/api';
import { Link } from 'react-router-dom';

type Tab = 'ALL' | RecoveryStatus;

export default function Recoveries() {
  const [status, setStatus] = useState<Tab>('ALL');
  const [page, setPage] = useState(1);
  const query = useRecoveries({ page, limit: 10, ...(status !== 'ALL' ? { status } : {}) });

  return (
    <div>
      <PageHeader title="Recoveries" description="Track handovers of verified matches from first proposal to confirmed return." />
      <div className="mb-5">
        <Tabs<Tab>
          label="Filter recoveries"
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          items={[
            { value: 'ALL', label: 'All' },
            { value: 'INITIATED', label: 'Initiated' },
            { value: 'PROPOSED', label: 'Proposed' },
            { value: 'ACCEPTED', label: 'Accepted' },
            { value: 'HANDED_OVER', label: 'Handed over' },
            { value: 'COMPLETED', label: 'Completed' },
            { value: 'CANCELLED', label: 'Cancelled' },
            { value: 'DISPUTED', label: 'Disputed' },
          ]}
        />
      </div>
      <Card className="overflow-hidden">
        {query.isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : query.data!.recoveries.length === 0 ? (
          <EmptyState icon={<HandHeart className="size-5" aria-hidden />} title="No recoveries" description={status === 'ALL' ? 'Once a match is verified you can start a recovery from the match page.' : 'No recoveries have this status.'} action={status === 'ALL' ? <Link to="/app/matches" className="text-sm font-medium text-brand-700 underline">Go to matches</Link> : undefined} />
        ) : (
          <>
            <div className="divide-y divide-ink-100">{query.data!.recoveries.map((r) => <RecoveryRow key={r.id} recovery={r} to={`/app/recoveries/${r.id}`} />)}</div>
            <Pagination meta={query.data!.pagination} onPage={setPage} label="recoveries" />
          </>
        )}
      </Card>
    </div>
  );
}
