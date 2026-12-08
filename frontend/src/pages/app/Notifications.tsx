import { Link } from 'react-router-dom';
import { BellOff } from 'lucide-react';
import { Card } from '../../components/common/ui';
import { Notice, PageHeader } from '../../components/common/States';
import { NotificationList, type AppNotification } from '../../components/common/NotificationList';

/** The backend has no notifications endpoint yet, so there is nothing to load. */
const NOTIFICATIONS_API_AVAILABLE = false;
const items: AppNotification[] = [];

export default function Notifications() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Notifications" description="Match, verification, recovery and report updates." />
      <Card className="overflow-hidden">
        {NOTIFICATIONS_API_AVAILABLE ? (
          <NotificationList items={items} />
        ) : (
          <div className="space-y-4 p-6">
            <div className="flex flex-col items-center text-center">
              <span className="mb-3 grid size-11 place-items-center rounded-full bg-ink-100 text-ink-500"><BellOff className="size-5" aria-hidden /></span>
              <h2 className="text-sm font-semibold text-ink-900">Notifications are not connected yet</h2>
              <p className="mt-1 max-w-md text-sm text-ink-500">This is a planned integration: the backend does not provide a notifications service yet, so nothing is delivered here.</p>
            </div>
            <Notice tone="info" title="Where to see updates today">
              New matches appear under <Link className="font-medium underline" to="/app/matches">Discover matches</Link>, and handover progress under <Link className="font-medium underline" to="/app/recoveries">Recoveries</Link>.
            </Notice>
          </div>
        )}
      </Card>
    </div>
  );
}
