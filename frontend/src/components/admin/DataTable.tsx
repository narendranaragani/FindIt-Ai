import type { ReactNode } from 'react';
import { Card, Skeleton } from '../common/ui';
import { EmptyState, ErrorState } from '../common/States';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  emptyTitle: string;
  caption: string;
  footer?: ReactNode;
  dimmed?: boolean;
}

export function DataTable<T>({ columns, rows, rowKey, loading, error, onRetry, emptyTitle, caption, footer, dimmed }: Props<T>) {
  return (
    <Card className="overflow-hidden">
      {loading ? (
        <div className="space-y-2 p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : !rows || rows.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : (
        <div className={dimmed ? 'overflow-x-auto opacity-60 transition-opacity' : 'overflow-x-auto'}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b border-ink-100 bg-ink-50 text-xs uppercase tracking-wide text-ink-500">
              <tr>{columns.map((c) => <th key={c.header} scope="col" className={`px-4 py-3 font-semibold ${c.className ?? ''}`}>{c.header}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {rows.map((row) => (
                <tr key={rowKey(row)} className="hover:bg-ink-50/60">
                  {columns.map((c) => <td key={c.header} className={`px-4 py-3 align-middle ${c.className ?? ''}`}>{c.cell(row)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {footer}
    </Card>
  );
}
