import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { retryTransient } from '../../hooks/queries';
import { foundToReport, lostToReport, statusGroup, type StatusGroup } from '../../utils/reports';
import { Card, CardHeader, Skeleton } from '../common/ui';
import { EmptyState, ErrorState } from '../common/States';

const GROUPS: Array<{ key: StatusGroup; label: string }> = [
  { key: 'active', label: 'Active' },
  { key: 'matched', label: 'Matched' },
  { key: 'recovered', label: 'Recovered' },
  { key: 'closed', label: 'Closed' },
];
const LIMIT = 50;

/** Your lost vs found reports by lifecycle stage, computed from your real reports (most recent 50 of each kind). */
export function ReportsOverviewChart({ uid }: { uid: string }) {
  const q = useQuery({
    queryKey: ['dash', 'chart', uid],
    retry: retryTransient,
    queryFn: async () => {
      const [lost, found] = await Promise.all([lostItemsApi.list({ userId: uid, limit: LIMIT }), foundItemsApi.list({ userId: uid, limit: LIMIT })]);
      const lostR = lost.items.map(lostToReport);
      const foundR = found.items.map(foundToReport);
      return {
        total: lost.pagination.total + found.pagination.total,
        shown: lostR.length + foundR.length,
        rows: GROUPS.map((g) => ({
          name: g.label,
          Lost: lostR.filter((r) => statusGroup(r) === g.key).length,
          Found: foundR.filter((r) => statusGroup(r) === g.key).length,
        })),
      };
    },
  });

  return (
    <Card>
      <CardHeader title="Reports by status" description="Lost and found reports across their lifecycle." />
      <div className="p-4">
        {q.isLoading ? <Skeleton className="h-56" /> : q.error ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : q.data!.total === 0 ? (
          <EmptyState icon={<BarChart3 className="size-5" aria-hidden />} title="No data yet" description="Your report analytics appear here after your first report." />
        ) : (
          <>
            <div className="h-56" role="img" aria-label={`Reports by status: ${q.data!.rows.map((r) => `${r.name} ${r.Lost} lost, ${r.Found} found`).join('; ')}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={q.data!.rows} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-ink-200)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-ink-500)' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--color-ink-500)' }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: 'var(--color-ink-100)' }} contentStyle={{ borderRadius: 8, border: '1px solid var(--color-ink-200)', background: 'var(--color-surface)', color: 'var(--color-ink-900)', fontSize: 12 }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: 'var(--color-ink-500)' }} />
                  <Bar dataKey="Lost" fill="var(--color-brand-600)" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Found" fill="var(--color-ink-400)" radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {q.data!.total > q.data!.shown && <p className="mt-2 text-xs text-ink-400">Based on your {q.data!.shown} most recent of {q.data!.total} reports.</p>}
          </>
        )}
      </div>
    </Card>
  );
}
