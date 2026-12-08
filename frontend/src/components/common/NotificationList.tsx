import { Bell } from 'lucide-react';
import { timeAgo } from '../../utils/format';
import { EmptyState } from './States';

export interface AppNotification {
  id: string;
  kind: 'MATCH' | 'VERIFICATION' | 'RECOVERY' | 'REPORT';
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

/** Reusable renderer. It displays whatever a future notifications API supplies — nothing is invented here. */
export function NotificationList({ items }: { items: AppNotification[] }) {
  if (items.length === 0) return <EmptyState icon={<Bell className="size-5" aria-hidden />} title="No notifications" />;
  return (
    <ul className="divide-y divide-ink-100">
      {items.map((n) => (
        <li key={n.id} className="flex gap-3 px-4 py-3.5">
          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? 'bg-ink-200' : 'bg-brand-600'}`} aria-hidden />
          <div className="min-w-0"><p className="text-sm font-medium text-ink-900">{n.title}</p><p className="text-sm text-ink-600">{n.body}</p><p className="mt-0.5 text-xs text-ink-400">{timeAgo(n.createdAt)}</p></div>
        </li>
      ))}
    </ul>
  );
}
