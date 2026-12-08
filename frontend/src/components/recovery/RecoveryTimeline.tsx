import { AlertTriangle, Ban, Check } from 'lucide-react';
import type { RecoveryStatus } from '../../types/api';
import { cn } from '../../utils/cn';

const STEPS: Array<{ status: RecoveryStatus; label: string }> = [
  { status: 'INITIATED', label: 'Initiated' },
  { status: 'PROPOSED', label: 'Proposed' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'HANDED_OVER', label: 'Handed over' },
  { status: 'COMPLETED', label: 'Completed' },
];

export function RecoveryTimeline({ status }: { status: RecoveryStatus }) {
  const terminalOff = status === 'CANCELLED' || status === 'DISPUTED';
  const index = terminalOff ? -1 : STEPS.findIndex((s) => s.status === status);
  return (
    <div>
      <ol className="flex items-start" aria-label="Recovery progress">
        {STEPS.map((s, i) => {
          const done = i < index || status === 'COMPLETED';
          const current = i === index && status !== 'COMPLETED';
          return (
            <li key={s.status} className="flex flex-1 flex-col items-center last:flex-none sm:flex-row sm:items-center" aria-current={current ? 'step' : undefined}>
              <div className="flex flex-col items-center gap-1.5">
                <span className={cn('grid size-8 place-items-center rounded-full text-xs font-semibold ring-4 ring-surface', done ? 'bg-brand-600 text-white' : current ? 'bg-surface text-brand-700 ring-brand-200 outline-2 outline-brand-600' : 'bg-ink-100 text-ink-400', terminalOff && 'opacity-50')}>
                  {done ? <Check className="size-4" aria-hidden /> : i + 1}
                </span>
                <span className={cn('text-center text-[11px] font-medium leading-tight sm:text-xs', current || done ? 'text-ink-900' : 'text-ink-400')}>{s.label}</span>
              </div>
              {i < STEPS.length - 1 && <span aria-hidden className={cn('mx-1 mt-4 hidden h-0.5 flex-1 sm:block', i < index || status === 'COMPLETED' ? 'bg-brand-600' : 'bg-ink-200')} />}
            </li>
          );
        })}
      </ol>
      {terminalOff && (
        <p className={cn('mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium', status === 'DISPUTED' ? 'bg-red-50 text-red-800' : 'bg-ink-100 text-ink-700')}>
          {status === 'DISPUTED' ? <AlertTriangle className="size-4" aria-hidden /> : <Ban className="size-4" aria-hidden />}
          {status === 'DISPUTED' ? 'This recovery is disputed and has been paused.' : 'This recovery was cancelled and the reports were released.'}
        </p>
      )}
    </div>
  );
}
