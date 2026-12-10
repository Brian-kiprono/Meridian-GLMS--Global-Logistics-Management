import { Download, Printer } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { StatusTag } from '../../components/ui/StatusTag';
import { SHIPMENT_STATUS_LABELS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import {
  Carrier,
  Container,
  Customer,
  Delivery,
  FreightBooking,
  Invoice,
  Shipment,
  ShipmentStatus,
  StockMovement,
  TransportMode,
  Warehouse,
} from '../../types/domain';
import { downloadCsv, formatDateOnly } from '../../utils/format';
import { formatMoney } from '../../utils/money';

type ReportTab =
  | 'shipment_perf'
  | 'delivery_perf'
  | 'freight_activity'
  | 'cargo_movements'
  | 'container_util'
  | 'warehouse_util'
  | 'carrier_perf'
  | 'delayed_shipments'
  | 'customer_activity'
  | 'financial_records';

const REPORT_TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'shipment_perf', label: 'Shipment Performance' },
  { id: 'delivery_perf', label: 'Delivery Performance' },
  { id: 'freight_activity', label: 'Freight Activity' },
  { id: 'cargo_movements', label: 'Cargo Movements' },
  { id: 'container_util', label: 'Container Utilization' },
  { id: 'warehouse_util', label: 'Warehouse Utilization' },
  { id: 'carrier_perf', label: 'Carrier Performance' },
  { id: 'delayed_shipments', label: 'Delayed Shipments' },
  { id: 'customer_activity', label: 'Customer Activity' },
  { id: 'financial_records', label: 'Financial Records' },
];

