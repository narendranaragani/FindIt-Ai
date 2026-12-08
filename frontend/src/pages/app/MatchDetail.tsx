import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, HandHeart, MapPin, X } from 'lucide-react';
import { matchesApi } from '../../api/matches.api';
import { recoveryApi } from '../../api/recovery.api';
import { ConfidenceBadge, MatchStatusBadge } from '../../components/common/Badges';
import { ConfirmDialog } from '../../components/common/Dialog';
import { ErrorState, Notice } from '../../components/common/States';
import { Button, Card, CardHeader, Skeleton } from '../../components/common/ui';
import { AttributeComparison } from '../../components/matches/AttributeComparison';
import { MatchProgress } from '../../components/matches/MatchProgress';
import { ScoreRing } from '../../components/matches/ScoreRing';
import { RecoveryPanel } from '../../components/recovery/RecoveryPanel';
import { ReportThumb, reportPath } from '../../components/reports/ReportCard';
import { VerificationPanel } from '../../components/verification/VerificationPanel';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { qk, useMatch, useMatchReports, useRecoveryForMatch } from '../../hooks/queries';
import type { Match, Report } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { formatDate, formatDateTime } from '../../utils/format';

function ReportSummary({ label, report, loading, error }: { label: string; report: Report | undefined; loading: boolean; error: unknown }) {
  return (
    <Card>
      <CardHeader title={label} />
      <div className="p-5">
        {loading ? <Skeleton className="h-24" /> : error || !report ? (
          <p className="text-sm text-ink-500">This report is no longer available.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-3">
              <ReportThumb report={report} className="size-16" />
              <div className="min-w-0">
                <Link to={reportPath(report)} className="block truncate font-semibold text-ink-900 hover:text-brand-700">{report.title}</Link>
                <p className="text-sm text-ink-500">{report.category}{report.brand ? ` · ${report.brand}` : ''} · {report.color}</p>
              </div>
            </div>
            <p className="text-sm text-ink-700">{report.description}</p>
            {report.distinctiveFeatures && <p className="text-sm text-ink-600"><span className="font-medium">Features:</span> {report.distinctiveFeatures}</p>}
            <p className="flex items-center gap-1.5 text-xs text-ink-500"><MapPin className="size-3.5" aria-hidden />{report.location} · {formatDate(report.date)}</p>
          </div>
        )}
      </div>
    </Card>
  );
}

export default function MatchDetail() {
  const { matchId } = useParams<{ matchId: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const matchQuery = useMatch(matchId);
  const { lost, found } = useMatchReports(matchQuery.data);
  const [rejecting, setRejecting] = useState(false);

  const match = matchQuery.data;
  const isClaimant = match?.lostOwnerId === user?.uid;
  const isFinder = match?.foundReporterId === user?.uid;
  const isParticipant = isClaimant || isFinder;
  const recovery = useRecoveryForMatch(matchId, match?.status === 'VERIFIED' || match?.status === 'COMPLETED' || match?.status === 'REJECTED');

  const reject = useMutation({
    mutationFn: () => matchesApi.reject(matchId!),
    onSuccess: (m: Match) => {
      queryClient.setQueryData(qk.match(m.id), m);
      void queryClient.invalidateQueries({ queryKey: ['matches'] });
      toast.success('Match rejected.');
      setRejecting(false);
    },
    onError: (e) => { toast.error(errorMessage(e)); setRejecting(false); },
  });

  const startRecovery = useMutation({
    mutationFn: () => recoveryApi.start(matchId!),
    onSuccess: (r) => {
      queryClient.setQueryData(qk.recovery(r.matchId), r);
      void queryClient.invalidateQueries({ queryKey: ['recoveries'] });
      toast.success('Recovery started.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (matchQuery.isLoading) return <div className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-48" /><Skeleton className="h-64" /></div>;
  if (matchQuery.error || !match) return <Card><ErrorState error={matchQuery.error} title="Match unavailable" onRetry={() => void matchQuery.refetch()} /></Card>;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link to="/app/matches" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900"><ArrowLeft className="size-4" aria-hidden /> Discover matches</Link>

      <Card className="p-5 sm:p-6">
        {match.status !== 'REJECTED' && <div className="mb-5 border-b border-ink-100 pb-5"><MatchProgress status={match.status} /></div>}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <ScoreRing score={match.score} level={match.confidenceLevel} size={88} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><ConfidenceBadge level={match.confidenceLevel} /><MatchStatusBadge status={match.status} /></div>
            <h1 className="mt-2 text-xl font-semibold text-ink-900">{match.score}% potential match</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-700">{match.explanation}</p>
            <p className="mt-2 text-xs text-ink-400">Found {formatDateTime(match.createdAt)}</p>
          </div>
        </div>
        <div className="mt-5 border-t border-ink-100 pt-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-400">Attribute comparison</h2>
          <AttributeComparison match={match} lost={lost.data} found={found.data} loading={lost.isLoading || found.isLoading} />
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <ReportSummary label="Lost report" report={lost.data} loading={lost.isLoading} error={lost.error} />
        <ReportSummary label="Found report" report={found.data} loading={found.isLoading} error={found.error} />
      </div>

      {!isParticipant && <Notice tone="info">You are viewing this match as an administrator. Verification and recovery are available only to the two participants.</Notice>}

      {match.status === 'PENDING' && isParticipant && (
        <>
          <VerificationPanel match={match} isClaimant={Boolean(isClaimant)} />
          <div className="flex justify-end"><Button variant="ghost" className="text-red-700" icon={<X className="size-4" aria-hidden />} onClick={() => setRejecting(true)}>This is not a match</Button></div>
        </>
      )}

      {match.status === 'VERIFIED' && isParticipant && (
        <>
          <VerificationPanel match={match} isClaimant={Boolean(isClaimant)} />
          {recovery.isLoading ? <Skeleton className="h-48" /> : recovery.error ? (
            <Card><ErrorState error={recovery.error} onRetry={() => void recovery.refetch()} /></Card>
          ) : recovery.data ? (
            <RecoveryPanel recovery={recovery.data} />
          ) : (
            <Card>
              <CardHeader title="Recovery" description="Ownership is verified. Start the recovery to agree a handover." />
              <div className="p-5"><Button loading={startRecovery.isPending} icon={<HandHeart className="size-4" aria-hidden />} onClick={() => startRecovery.mutate()}>Start recovery</Button></div>
            </Card>
          )}
        </>
      )}

      {match.status === 'COMPLETED' && recovery.data && <RecoveryPanel recovery={recovery.data} />}
      {match.status === 'COMPLETED' && !recovery.data && <Notice tone="success" title="Recovered">This item has been returned to its owner.</Notice>}
      {match.status === 'REJECTED' && <Notice tone="info" title="Match rejected">This match is closed. The reports remain available for other matches.</Notice>}

      <ConfirmDialog
        open={rejecting}
        title="Reject this match?"
        description="The reports stay open for other matches, but this pairing will be closed."
        confirmLabel="Reject match"
        destructive
        loading={reject.isPending}
        onConfirm={() => reject.mutate()}
        onClose={() => setRejecting(false)}
      />
    </div>
  );
}
