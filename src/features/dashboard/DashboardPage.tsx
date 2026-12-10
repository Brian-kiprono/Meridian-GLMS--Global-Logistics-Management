import { AlertTriangle, ArrowRight, Plus } from 'lucide-react';
import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { StatusTag } from '../../components/ui/StatusTag';
import { COUNTRIES, SHIPMENT_STATUS_LABELS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { computeOperationalAlerts, OperationalAlert } from '../../services/validation/businessRules';
import { useAppStore } from '../../stores/appStore';
import {
  AuditLogEntry,
  Container,
  Delivery,
  FreightBooking,
  Invoice,
  LogisticsDocument,
  Shipment,
  Vehicle,
  Warehouse,
} from '../../types/domain';
import { formatDateTime, formatVolume } from '../../utils/format';
import { formatMoney } from '../../utils/money';

const LazyDashboardCharts = lazy(() => import('./DashboardCharts'));

type TimeFilter = 'today' | '7d' | '30d' | '90d' | 'custom';

export const DashboardPage: React.FC = () => {
  const { actor, settings, dataVersion } = useAppStore();
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [loading, setLoading] = useState(true);

  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<FreightBooking[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [documents, setDocuments] = useState<LogisticsDocument[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [shp, cnt, veh, bkg, del, inv, wh, docs, aud] = await Promise.all([
        services.shipments.list(false),
        services.containers.list(),
        services.fleet.listVehicles(),
        services.freight.listBookings(),
        services.deliveries.list(),
        services.invoices.listInvoices(),
        services.warehouses.list(),
        services.documents.list(false),
        services.audit.list(),
      ]);
      if (cancelled) return;

      const scopedShipments =
        actor.role === 'customer' && actor.customerId
          ? shp.filter((s) => s.customerId === actor.customerId)
          : shp;
      const scopedInvoices =
        actor.role === 'customer' && actor.customerId
          ? inv.filter((i) => i.customerId === actor.customerId)
          : inv;

      setShipments(scopedShipments);
      setContainers(cnt);
      setVehicles(veh);
      setBookings(bkg);
      setDeliveries(del);
      setInvoices(scopedInvoices);
      setWarehouses(wh);
      setDocuments(docs);
      setAuditLogs(aud);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [actor.role, actor.customerId, dataVersion]);

  const filteredShipments = useMemo(() => {
    const now = Date.now();
    return shipments.filter((s) => {
      const createdMs = new Date(s.createdAt).getTime();
      if (timeFilter === 'today') {
        const startOfDay = new Date();
        startOfDay.setUTCHours(0, 0, 0, 0);
        return createdMs >= startOfDay.getTime();
      }
      if (timeFilter === '7d') return createdMs >= now - 7 * 86400000;
      if (timeFilter === '30d') return createdMs >= now - 30 * 86400000;
      if (timeFilter === '90d') return createdMs >= now - 90 * 86400000;
      if (timeFilter === 'custom') {
        const afterStart = customStart ? createdMs >= new Date(customStart).getTime() : true;
        const beforeEnd = customEnd ? createdMs <= new Date(customEnd).getTime() + 86400000 : true;
        return afterStart && beforeEnd;
      }
      return true;
    });
  }, [shipments, timeFilter, customStart, customEnd]);

  const metrics = useMemo(() => {
    const activeStatuses = ['booked', 'received', 'processing', 'ready_for_dispatch', 'dispatched', 'in_transit', 'at_port', 'customs_clearance', 'out_for_delivery', 'delayed', 'on_hold'];
    const totalShipments = filteredShipments.length;
    const inTransit = filteredShipments.filter((s) => ['in_transit', 'dispatched', 'at_port', 'out_for_delivery'].includes(s.status)).length;
    const pending = filteredShipments.filter((s) => ['draft', 'pending_confirmation', 'booked', 'received', 'processing'].includes(s.status)).length;
    const delivered = filteredShipments.filter((s) => s.status === 'delivered').length;
    const delayed = filteredShipments.filter((s) => s.status === 'delayed').length;
    const cancelled = filteredShipments.filter((s) => s.status === 'cancelled').length;
    const active = filteredShipments.filter((s) => activeStatuses.includes(s.status)).length;
    const totalCargoCbm = filteredShipments.reduce((acc, s) => acc + s.cargoVolumeCbm, 0);
    const activeContainers = containers.filter((c) => c.availability === 'in_use').length;
    const availableVehicles = vehicles.filter((v) => v.availability === 'available').length;
    const activeBookings = bookings.filter((b) => !['completed', 'cancelled'].includes(b.status)).length;
    const pendingDeliveries = deliveries.filter((d) => ['pending', 'assigned', 'scheduled', 'in_progress'].includes(d.status)).length;

    const defaultCurr = settings?.defaultCurrency ?? 'USD';
    const matchingCurrencyInvoices = invoices.filter((i) => i.currency === defaultCurr && i.status !== 'cancelled');
    const paidInvoicesMinor = matchingCurrencyInvoices.reduce((sum, i) => sum + i.paidMinor, 0);
    const outstandingInvoicesMinor = matchingCurrencyInvoices.reduce(
      (sum, i) => sum + Math.max(0, i.totalMinor - i.paidMinor),
      0
    );
    const estimatedShippingCostsMinor = filteredShipments
      .filter((s) => s.currency === defaultCurr)
      .reduce((sum, s) => sum + s.shippingCostMinor, 0);

    return {
      totalShipments,
      active,
      inTransit,
      pending,
      delivered,
      delayed,
      cancelled,
      totalCargoCbm,
      activeContainers,
      availableVehicles,
      activeBookings,
      pendingDeliveries,
      defaultCurr,
      paidInvoicesMinor,
      outstandingInvoicesMinor,
      estimatedShippingCostsMinor,
    };
  }, [filteredShipments, containers, vehicles, bookings, deliveries, invoices, settings]);

  const alerts: OperationalAlert[] = useMemo(() => {
    if (actor.role === 'customer') return [];
    return computeOperationalAlerts({
      shipments,
      containers,
      warehouses,
      deliveries,
      invoices,
      documents,
      vehicles,
    });
  }, [actor.role, shipments, containers, warehouses, deliveries, invoices, documents, vehicles]);

  const chartData = useMemo(() => {
    const statusColors: Record<string, string> = {
      in_transit: '#0284C7',
      delivered: '#16A34A',
      delayed: '#DC2626',
      customs_clearance: '#D97706',
      out_for_delivery: '#0EA5E9',
      booked: '#475569',
    };
    const statusMap = new Map<string, number>();
    for (const s of filteredShipments) {
      statusMap.set(s.status, (statusMap.get(s.status) ?? 0) + 1);
    }
    const statusData = Array.from(statusMap.entries()).map(([k, count]) => ({
      name: SHIPMENT_STATUS_LABELS[k as Shipment['status']] ?? k,
      count,
      color: statusColors[k] ?? '#64748B',
    }));

    const modes: Array<Shipment['transportMode']> = ['ocean', 'air', 'road', 'rail', 'multimodal'];
    const modeData = modes.map((m) => {
      const list = filteredShipments.filter((s) => s.transportMode === m);
      return {
        mode: TRANSPORT_MODE_LABELS[m].replace(' Freight', ''),
        shipments: list.length,
        delivered: list.filter((s) => s.status === 'delivered').length,
        delayed: list.filter((s) => s.status === 'delayed').length,
      };
    });

    const regionCounts = new Map<string, number>();
    for (const s of filteredShipments) {
      const originRegion = COUNTRIES.find((c) => c.code === s.origin.countryCode)?.region ?? 'International';
      regionCounts.set(originRegion, (regionCounts.get(originRegion) ?? 0) + 1);
    }
    const regionData = Array.from(regionCounts.entries()).map(([region, count]) => ({ region, count }));

    const bucketMap = new Map<string, { shipments: number; cargoCbm: number }>();
    const sorted = [...filteredShipments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const s of sorted) {
      const label = s.createdAt.slice(5, 10);
      const curr = bucketMap.get(label) ?? { shipments: 0, cargoCbm: 0 };
      curr.shipments += 1;
      curr.cargoCbm = Math.round((curr.cargoCbm + s.cargoVolumeCbm) * 10) / 10;
      bucketMap.set(label, curr);
    }
    const timelineData = Array.from(bucketMap.entries()).map(([label, v]) => ({
      label,
      shipments: v.shipments,
      cargoCbm: v.cargoCbm,
    }));

    return { statusData, modeData, regionData, timelineData };
  }, [filteredShipments]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Operations Command"
        subtitle="Real-time operational overview derived from stored shipments, containers, warehouses, fleet, and financial ledgers"
        actions={
          <>
            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {(['today', '7d', '30d', '90d', 'custom'] as TimeFilter[]).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeFilter(tf)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    timeFilter === tf
                      ? 'bg-[#0A2540] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {tf === 'today' ? 'Today' : tf === 'custom' ? 'Custom' : tf.toUpperCase()}
                </button>
              ))}
            </div>
            {hasPermission(actor.role, 'shipments:create') && (
              <Link
                to="/shipments?new=1"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                New Shipment
              </Link>
            )}
          </>
        }
      />

      {timeFilter === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            From:
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="ml-2 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            To:
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="ml-2 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section aria-label="Key Operational Metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Total Shipments', value: metrics.totalShipments, sub: `${metrics.active} active` },
          { label: 'In Transit', value: metrics.inTransit, sub: `${metrics.pending} pending` },
          { label: 'Delivered', value: metrics.delivered, sub: `${metrics.cancelled} cancelled` },
          { label: 'Delayed', value: metrics.delayed, sub: 'Requires attention', alert: metrics.delayed > 0 },
          {
            label: 'Cargo Volume',
            value: formatVolume(metrics.totalCargoCbm, settings?.unitSystem ?? 'metric'),
            sub: `${metrics.activeContainers}/${containers.length} containers active`,
          },
          {
            label: 'Fleet & Deliveries',
            value: `${metrics.availableVehicles}/${vehicles.length}`,
            sub: `${metrics.pendingDeliveries} pending deliveries`,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p
              className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                kpi.alert ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {loading ? '—' : kpi.value}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* Financial Snapshot */}
      {hasPermission(actor.role, 'invoices:view') && (
        <section
          aria-label="Financial Summary"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Paid Invoices ({metrics.defaultCurr})
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
              {formatMoney(metrics.paidInvoicesMinor, metrics.defaultCurr)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Outstanding Receivables ({metrics.defaultCurr})
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-amber-700 tabular-nums dark:text-amber-400">
              {formatMoney(metrics.outstandingInvoicesMinor, metrics.defaultCurr)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Booked Freight Value ({metrics.defaultCurr})
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatMoney(metrics.estimatedShippingCostsMinor, metrics.defaultCurr)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Freight Bookings</p>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {metrics.activeBookings}
            </p>
          </div>
        </section>
      )}

      {/* Lazy-Loaded Charts */}
      <Suspense
        fallback={
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-72 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        }
      >
        <LazyDashboardCharts
          statusData={chartData.statusData}
          modeData={chartData.modeData}
          regionData={chartData.regionData}
          timelineData={chartData.timelineData}
        />
      </Suspense>

      {/* Operational Alerts + Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rule-Based Operational Alerts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generated dynamically from active records, deadlines, capacity, and document checks
              </p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              {alerts.length}
            </span>
          </div>
          {alerts.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No operational exceptions detected across active records.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {alerts.slice(0, 7).map((alert) => (
                <li key={alert.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        alert.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {alert.title}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{alert.detail}</p>
                    </div>
                  </div>
                  <Link
                    to={alert.linkPath}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Inspect <ArrowRight className="h-3 w-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Operational Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Timestamped ledger of shipment, container, and billing events
              </p>
            </div>
            {hasPermission(actor.role, 'audit:view') && (
              <Link to="/audit" className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400">
                View Audit Log
              </Link>
            )}
          </div>
          {auditLogs.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">No recent events logged.</div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {auditLogs.slice(0, 7).map((log) => (
                <li key={log.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                        {log.entityReference}
                      </span>
                      <StatusTag status={log.action.includes('CANCEL') || log.action.includes('DELAY') ? 'delayed' : 'info'} label={log.action.replace(/_/g, ' ')} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{log.summary}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {log.actorName} · {formatDateTime(log.timestamp, settings?.timezone)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
