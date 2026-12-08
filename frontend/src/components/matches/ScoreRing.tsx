import type { MatchConfidence } from '../../types/api';
import { cn } from '../../utils/cn';

const stroke: Record<MatchConfidence, string> = { STRONG: 'stroke-emerald-500', POSSIBLE: 'stroke-amber-500', LOW: 'stroke-ink-400' };

/** Circular score indicator showing the backend score (0–100). */
export function ScoreRing({ score, level, size = 64, className }: { score: number; level: MatchConfidence; size?: number; className?: string }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score));
  return (
    <div className={cn('relative shrink-0', className)} style={{ width: size, height: size }} role="img" aria-label={`${pct} percent match`}>
      <svg viewBox="0 0 64 64" className="size-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-ink-100" />
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className={cn('transition-[stroke-dashoffset] duration-500', stroke[level])} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-semibold text-ink-900">{pct}%</span>
    </div>
  );
}
