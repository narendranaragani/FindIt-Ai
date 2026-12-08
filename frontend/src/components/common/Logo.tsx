import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { cn } from '../../utils/cn';

export function Logo({ to = '/', className, light }: { to?: string; className?: string; light?: boolean }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)} aria-label="FindIt AI home">
      <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white shadow-card">
        <Search className="size-4" strokeWidth={2.75} aria-hidden />
      </span>
      <span className={cn('text-lg', light ? 'text-white' : 'text-ink-900')}>
        FindIt <span className="text-brand-600">AI</span>
      </span>
    </Link>
  );
}
