import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { KindBadge, ReportStatusBadge } from '../../components/common/Badges';
import { ConfirmDialog } from '../../components/common/Dialog';
import { Pagination } from '../../components/common/Pagination';
import { PageHeader } from '../../components/common/States';
import { Tabs } from '../../components/common/Tabs';
import { Button, Input, Select } from '../../components/common/ui';
import { DataTable } from '../../components/admin/DataTable';
import { reportPath } from '../../components/reports/ReportCard';
import { useToast } from '../../context/ToastContext';
import { retryTransient } from '../../hooks/queries';
import type { Report, ReportKind } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import { foundToReport, lostToReport } from '../../utils/reports';

const LOST_STATUSES = ['OPEN', 'MATCHED', 'RECOVERED', 'CLOSED'];
const FOUND_STATUSES = ['AVAILABLE', 'CLAIMED', 'RETURNED', 'CLOSED'];

export default function AdminReports() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<ReportKind>('lost');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<Report | null>(null);

  const params = { page, limit: 15, ...(status ? { status } : {}), ...(category.trim().length >= 2 ? { category: category.trim() } : {}) };
  const list = useQuery({
    queryKey: ['admin', 'reports', kind, params],
    queryFn: async () => {
      if (kind === 'lost') { const r = await lostItemsApi.list(params); return { rows: r.items.map(lostToReport), pagination: r.pagination }; }
      const r = await foundItemsApi.list(params);
      return { rows: r.items.map(foundToReport), pagination: r.pagination };
    },
    placeholderData: keepPreviousData,
    retry: retryTransient,
  });

  const remove = useMutation({
    mutationFn: (r: Report) => (r.kind === 'lost' ? lostItemsApi.remove(r.id) : foundItemsApi.remove(r.id)),
    onSuccess: () => { toast.success('Report deleted.'); void queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] }); setTarget(null); },
    onError: (e) => { toast.error(errorMessage(e)); setTarget(null); },
  });

  return (
    <div>
      <PageHeader title="Reports" description="Inspect lost and found reports. Open a report to view or edit it." />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Tabs<ReportKind> label="Report type" value={kind} onChange={(k) => { setKind(k); setStatus(''); setPage(1); }} items={[{ value: 'lost', label: 'Lost reports' }, { value: 'found', label: 'Found reports' }]} />
        <Select aria-label="Filter by status" className="lg:ml-auto lg:w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {(kind === 'lost' ? LOST_STATUSES : FOUND_STATUSES).map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Input aria-label="Filter by category" className="lg:w-48" placeholder="Category (exact)" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} />
      </div>
      <DataTable<Report>
        caption={`${kind} reports`}
        rows={list.data?.rows}
        rowKey={(r) => r.id}
        loading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        emptyTitle="No reports found"
        dimmed={list.isPlaceholderData}
        columns={[
          { header: 'Report', cell: (r) => <Link to={reportPath(r)} className="block max-w-xs"><span className="block truncate font-medium text-ink-900 hover:text-brand-700">{r.title}</span><span className="block truncate text-xs text-ink-500">{r.category} · {r.location}</span></Link> },
          { header: 'Type', cell: (r) => <KindBadge kind={r.kind} /> },
          { header: 'Status', cell: (r) => <ReportStatusBadge report={r} /> },
          { header: 'Reporter', cell: (r) => <span className="font-mono text-xs text-ink-500">{r.userId.slice(0, 10)}…</span> },
          { header: 'Reported', cell: (r) => <span className="text-ink-600">{formatDate(r.createdAt)}</span> },
          { header: 'Actions', className: 'text-right', cell: (r) => <Button size="sm" variant="secondary" className="text-red-700" aria-label={`Delete ${r.title}`} icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setTarget(r)}>Delete</Button> },
        ]}
        footer={list.data && <Pagination meta={list.data.pagination} onPage={setPage} label="reports" />}
      />
      <ConfirmDialog open={Boolean(target)} title="Delete this report?" description={`“${target?.title ?? ''}” will be permanently removed. This cannot be undone.`} confirmLabel="Delete report" destructive loading={remove.isPending} onConfirm={() => target && remove.mutate(target)} onClose={() => setTarget(null)} />
    </div>
  );
}
