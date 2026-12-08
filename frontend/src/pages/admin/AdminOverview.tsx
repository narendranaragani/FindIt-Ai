import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, FileSearch, HandHeart, RefreshCw, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { matchesApi } from '../../api/matches.api';
import { recoveryApi } from '../../api/recovery.api';
import { usersApi } from '../../api/users.api';
import { Button, Card, CardHeader, Skeleton } from '../../components/common/ui';
import { ErrorState, PageHeader } from '../../components/common/States';
import { retryTransient } from '../../hooks/queries';
import type { MatchStatus, RecoveryStatus } from '../../types/api';
import { titleCase } from '../../utils/format';

const MATCH_STATUSES: MatchStatus[] = ['PENDING', 'VERIFIED', 'REJECTED', 'COMPLETED'];
const RECOVERY_STATUSES: RecoveryStatus[] = ['INITIATED', 'PROPOSED', 'ACCEPTED', 'HANDED_OVER', 'COMPLETED', 'CANCELLED', 'DISPUTED'];

/** Every number comes from a real paginated list's `total` (limit=1), so no dedicated stats endpoint is needed. */
async function loadOverview() {
  const total = (p: Promise<{ pagination: { total: number } }>) => p.then((r) => r.pagination.total);
  const [users, lost, found, matches, recoveries, matchByStatus, recoveryByStatus] = await Promise.all([
    total(usersApi.list({ limit: 1 })),
    total(lostItemsApi.list({ limit: 1 })),
    total(foundItemsApi.list({ limit: 1 })),
    total(matchesApi.list({ limit: 1 })),
    total(recoveryApi.list({ limit: 1 })),
    Promise.all(MATCH_STATUSES.map((status) => total(matchesApi.list({ status, limit: 1 })))),
    Promise.all(RECOVERY_STATUSES.map((status) => total(recoveryApi.list({ status, limit: 1 })))),
  ]);
  const rec = Object.fromEntries(RECOVERY_STATUSES.map((s, i) => [s, recoveryByStatus[i]!])) as Record<RecoveryStatus, number>;
  return {
    users, lost, found, matches, recoveries,
    completedRecoveries: rec.COMPLETED,
    pendingVerification: matchByStatus[0]!,
    activeRecoveries: rec.INITIATED + rec.PROPOSED + rec.ACCEPTED + rec.HANDED_OVER,
    matchChart: MATCH_STATUSES.map((s, i) => ({ name: titleCase(s), value: matchByStatus[i]! })),
    recoveryChart: RECOVERY_STATUSES.map((s) => ({ name: titleCase(s), value: rec[s] })),
  };
}

function Stat({ label, value, icon: Icon, to }: { label: string; value: number | undefined; icon: typeof Users; to?: string }) {
  const inner = (
    <Card className="p-4">
      <div className="flex items-center justify-between"><p className="text-sm text-ink-500">{label}</p><span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon className="size-4" aria-hidden /></span></div>
      {value === undefined ? <Skeleton className="mt-3 h-8 w-14" /> : <p className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">{value}</p>}
    </Card>
  );
  return to ? <Link to={to} className="rounded-xl hover:opacity-90">{inner}</Link> : inner;
}

function Chart({ title, data, color }: { title: string; data: Array<{ name: string; value: number }>; color: string }) {
  return (
    <Card>
      <CardHeader title={title} />
      <div className="h-64 p-4" role="img" aria-label={`${title}: ${data.map((d) => `${d.name} ${d.value}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-ink-200)" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-ink-500)' }} tickLine={false} axisLine={false} interval={0} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--color-ink-500)' }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: 'var(--color-ink-100)' }} contentStyle={{ borderRadius: 8, border: '1px solid var(--color-ink-200)', background: 'var(--color-surface)', color: 'var(--color-ink-900)', fontSize: 12 }} />
            <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={36}>{data.map((d) => <Cell key={d.name} fill={color} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export default function AdminOverview() {
  const q = useQuery({ queryKey: ['admin', 'overview'], queryFn: loadOverview, retry: retryTransient });
  const d = q.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Admin overview" description="Platform activity at a glance." actions={<Button variant="secondary" loading={q.isFetching} icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => void q.refetch()}>Refresh</Button>} />
      {q.error ? <Card><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Card> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Total users" value={d?.users} icon={Users} to="/admin/users" />
            <Stat label="Lost reports" value={d?.lost} icon={FileSearch} to="/admin/reports" />
            <Stat label="Found reports" value={d?.found} icon={FileSearch} to="/admin/reports" />
            <Stat label="Total matches" value={d?.matches} icon={Sparkles} to="/admin/matches" />
            <Stat label="Completed recoveries" value={d?.completedRecoveries} icon={HandHeart} to="/admin/recoveries" />
            <Stat label="Awaiting verification" value={d?.pendingVerification} icon={ShieldCheck} to="/admin/matches" />
            <Stat label="Active recoveries" value={d?.activeRecoveries} icon={HandHeart} to="/admin/recoveries" />
            <Link to="/admin/agents" className="rounded-xl hover:opacity-90"><Card className="flex h-full items-center gap-3 p-4"><span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700"><Activity className="size-4" aria-hidden /></span><div><p className="text-sm font-medium text-ink-900">Agent activity</p><p className="text-xs text-ink-500">Open the logs</p></div></Card></Link>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {d ? <Chart title="Matches by status" data={d.matchChart} color="var(--color-brand-600)" /> : <Skeleton className="h-80" />}
            {d ? <Chart title="Recoveries by status" data={d.recoveryChart} color="var(--color-ink-400)" /> : <Skeleton className="h-80" />}
          </div>
        </>
      )}
    </div>
  );
}
