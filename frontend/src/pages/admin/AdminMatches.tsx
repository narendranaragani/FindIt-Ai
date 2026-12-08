import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Select } from '../../components/common/ui';
import { ConfidenceBadge, MatchStatusBadge } from '../../components/common/Badges';
import { Pagination } from '../../components/common/Pagination';
import { PageHeader } from '../../components/common/States';
import { DataTable } from '../../components/admin/DataTable';
import { attrLabel } from '../../components/matches/MatchCard';
import { matchesApi } from '../../api/matches.api';
import { useToast } from '../../context/ToastContext';
import { useMatches } from '../../hooks/queries';
import type { Match, MatchConfidence, MatchStatus } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { formatDate } from '../../utils/format';

const STATUSES: MatchStatus[] = ['PENDING', 'VERIFIED', 'REJECTED', 'COMPLETED'];

export default function AdminMatches() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'' | MatchStatus>('');
  const [confidence, setConfidence] = useState<'' | MatchConfidence>('');
  const [page, setPage] = useState(1);
  // The backend applies a single filter for admins (status takes precedence), so only one is sent.
  const filters = { page, limit: 15, ...(status ? { status } : confidence ? { confidenceLevel: confidence } : {}) };
  const list = useMatches(filters);

  const setMatchStatus = useMutation({
    mutationFn: ({ id, next }: { id: string; next: MatchStatus }) => matchesApi.setStatus(id, next),
    onSuccess: () => { toast.success('Match status updated.'); void queryClient.invalidateQueries({ queryKey: ['matches'] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader title="Matches" description="All matches across the platform with their scores and AI explanations." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Select aria-label="Filter by status" className="sm:w-44" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); if (e.target.value) setConfidence(''); setPage(1); }}>
          <option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select aria-label="Filter by confidence" className="sm:w-48" value={confidence} disabled={Boolean(status)} onChange={(e) => { setConfidence(e.target.value as typeof confidence); setPage(1); }}>
          <option value="">All confidence levels</option><option value="STRONG">Strong</option><option value="POSSIBLE">Possible</option><option value="LOW">Low</option>
        </Select>
        {status && <p className="self-center text-xs text-ink-500">Confidence filter is unavailable while filtering by status.</p>}
      </div>
      <DataTable<Match>
        caption="Matches"
        rows={list.data?.matches}
        rowKey={(m) => m.id}
        loading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        emptyTitle="No matches found"
        dimmed={list.isPlaceholderData}
        columns={[
          { header: 'Score', cell: (m) => <div className="flex items-center gap-2"><span className="w-10 text-base font-semibold text-ink-900">{m.score}%</span><ConfidenceBadge level={m.confidenceLevel} /></div> },
          { header: 'Explanation', cell: (m) => <div className="max-w-sm"><p className="line-clamp-2 text-ink-700">{m.explanation}</p><p className="mt-0.5 text-xs text-ink-400">{m.matchedAttributes.map(attrLabel).join(', ')}</p></div> },
          { header: 'Status', cell: (m) => <MatchStatusBadge status={m.status} /> },
          { header: 'Created', cell: (m) => <span className="text-ink-600">{formatDate(m.createdAt)}</span> },
          { header: 'Override', cell: (m) => (
            <Select aria-label={`Set status for match ${m.id}`} className="h-8 w-32 text-xs" value={m.status} disabled={setMatchStatus.isPending} onChange={(e) => setMatchStatus.mutate({ id: m.id, next: e.target.value as MatchStatus })}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>) },
          { header: '', className: 'text-right', cell: (m) => <Link className="text-sm font-medium text-brand-700 hover:underline" to={`/app/matches/${m.id}`}>Inspect</Link> },
        ]}
        footer={list.data && <Pagination meta={list.data.pagination} onPage={setPage} label="matches" />}
      />
    </div>
  );
}
