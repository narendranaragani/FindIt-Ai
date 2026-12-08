import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Card, Select, Skeleton } from '../../components/common/ui';
import { EmptyState, ErrorState, PageHeader } from '../../components/common/States';
import { Pagination } from '../../components/common/Pagination';
import { Tabs } from '../../components/common/Tabs';
import { MatchCard } from '../../components/matches/MatchCard';
import { Link } from 'react-router-dom';
import { useMatches } from '../../hooks/queries';
import type { MatchConfidence, MatchStatus } from '../../types/api';

type StatusTab = 'ALL' | MatchStatus;

export default function Matches() {
  const [status, setStatus] = useState<StatusTab>('ALL');
  const [confidence, setConfidence] = useState<'ALL' | MatchConfidence>('ALL');
  const [page, setPage] = useState(1);
  const query = useMatches({
    page,
    limit: 10,
    ...(status !== 'ALL' ? { status } : {}),
    ...(confidence !== 'ALL' ? { confidenceLevel: confidence } : {}),
  });

  return (
    <div>
      <PageHeader title="Discover matches" description="Potential matches between lost and found reports, ranked by our AI-assisted scoring." />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs<StatusTab>
          label="Filter by status"
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          items={[
            { value: 'ALL', label: 'All' },
            { value: 'PENDING', label: 'Pending' },
            { value: 'VERIFIED', label: 'Verified' },
            { value: 'REJECTED', label: 'Rejected' },
            { value: 'COMPLETED', label: 'Completed' },
          ]}
        />
        <Select aria-label="Filter by confidence" className="lg:w-52" value={confidence} onChange={(e) => { setConfidence(e.target.value as typeof confidence); setPage(1); }}>
          <option value="ALL">All confidence levels</option>
          <option value="STRONG">Strong matches</option>
          <option value="POSSIBLE">Possible matches</option>
          <option value="LOW">Low confidence</option>
        </Select>
      </div>

      {query.isLoading ? (
        <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : query.error ? (
        <Card><ErrorState error={query.error} onRetry={() => void query.refetch()} /></Card>
      ) : query.data!.matches.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Sparkles className="size-5" aria-hidden />}
            title="No matches found"
            description={status === 'ALL' && confidence === 'ALL' ? 'When one of your reports matches someone else’s, it will appear here. File a report to get started.' : 'No matches fit these filters.'}
            action={status === 'ALL' && confidence === 'ALL' ? <Link to="/app/report-lost" className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-hover">Report a lost item</Link> : undefined}
          />
        </Card>
      ) : (
        <div className={query.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
          <div className="space-y-3">{query.data!.matches.map((m) => <MatchCard key={m.id} match={m} />)}</div>
          <Card className="mt-4"><Pagination meta={query.data!.pagination} onPage={setPage} label="matches" /></Card>
        </div>
      )}
    </div>
  );
}