export const ReportsPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast } = useAppStore();
  const [activeTab, setActiveTab] = useState<ReportTab>('shipment_perf');

  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [bookings, setBookings] = useState<FreightBooking[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  // Filters
  const [modeFilter, setModeFilter] = useState<TransportMode | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | 'all'>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState('');

  useEffect(() => {
    (async () => {
      const [shp, del, bkg, mov, cnt, wh, car, cus, inv] = await Promise.all([
        services.shipments.list(false),
        services.deliveries.list(),
        services.freight.listBookings(),
        services.warehouses.listMovements(),
        services.containers.list(),
        services.warehouses.list(),
        services.fleet.listCarriers(),
        services.customers.list(),
        services.invoices.listInvoices(),
      ]);
      const scopedCus =
        actor.role === 'customer' && actor.customerId
          ? cus.filter((c) => c.id === actor.customerId)
          : cus;
      const scopedShp =
        actor.role === 'customer' && actor.customerId
          ? shp.filter((s) => s.customerId === actor.customerId)
          : shp;
      const scopedShpIds = new Set(scopedShp.map((s) => s.id));
      const scopedDel =
        actor.role === 'customer' && actor.customerId
          ? del.filter((d) => scopedShpIds.has(d.shipmentId))
          : del;
      const scopedBkg =
        actor.role === 'customer' && actor.customerId
          ? bkg.filter((b) => b.customerId === actor.customerId)
          : bkg;
      const scopedInv =
        actor.role === 'customer' && actor.customerId
          ? inv.filter((i) => i.customerId === actor.customerId)
          : inv;

      setShipments(scopedShp);
      setDeliveries(scopedDel);
      setBookings(scopedBkg);
      setMovements(mov);
      setContainers(cnt);
      setWarehouses(wh);
      setCarriers(car);
      setCustomers(scopedCus);
      setInvoices(scopedInv);
    })();
  }, [actor.role, actor.customerId, dataVersion]);

  const filteredShipments = useMemo(() => {
    const loc = locationFilter.trim().toLowerCase();
    return shipments.filter((s) => {
      if (modeFilter !== 'all' && s.transportMode !== modeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (customerFilter !== 'all' && s.customerId !== customerFilter) return false;
      if (loc && !`${s.origin.city} ${s.destination.city}`.toLowerCase().includes(loc)) return false;
      return true;
    });
  }, [shipments, modeFilter, statusFilter, customerFilter, locationFilter]);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);

  const handleExportActiveReport = () => {
    if (activeTab === 'shipment_perf' || activeTab === 'delayed_shipments') {
      const list =
        activeTab === 'delayed_shipments'
          ? filteredShipments.filter((s) => s.status === 'delayed')
          : filteredShipments;
      downloadCsv(
        `report_${activeTab}.csv`,
        ['Reference', 'Customer', 'Origin', 'Destination', 'Mode', 'Status', 'ETA'],
        list.map((s) => [
          s.reference,
          customerMap.get(s.customerId) ?? s.customerId,
          s.origin.city,
          s.destination.city,
          s.transportMode,
          s.status,
          s.expectedArrival,
        ])
      );
    } else if (activeTab === 'financial_records') {
      downloadCsv(
        'report_financial_records.csv',
        ['Invoice', 'Customer', 'Currency', 'Total', 'Paid', 'Status', 'Due'],
        invoices.map((i) => [
          i.invoiceNumber,
          customerMap.get(i.customerId) ?? i.customerId,
          i.currency,
          (i.totalMinor / 100).toFixed(2),
          (i.paidMinor / 100).toFixed(2),
          i.status,
          i.dueAt,
        ])
      );
    } else if (activeTab === 'container_util') {
      downloadCsv(
        'report_container_utilization.csv',
        ['Container', 'Type', 'Weight_KG', 'Max_Weight_KG', 'Volume_CBM', 'Max_Volume_CBM', 'Status'],
        containers.map((c) => [
          c.containerNumber,
          c.type,
          c.currentWeightKg,
          c.maxWeightKg,
          c.currentVolumeCbm,
          c.maxVolumeCbm,
          c.availability,
        ])
      );
    } else if (activeTab === 'warehouse_util') {
      downloadCsv(
        'report_warehouse_utilization.csv',
        ['Code', 'Name', 'City', 'Occupied_CBM', 'Total_CBM', 'Utilization_%'],
        warehouses.map((w) => [
          w.code,
          w.name,
          w.city,
          w.occupiedCapacityCbm,
          w.totalCapacityCbm,
          Math.round((w.occupiedCapacityCbm / w.totalCapacityCbm) * 100),
        ])
      );
    } else {
      downloadCsv(
        `report_${activeTab}.csv`,
        ['Metric', 'Count'],
        [
          ['Shipments', filteredShipments.length],
          ['Deliveries', deliveries.length],
          ['Bookings', bookings.length],
        ]
      );
    }
    addToast({ type: 'success', title: 'Report CSV downloaded' });
  };

  return (
    <div className="space-y-4">
      <div className="no-print">
        <PageHeader
          title="Analytics & Operational Reports"
          subtitle="Dynamic reporting computed strictly from persisted operational, warehouse, carrier, and financial records"
          breadcrumbs={[{ label: 'Finance', to: '/' }, { label: 'Reports' }]}
          actions={
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
              {hasPermission(actor.role, 'reports:export') && (
                <button
                  type="button"
                  onClick={handleExportActiveReport}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              )}
            </>
          }
        />

        {/* Report Selector Tabs */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          {REPORT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === t.id
                  ? 'bg-[#0A2540] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as TransportMode | 'all')}
            className="rounded border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Modes</option>
            {Object.entries(TRANSPORT_MODE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ShipmentStatus | 'all')}
            className="rounded border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Statuses</option>
            {Object.entries(SHIPMENT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="rounded border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="search"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            placeholder="Filter by city/port..."
            className="rounded border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      </div>

      {/* Report Body */}
      <section className="print-only-container overflow-x-auto rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {(activeTab === 'shipment_perf' || activeTab === 'delayed_shipments') && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Reference</th>
                <th className="px-3 py-2.5">Customer</th>
                <th className="px-3 py-2.5">Lane</th>
                <th className="px-3 py-2.5">Mode</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">ETA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(activeTab === 'delayed_shipments'
                ? filteredShipments.filter((s) => s.status === 'delayed')
                : filteredShipments
              ).map((s) => (
                <tr key={s.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold">{s.reference}</td>
                  <td className="px-3 py-2.5">{customerMap.get(s.customerId) ?? s.customerId}</td>
                  <td className="px-3 py-2.5">
                    {s.origin.city} → {s.destination.city}
                  </td>
                  <td className="px-3 py-2.5">{TRANSPORT_MODE_LABELS[s.transportMode]}</td>
                  <td className="px-3 py-2.5">
                    <StatusTag status={s.status} label={SHIPMENT_STATUS_LABELS[s.status]} />
                  </td>
                  <td className="px-3 py-2.5 font-mono">{formatDateOnly(s.expectedArrival, settings?.timezone)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'delivery_perf' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Delivery Ref</th>
                <th className="px-3 py-2.5">Recipient</th>
                <th className="px-3 py-2.5">Scheduled</th>
                <th className="px-3 py-2.5">Completed</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold">{d.deliveryReference}</td>
                  <td className="px-3 py-2.5">{d.recipientName}</td>
                  <td className="px-3 py-2.5 font-mono">{formatDateOnly(d.scheduledAt, settings?.timezone)}</td>
                  <td className="px-3 py-2.5 font-mono">{formatDateOnly(d.completedAt, settings?.timezone)}</td>
                  <td className="px-3 py-2.5">
                    <StatusTag status={d.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'freight_activity' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Booking Ref</th>
                <th className="px-3 py-2.5">Lane</th>
                <th className="px-3 py-2.5">Mode</th>
                <th className="px-3 py-2.5 text-right">Estimate</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold">{b.bookingReference}</td>
                  <td className="px-3 py-2.5">
                    {b.origin.city} → {b.destination.city}
                  </td>
                  <td className="px-3 py-2.5">{TRANSPORT_MODE_LABELS[b.transportMode]}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{formatMoney(b.estimatedCostMinor, b.currency)}</td>
                  <td className="px-3 py-2.5">
                    <StatusTag status={b.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'cargo_movements' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Movement</th>
                <th className="px-3 py-2.5">Cargo Ref</th>
                <th className="px-3 py-2.5 text-right">Qty Delta</th>
                <th className="px-3 py-2.5 text-right">Volume Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2.5 font-mono">{formatDateOnly(m.occurredAt, settings?.timezone)}</td>
                  <td className="px-3 py-2.5 capitalize">{m.movementType}</td>
                  <td className="px-3 py-2.5 font-mono">{m.cargoReference}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{m.quantityDelta}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{m.volumeDeltaCbm} m³</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'container_util' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Container</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5 text-right">Weight Used</th>
                <th className="px-3 py-2.5 text-right">Volume Used</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {containers.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold">{c.containerNumber}</td>
                  <td className="px-3 py-2.5">{c.type}</td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {c.currentWeightKg} / {c.maxWeightKg} kg
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {c.currentVolumeCbm} / {c.maxVolumeCbm} m³
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusTag status={c.availability} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'warehouse_util' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Facility</th>
                <th className="px-3 py-2.5 text-right">Occupied (m³)</th>
                <th className="px-3 py-2.5 text-right">Capacity (m³)</th>
                <th className="px-3 py-2.5 text-right">Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {warehouses.map((w) => (
                <tr key={w.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold">{w.code}</td>
                  <td className="px-3 py-2.5">{w.name}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{w.occupiedCapacityCbm}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{w.totalCapacityCbm}</td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {Math.round((w.occupiedCapacityCbm / w.totalCapacityCbm) * 100)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'carrier_perf' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Carrier</th>
                <th className="px-3 py-2.5 text-right">Assigned Shipments</th>
                <th className="px-3 py-2.5 text-right">Delayed</th>
                <th className="px-3 py-2.5 text-right">On-Schedule Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {carriers.map((c) => {
                const list = shipments.filter((s) => s.carrierId === c.id);
                const delayed = list.filter((s) => s.status === 'delayed').length;
                const rate = list.length > 0 ? Math.round(((list.length - delayed) / list.length) * 100) : 100;
                return (
                  <tr key={c.id}>
                    <td className="px-3 py-2.5 font-medium">{c.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{list.length}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{delayed}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{rate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {activeTab === 'customer_activity' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Customer</th>
                <th className="px-3 py-2.5 text-right">Shipments</th>
                <th className="px-3 py-2.5 text-right">Bookings</th>
                <th className="px-3 py-2.5 text-right">Invoices</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {customers.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2.5 font-medium">{c.name}</td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {shipments.filter((s) => s.customerId === c.id).length}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {bookings.filter((b) => b.customerId === c.id).length}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {invoices.filter((i) => i.customerId === c.id).length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'financial_records' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5">Invoice #</th>
                <th className="px-3 py-2.5">Customer</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-right">Paid</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold">{i.invoiceNumber}</td>
                  <td className="px-3 py-2.5">{customerMap.get(i.customerId) ?? i.customerId}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{formatMoney(i.totalMinor, i.currency)}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{formatMoney(i.paidMinor, i.currency)}</td>
                  <td className="px-3 py-2.5">
                    <StatusTag status={i.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
};
