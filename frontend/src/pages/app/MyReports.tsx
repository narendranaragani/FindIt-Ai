import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ListChecks, Search } from 'lucide-react';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { Button, Card, Input, Skeleton } from '../../components/common/ui';
import { EmptyState, ErrorState, Notice, PageHeader } from '../../components/common/States';
import { Tabs } from '../../components/common/Tabs';
import { ReportCard } from '../../components/reports/ReportCard';
import { useAuth } from '../../context/AuthContext';
import { qk, retryTransient } from '../../hooks/queries';
import type { Report } from '../../types/api';
import { foundToReport, lostToReport, statusGroup, type StatusGroup } from '../../utils/reports';

type Tab = 'all' | 'lost' | 'found' | StatusGroup;
const PAGE_SIZE = 9;
const FETCH_LIMIT = 50; // backend maximum page size

export default function MyReports() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const params = { userId: user!.uid, page: 1, limit: FETCH_LIMIT };
  const lost = useQuery({ queryKey: qk.lost(params), queryFn: () => lostItemsApi.list(params), retry: retryTransient });
  const found = useQuery({ queryKey: qk.found(params), queryFn: () => foundItemsApi.list(params), retry: retryTransient });

  const all = useMemo<Report[]>(
    () =>
      [...(lost.data?.items.map(lostToReport) ?? []), ...(found.data?.items.map(foundToReport) ?? [])].sort(
        (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
      ),
    [lost.data, found.data]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      const tabOk = tab === 'all' || tab === r.kind || statusGroup(r) === tab;
      const searchOk = !q || [r.title, r.location, r.category, r.brand ?? '', r.description].some((t) => t.toLowerCase().includes(q));
      return tabOk && searchOk;
    });
  }, [all, tab, search]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const count = (fn: (r: Report) => boolean) => all.filter(fn).length;
  const loading = lost.isLoading || found.isLoading;
  const truncated = (lost.data?.pagination.total ?? 0) > FETCH_LIMIT || (found.data?.pagination.total ?? 0) > FETCH_LIMIT;

  return (
    <div>
      <PageHeader
        title="My reports"
        description="Everything you have reported, with its current status."
        actions={<>
          <Link to="/app/report-lost" className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-hover">Report lost</Link>
          <Link to="/app/report-found" className="inline-flex h-10 items-center rounded-lg border border-ink-200 bg-surface px-4 text-sm font-medium text-ink-800 hover:bg-ink-50">Report found</Link>
        </>}
      />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs<Tab>
          label="Filter reports"
          value={tab}
          onChange={(t) => { setTab(t); setPage(1); }}
          items={[
            { value: 'all', label: 'All', count: all.length },
            { value: 'lost', label: 'Lost', count: count((r) => r.kind === 'lost') },
            { value: 'found', label: 'Found', count: count((r) => r.kind === 'found') },
            { value: 'active', label: 'Active', count: count((r) => statusGroup(r) === 'active') },
            { value: 'matched', label: 'Matched', count: count((r) => statusGroup(r) === 'matched') },
            { value: 'recovered', label: 'Recovered', count: count((r) => statusGroup(r) === 'recovered') },
            { value: 'closed', label: 'Closed', count: count((r) => statusGroup(r) === 'closed') },
          ]}
        />
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <Input aria-label="Search my reports" className="pl-9" placeholder="Search title, place, brand…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
      </div>

      {truncated && <div className="mb-4"><Notice tone="info">Showing your 50 most recent reports of each type.</Notice></div>}

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : lost.error || found.error ? (
        <Card><ErrorState error={lost.error ?? found.error} onRetry={() => { void lost.refetch(); void found.refetch(); }} /></Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListChecks className="size-5" aria-hidden />}
            title={all.length === 0 ? 'No reports yet' : 'No reports match your filters'}
            description={all.length === 0 ? 'File a lost or found report to get started.' : 'Try another tab or clear your search.'}
            action={all.length === 0 ? <Link to="/app/report-lost" className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white">Report a lost item</Link> : <Button variant="secondary" onClick={() => { setTab('all'); setSearch(''); }}>Clear filters</Button>}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visible.map((r) => <ReportCard key={`${r.kind}-${r.id}`} report={r} />)}</div>
          {pages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button variant="secondary" size="sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</Button>
              <span className="text-sm text-ink-500">Page {current} of {pages}</span>
              <Button variant="secondary" size="sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
