import { Check, Minus, X } from 'lucide-react';
import type { Match, Report } from '../../types/api';
import { cn } from '../../utils/cn';
import { formatDate } from '../../utils/format';
import { Skeleton } from '../common/ui';
import { attrLabel } from './MatchCard';

type Outcome = 'match' | 'mismatch' | 'unscored';

interface Row { key: string; label: string; lost: string; found: string }

const val = (v: string | null | undefined) => (v && v.trim() ? v : '—');

function rows(lost: Report, found: Report): Row[] {
  return [
    { key: 'category', label: attrLabel('category'), lost: val(lost.category), found: val(found.category) },
    { key: 'brand', label: attrLabel('brand'), lost: val(lost.brand), found: val(found.brand) },
    { key: 'color', label: attrLabel('color'), lost: val(lost.color), found: val(found.color) },
    { key: 'distinctiveFeatures', label: attrLabel('distinctiveFeatures'), lost: val(lost.distinctiveFeatures), found: val(found.distinctiveFeatures) },
    { key: 'location', label: attrLabel('location'), lost: val(lost.location), found: val(found.location) },
    { key: 'dateTime', label: attrLabel('dateTime'), lost: formatDate(lost.date), found: formatDate(found.date) },
  ];
}

const styles: Record<Outcome, { icon: typeof Check; chip: string; label: string }> = {
  match: { icon: Check, chip: 'bg-emerald-50 text-emerald-800', label: 'Matched' },
  mismatch: { icon: X, chip: 'bg-red-50 text-red-800', label: 'Differs' },
  unscored: { icon: Minus, chip: 'bg-ink-100 text-ink-500', label: 'Not scored' },
};

/**
 * Side-by-side comparison of the two reports. Each row's outcome comes straight from the
 * matching agent's matchedAttributes / mismatchedAttributes lists; attributes the agent did
 * not score are shown as such rather than guessed.
 */
export function AttributeComparison({ match, lost, found, loading }: { match: Match; lost: Report | undefined; found: Report | undefined; loading: boolean }) {
  if (loading) return <Skeleton className="h-56" />;
  if (!lost || !found) return <p className="text-sm text-ink-500">Both reports are needed to show the comparison.</p>;

  const outcomeOf = (key: string): Outcome =>
    match.matchedAttributes.includes(key) ? 'match' : match.mismatchedAttributes.includes(key) ? 'mismatch' : 'unscored';

  return (
    <div className="overflow-hidden rounded-lg border border-ink-200">
      <div className="hidden grid-cols-[9rem_1fr_1fr_7rem] gap-4 border-b border-ink-200 bg-ink-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-400 sm:grid">
        <span>Attribute</span><span>Lost report</span><span>Found report</span><span>AI verdict</span>
      </div>
      <ul className="divide-y divide-ink-100">
        {rows(lost, found).map((r) => {
          const o = outcomeOf(r.key);
          const { icon: Icon, chip, label } = styles[o];
          return (
            <li key={r.key} className="grid gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[9rem_1fr_1fr_7rem] sm:items-center">
              <span className="font-medium text-ink-800">{r.label}</span>
              <span className="text-ink-700"><span className="mr-1.5 text-xs text-ink-400 sm:hidden">Lost:</span>{r.lost}</span>
              <span className="text-ink-700"><span className="mr-1.5 text-xs text-ink-400 sm:hidden">Found:</span>{r.found}</span>
              <span className={cn('inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', chip)}><Icon className="size-3" aria-hidden />{label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
