import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pagination } from '../../components/common/Pagination';
import { PageHeader } from '../../components/common/States';
import { Tabs } from '../../components/common/Tabs';
import { RecoveryStatusBadge } from '../../components/common/Badges';
import { DataTable } from '../../components/admin/DataTable';
import { useRecoveries } from '../../hooks/queries';
import type { Recovery, RecoveryStatus } from '../../types/api';
import { formatDateTime } from '../../utils/format';

type Tab = 'ALL' | RecoveryStatus;

export default function AdminRecoveries() {
  const [status, setStatus] = useState<Tab>('ALL');
  const [page, setPage] = useState(1);
  const list = useRecoveries({ page, limit: 15, ...(status !== 'ALL' ? { status } : {}) });
  return (
    <div>
      <PageHeader title="Recoveries" description="Monitor handovers. Participants resolve their own recoveries; disputed ones are paused for review." />
      <div className="mb-4">
        <Tabs<Tab> label="Filter recoveries" value={status} onChange={(v) => { setStatus(v); setPage(1); }} items={[
          { value: 'ALL', label: 'All' }, { value: 'INITIATED', label: 'Initiated' }, { value: 'PROPOSED', label: 'Proposed' }, { value: 'ACCEPTED', label: 'Accepted' },
          { value: 'HANDED_OVER', label: 'Handed over' }, { value: 'COMPLETED', label: 'Completed' }, { value: 'CANCELLED', label: 'Cancelled' }, { value: 'DISPUTED', label: 'Disputed' },
        ]} />
      </div>
      <DataTable<Recovery>
        caption="Recoveries"
        rows={list.data?.recoveries}
        rowKey={(r) => r.id}
        loading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        emptyTitle="No recoveries"
        dimmed={list.isPlaceholderData}
        columns={[
          { header: 'Status', cell: (r) => <RecoveryStatusBadge status={r.status} /> },
          { header: 'Handover', cell: (r) => r.proposedLocation ? <div><p className="text-ink-900">{r.proposedLocation}</p><p className="text-xs text-ink-500">{formatDateTime(r.proposedDateTime)}</p></div> : <span className="text-ink-400">Not proposed</span> },
          { header: 'Confirmations', cell: (r) => <span className="text-ink-600">Owner {r.claimantConfirmed ? '✓' : '—'} · Finder {r.finderConfirmed ? '✓' : '—'}</span> },
          { header: 'Updated', cell: (r) => <span className="text-ink-600">{formatDateTime(r.updatedAt)}</span> },
          { header: '', className: 'text-right', cell: (r) => <Link className="text-sm font-medium text-brand-700 hover:underline" to={`/app/recoveries/${r.id}`}>Inspect</Link> },
        ]}
        footer={list.data && <Pagination meta={list.data.pagination} onPage={setPage} label="recoveries" />}
      />
    </div>
  );
}
