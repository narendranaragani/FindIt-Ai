import { Check } from 'lucide-react';
import type { MatchStatus } from '../../types/api';
import { cn } from '../../utils/cn';

const STEPS = ['Match found', 'Verify ownership', 'Arrange recovery', 'Returned'];
// Index of the step currently in progress for each status (4 = everything done).
const CURRENT: Record<Exclude<MatchStatus, 'REJECTED'>, number> = { PENDING: 1, VERIFIED: 2, COMPLETED: 4 };

/** Progress of a match through the real backend state machine. Rejected matches show no progress. */
export function MatchProgress({ status }: { status: MatchStatus }) {
  if (status === 'REJECTED') return null;
  const current = CURRENT[status];
  return (
    <ol aria-label="Match progress" className="grid grid-cols-4 gap-2">
      {STEPS.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="min-w-0" aria-current={active ? 'step' : undefined}>
            <div className="flex items-center gap-2">
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors',
                done ? 'bg-brand-600 text-white' : active ? 'border-2 border-brand-600 bg-brand-50 text-brand-700' : 'border border-ink-300 text-ink-400')}>
                {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
              </span>
              <span className={cn('h-0.5 flex-1 rounded-full', i === STEPS.length - 1 ? 'hidden' : done ? 'bg-brand-600' : 'bg-ink-200')} aria-hidden />
            </div>
            <p className={cn('mt-1.5 truncate text-xs', done || active ? 'font-medium text-ink-800' : 'text-ink-400')}>{label}</p>
          </li>
        );
      })}
    </ol>
  );
}
