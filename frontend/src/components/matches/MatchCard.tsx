import { Link } from 'react-router-dom';
import { ArrowRight, Check, X } from 'lucide-react';
import type { Match, Report } from '../../types/api';
import { useMatchReports } from '../../hooks/queries';
import { Card, Skeleton } from '../common/ui';
import { ConfidenceBadge, MatchStatusBadge } from '../common/Badges';
import { ReportThumb } from '../reports/ReportCard';
import { ScoreRing } from './ScoreRing';
import { formatDate } from '../../utils/format';

function Side({ label, report, loading }: { label: string; report: Report | undefined; loading: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      {report ? <ReportThumb report={report} /> : <Skeleton className="size-14 rounded-lg" />}
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-400">{label}</p>
        {loading || !report ? (
          <Skeleton className="mt-1 h-4 w-32" />
        ) : (
          <>
            <p className="truncate text-sm font-semibold text-ink-900">{report.title}</p>
            <p className="truncate text-xs text-ink-500">{report.location}</p>
          </>
        )}
      </div>
    </div>
  );
}

export function MatchCard({ match }: { match: Match }) {
  const { lost, found } = useMatchReports(match);
  return (
    <Link to={`/app/matches/${match.id}`} className="group block rounded-xl">
      <Card className="p-4 transition-shadow group-hover:shadow-pop">
        <div className="flex flex-wrap items-center gap-2">
          <ConfidenceBadge level={match.confidenceLevel} />
          <MatchStatusBadge status={match.status} />
          <span className="ml-auto text-xs text-ink-400">Found {formatDate(match.createdAt)}</span>
        </div>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          <ScoreRing score={match.score} level={match.confidenceLevel} />
          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <Side label="Lost" report={lost.data} loading={lost.isLoading} />
            <ArrowRight className="hidden size-4 shrink-0 text-ink-300 sm:block" aria-hidden />
            <Side label="Found" report={found.data} loading={found.isLoading} />
          </div>
        </div>
        <p className="mt-4 line-clamp-2 text-sm text-ink-600">{match.explanation}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {match.matchedAttributes.map((a) => (
            <span key={a} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800"><Check className="size-3" aria-hidden />{attrLabel(a)}</span>
          ))}
          {match.mismatchedAttributes.map((a) => (
            <span key={a} className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-800"><X className="size-3" aria-hidden />{attrLabel(a)}</span>
          ))}
        </div>
      </Card>
    </Link>
  );
}

const LABELS: Record<string, string> = {
  category: 'Category', brand: 'Brand', color: 'Colour', distinctiveFeatures: 'Distinctive features',
  descriptionSimilarity: 'Description', location: 'Location', dateTime: 'Date & time',
};
export const attrLabel = (a: string): string => LABELS[a] ?? a;
