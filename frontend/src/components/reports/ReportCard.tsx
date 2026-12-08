import { Link } from 'react-router-dom';
import { Calendar, MapPin, Package } from 'lucide-react';
import type { Report } from '../../types/api';
import { formatDate } from '../../utils/format';
import { Card } from '../common/ui';
import { KindBadge, ReportStatusBadge } from '../common/Badges';

export const reportPath = (r: Pick<Report, 'kind' | 'id'>): string => `/app/reports/${r.kind}/${r.id}`;

export function ReportThumb({ report, className = 'size-14' }: { report: Report; className?: string }) {
  const url = report.imageUrls[0];
  return url ? (
    <img src={url} alt="" loading="lazy" className={`${className} shrink-0 rounded-lg object-cover`} />
  ) : (
    <div className={`${className} grid shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700`} aria-hidden>
      <Package className="size-1/2" />
    </div>
  );
}

export function ReportCard({ report, to }: { report: Report; to?: string }) {
  return (
    <Link to={to ?? reportPath(report)} className="group block rounded-xl focus-visible:outline-offset-4">
      <Card className="flex gap-4 p-4 transition-shadow group-hover:shadow-pop">
        <ReportThumb report={report} className="size-16" />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <KindBadge kind={report.kind} />
            <ReportStatusBadge report={report} />
          </div>
          <h3 className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{report.title}</h3>
          <p className="mt-0.5 truncate text-xs text-ink-500">{report.category}{report.brand ? ` · ${report.brand}` : ''}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
            <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{report.location}</span>
            <span className="inline-flex items-center gap-1"><Calendar className="size-3.5" aria-hidden />{formatDate(report.date)}</span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
