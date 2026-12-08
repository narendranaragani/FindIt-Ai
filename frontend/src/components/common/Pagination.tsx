import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui';
import type { Pagination as Meta } from '../../types/api';

export function Pagination({ meta, onPage, label = 'results' }: { meta: Meta; onPage: (page: number) => void; label?: string }) {
  if (meta.total === 0) return null;
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.page * meta.limit, meta.total);
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-ink-100 px-4 py-3 text-sm text-ink-600">
      <p>
        {from}–{to} of {meta.total} {label}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={!meta.hasPreviousPage} onClick={() => onPage(meta.page - 1)} icon={<ChevronLeft className="size-4" aria-hidden />}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={!meta.hasNextPage} onClick={() => onPage(meta.page + 1)}>
          Next <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
