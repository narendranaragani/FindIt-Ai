import { cn } from '../../utils/cn';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number | undefined;
}

export function Tabs<T extends string>({ items, value, onChange, label }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto rounded-lg bg-ink-100 p-1">
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            role="tab"
            type="button"
            aria-selected={selected}
            onClick={() => onChange(item.value)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              selected ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-600 hover:text-ink-900'
            )}
          >
            {item.label}
            {item.count !== undefined && <span className="rounded-full bg-ink-100 px-1.5 text-xs text-ink-600">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
