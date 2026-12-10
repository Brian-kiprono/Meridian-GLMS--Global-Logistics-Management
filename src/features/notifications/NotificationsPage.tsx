import { Bell, Check, CheckCheck, ExternalLink, Filter } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { StatusTag } from '../../components/ui/StatusTag';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { AppNotification, NotificationCategory } from '../../types/domain';
import { formatDateTime } from '../../utils/format';

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  shipment: 'Shipments',
  booking: 'Freight Bookings',
  delivery: 'Deliveries',
  finance: 'Finance & Billing',
  warehouse: 'Warehouses',
  compliance: 'Compliance & Fleet',
};

export const NotificationsPage: React.FC = () => {
  const { settings, bumpDataVersion, addToast, dataVersion } = useAppStore();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const tz = settings?.timezone ?? 'UTC';

  useEffect(() => {
    let active = true;
    setLoading(true);
    services.notifications
      .list()
      .then((list) => {
        if (active) setItems(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataVersion]);

  const filtered = useMemo(() => {
    return items.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (unreadOnly && n.read) return false;
      return true;
    });
  }, [items, categoryFilter, unreadOnly]);

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);

  const handleMarkRead = async (id: string) => {
    await services.notifications.markRead(id);
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
    bumpDataVersion();
  };

  const handleMarkAllRead = async () => {
    await services.notifications.markAllRead();
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    bumpDataVersion();
    addToast({ type: 'success', title: 'All notifications marked as read' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operational Notifications"
        subtitle="Real-time alerts generated locally from shipment delays, capacity thresholds, document compliance, and invoice events."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Notifications' }]}
        actions={
          <div className="flex items-center gap-2">
            <Link
              to="/settings"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Alert Preferences
            </Link>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457] disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read ({unreadCount})
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <label htmlFor="notif-category" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Category:
          </label>
          <select
            id="notif-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | NotificationCategory)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="all">All Categories ({items.length})</option>
            {(Object.keys(CATEGORY_LABELS) as NotificationCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <label className="ml-2 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#0A2540]"
            />
            Unread only
          </label>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
          {filtered.length} alerts shown
        </span>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="divide-y divide-slate-200 p-4 dark:divide-slate-800">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="py-4 space-y-2">
                <div className="h-4 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-full max-w-lg animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Bell className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">No notifications match this filter</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              All operational thresholds in this view are clear.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((n) => (
              <li
                key={n.id}
                className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                  !n.read ? 'bg-sky-50/40 dark:bg-sky-950/20' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusTag status={n.severity} />
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {CATEGORY_LABELS[n.category]}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {formatDateTime(n.createdAt, tz)}
                    </span>
                    {!n.read && (
                      <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{n.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.linkPath && (
                    <Link
                      to={n.linkPath}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Inspect
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(n.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
