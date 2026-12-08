import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, MapPin, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { matchesApi } from '../../api/matches.api';
import { ConfirmDialog } from '../../components/common/Dialog';
import { KindBadge, ReportStatusBadge } from '../../components/common/Badges';
import { EmptyState, ErrorState, Notice } from '../../components/common/States';
import { Button, Card, Skeleton } from '../../components/common/ui';
import { MatchCard } from '../../components/matches/MatchCard';
import { EditReportDialog } from '../../components/reports/EditReportDialog';
import { ReportThumb } from '../../components/reports/ReportCard';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { qk, retryTransient, useReport } from '../../hooks/queries';
import type { ReportKind } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
      <dt className="text-sm text-ink-500">{label}</dt>
      <dd className="text-sm text-ink-900 sm:col-span-2">{value || <span className="text-ink-400">Not provided</span>}</dd>
    </div>
  );
}

export default function ReportDetail() {
  const { kind, id } = useParams<{ kind: string; id: string }>();
  const valid = kind === 'lost' || kind === 'found';
  if (!valid) return <Navigate to="/app/reports" replace />;
  return <Detail kind={kind as ReportKind} id={id!} />;
}

function Detail({ kind, id }: { kind: ReportKind; id: string }) {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const report = useReport(kind, id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = Boolean(report.data && (report.data.userId === user?.uid || isAdmin));
  const isOwner = report.data?.userId === user?.uid;

  const matches = useQuery({
    queryKey: qk.matches({ limit: 50 }),
    queryFn: () => matchesApi.list({ limit: 50 }),
    enabled: Boolean(report.data),
    retry: retryTransient,
  });
  const related = (matches.data?.matches ?? []).filter((m) => (kind === 'lost' ? m.lostItemId === id : m.foundItemId === id));

  const remove = useMutation({
    mutationFn: () => (kind === 'lost' ? lostItemsApi.remove(id) : foundItemsApi.remove(id)),
    onSuccess: () => {
      toast.success('Report deleted.');
      void queryClient.invalidateQueries({ queryKey: [kind === 'lost' ? 'lost-items' : 'found-items'] });
      navigate('/app/reports', { replace: true });
    },
    onError: (e) => { toast.error(errorMessage(e)); setDeleting(false); },
  });

  const rerun = useMutation({
    mutationFn: () => matchesApi.run(kind === 'lost' ? { lostItemId: id } : { foundItemId: id }),
    onSuccess: (found) => {
      toast.success(found.length ? `Found ${found.length} potential match${found.length === 1 ? '' : 'es'}.` : 'No new matches right now.');
      void queryClient.invalidateQueries({ queryKey: ['matches'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (report.isLoading) return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-64" /></div>;
  if (report.error || !report.data) return <Card><ErrorState error={report.error} title="Report unavailable" onRetry={() => void report.refetch()} /></Card>;
  const r = report.data;
  const searching = r.status === 'OPEN' || r.status === 'AVAILABLE';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link to="/app/reports" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900"><ArrowLeft className="size-4" aria-hidden /> My reports</Link>

      <Card>
        <div className="flex flex-col gap-4 p-5 sm:flex-row">
          <ReportThumb report={r} className="size-24" />
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap gap-1.5"><KindBadge kind={r.kind} /><ReportStatusBadge report={r} /></div>
            <h1 className="text-xl font-semibold text-ink-900">{r.title}</h1>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-500">
              <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" aria-hidden />{r.location}</span>
              <span className="inline-flex items-center gap-1.5"><Calendar className="size-4" aria-hidden />{formatDateTime(r.date)}</span>
            </div>
          </div>
          {canManage && (
            <div className="flex gap-2 sm:flex-col">
              <Button variant="secondary" size="sm" icon={<Pencil className="size-4" aria-hidden />} onClick={() => setEditing(true)}>Edit</Button>
              <Button variant="secondary" size="sm" className="text-red-700" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setDeleting(true)}>Delete</Button>
            </div>
          )}
        </div>
        <dl className="divide-y divide-ink-100 border-t border-ink-100 px-5">
          <Row label="Category" value={r.category} />
          <Row label="Brand" value={r.brand} />
          <Row label="Colour" value={r.color} />
          <Row label="Description" value={r.description} />
          <Row label="Distinctive features" value={r.distinctiveFeatures} />
          <Row label="Reported" value={formatDateTime(r.createdAt)} />
        </dl>
      </Card>

      <section aria-labelledby="related">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="related" className="text-base font-semibold text-ink-900">Associated matches</h2>
          {isOwner && searching && (
            <Button variant="secondary" size="sm" loading={rerun.isPending} icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => rerun.mutate()}>Search again</Button>
          )}
        </div>
        {matches.isLoading ? <Skeleton className="h-28" /> : matches.error ? (
          <Card><ErrorState error={matches.error} onRetry={() => void matches.refetch()} /></Card>
        ) : related.length === 0 ? (
          <Card><EmptyState title="No matches yet" description={searching ? 'We search automatically when new reports arrive. You can also search again now.' : 'This report has no recorded matches.'} /></Card>
        ) : (
          <div className="space-y-3">{related.map((m) => <MatchCard key={m.id} match={m} />)}</div>
        )}
        {matches.data && matches.data.pagination.total > 50 && <div className="mt-3"><Notice tone="info">Showing the 50 highest-scoring matches. See Discover matches for the full list.</Notice></div>}
      </section>

      {editing && <EditReportDialog report={r} open onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={deleting}
        title="Delete this report?"
        description="This permanently removes the report. Matches that reference it will no longer be usable."
        confirmLabel="Delete report"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onClose={() => setDeleting(false)}
      />
    </div>
  );
}

