import { Download, Shield } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { ROLE_DEFINITIONS } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { AuditLogEntry } from '../../types/domain';
import { downloadCsv, formatDateTime } from '../../utils/format';

export const AuditLogsPage: React.FC = () => {
  const { settings, dataVersion } = useAppStore();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState('all');

  const tz = settings?.timezone ?? 'UTC';

  useEffect(() => {
    let active = true;
    setLoading(true);
    services.audit
      .list()
      .then((rows) => {
        if (active) setLogs(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataVersion]);

  const entityTypes = useMemo(() => Array.from(new Set(logs.map((l) => l.entityType))).sort(), [logs]);

  const filtered = useMemo(
    () => (entityFilter === 'all' ? logs : logs.filter((l) => l.entityType === entityFilter)),
    [logs, entityFilter]
  );

  const handleExport = () => {
    downloadCsv(
      `meridian-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Action', 'Entity Type', 'Entity Ref', 'Actor', 'Role', 'Summary'],
      filtered.map((l) => [l.timestamp, l.action, l.entityType, l.entityReference, l.actorName, l.actorRole, l.summary])
    );
  };

  const columns: ColumnDef<AuditLogEntry>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortValue: (l) => l.timestamp,
      render: (l) => (
        <span className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
          {formatDateTime(l.timestamp, tz)}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Event Action',
      sortValue: (l) => l.action,
      render: (l) => (
        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">{l.action}</span>
      ),
    },
    {
      key: 'entity',
      header: 'Entity',
      sortValue: (l) => l.entityReference,
      render: (l) => (
        <div>
          <span className="font-mono text-xs font-medium text-sky-700 dark:text-sky-400">{l.entityReference}</span>
          <span className="ml-1.5 text-[11px] uppercase text-slate-400">{l.entityType}</span>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      hideOnMobile: true,
      sortValue: (l) => l.actorName,
      render: (l) => (
        <div>
          <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{l.actorName}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {ROLE_DEFINITIONS[l.actorRole]?.label ?? l.actorRole}
          </p>
        </div>
      ),
    },
    {
      key: 'summary',
      header: 'Summary',
      render: (l) => <span className="text-xs text-slate-700 dark:text-slate-300">{l.summary}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance & Audit Logs"
        subtitle="Append-only operational ledger recording shipment transitions, financial postings, container assignments, and role updates."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Audit Logs' }]}
        actions={
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        }
      />

      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Shield className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>
          Audit records are append-only in this workspace and cannot be modified or deleted by operational users.
        </span>
      </div>

      <DataTable
        rows={filtered}
        columns={columns}
        getRowKey={(l) => l.id}
        loading={loading}
        pageSize={15}
        searchPlaceholder="Search action, entity reference, actor, or summary..."
        searchFilter={(l, q) =>
          l.action.toLowerCase().includes(q) ||
          l.entityReference.toLowerCase().includes(q) ||
          l.actorName.toLowerCase().includes(q) ||
          l.summary.toLowerCase().includes(q)
        }
        toolbarRight={
          <div className="flex items-center gap-2">
            <label htmlFor="audit-entity-filter" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Domain:
            </label>
            <select
              id="audit-entity-filter"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">All Domains</option>
              {entityTypes.map((et) => (
                <option key={et} value={et}>
                  {et}
                </option>
              ))}
            </select>
          </div>
        }
      />
    </div>
  );
};
