import { Archive, Download, Plus, Upload } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { ConfirmDialog } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { SHIPMENT_STATUS_LABELS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Carrier, Container, Customer, Shipment, ShipmentStatus, TransportMode } from '../../types/domain';
import { downloadCsv, formatDateOnly, formatWeight } from '../../utils/format';
import { formatMoney } from '../../utils/money';
import { CsvImportModal } from './CsvImportModal';
import { ShipmentFormModal } from './ShipmentFormModal';

export const ShipmentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();

  const [loading, setLoading] = useState(true);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);

  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | 'all'>('all');
  const [modeFilter, setModeFilter] = useState<TransportMode | 'all'>('all');
  const [formOpen, setFormOpen] = useState(searchParams.get('new') === '1');
  const [importOpen, setImportOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Shipment | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setFormOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [shp, cus, car, cnt] = await Promise.all([
        services.shipments.list(false),
        services.customers.list(),
        services.fleet.listCarriers(),
        services.containers.list(),
      ]);
      if (cancelled) return;
      const scoped =
        actor.role === 'customer' && actor.customerId
          ? shp.filter((s) => s.customerId === actor.customerId)
          : shp;
      setShipments(scoped);
      setCustomers(cus);
      setCarriers(car);
      setContainers(cnt);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [actor.role, actor.customerId, dataVersion]);

  const filtered = useMemo(() => {
    return shipments.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (modeFilter !== 'all' && s.transportMode !== modeFilter) return false;
      return true;
    });
  }, [shipments, statusFilter, modeFilter]);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);

  const handleExportCsv = () => {
    downloadCsv(
      'meridian_shipments_export.csv',
      ['Reference', 'Tracking', 'Title', 'Customer', 'Origin', 'Destination', 'Mode', 'Status', 'Weight_KG', 'Volume_CBM', 'Expected_Arrival', 'Cost', 'Currency'],
      filtered.map((s) => [
        s.reference,
        s.trackingNumber,
        s.title,
        customerMap.get(s.customerId) ?? s.customerId,
        `${s.origin.city} (${s.origin.countryCode})`,
        `${s.destination.city} (${s.destination.countryCode})`,
        s.transportMode,
        s.status,
        s.cargoWeightKg,
        s.cargoVolumeCbm,
        s.expectedArrival,
        (s.shippingCostMinor / 100).toFixed(2),
        s.currency,
      ])
    );
    addToast({ type: 'success', title: `Exported ${filtered.length} shipments to CSV` });
  };

  const columns: ColumnDef<Shipment>[] = [
    {
      key: 'reference',
      header: 'Reference',
      sortValue: (r) => r.reference,
      render: (r) => (
        <div>
          <Link
            to={`/shipments/${r.id}`}
            onClick={(e) => e.stopPropagation()}
            className="font-mono text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400"
          >
            {r.reference}
          </Link>
          <p className="font-mono text-[11px] text-slate-500">{r.trackingNumber}</p>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Shipment & Customer',
      sortValue: (r) => r.title,
      render: (r) => (
        <div className="max-w-[260px]">
          <p className="truncate font-medium text-slate-900 dark:text-slate-100">{r.title}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {customerMap.get(r.customerId) ?? 'Customer'} · {r.priority}
          </p>
        </div>
      ),
    },
    {
      key: 'lane',
      header: 'Route Lane',
      hideOnMobile: true,
      sortValue: (r) => r.origin.city,
      render: (r) => (
        <span className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
          {r.origin.city}, {r.origin.countryCode} → {r.destination.city}, {r.destination.countryCode}
        </span>
      ),
    },
    {
      key: 'mode',
      header: 'Mode',
      hideOnMobile: true,
      sortValue: (r) => r.transportMode,
      render: (r) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {TRANSPORT_MODE_LABELS[r.transportMode]}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      render: (r) => (
        <StatusTag status={r.status} label={SHIPMENT_STATUS_LABELS[r.status]} />
      ),
    },
    {
      key: 'weight',
      header: 'Weight',
      align: 'right',
      hideOnMobile: true,
      sortValue: (r) => r.cargoWeightKg,
      render: (r) => (
        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
          {formatWeight(r.cargoWeightKg, settings?.unitSystem)}
        </span>
      ),
    },
    {
      key: 'eta',
      header: 'ETA',
      hideOnMobile: true,
      sortValue: (r) => r.expectedArrival,
      render: (r) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
          {formatDateOnly(r.expectedArrival, settings?.timezone)}
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Freight Value',
      align: 'right',
      hideOnMobile: true,
      sortValue: (r) => r.shippingCostMinor,
      render: (r) => (
        <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
          {formatMoney(r.shippingCostMinor, r.currency)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {hasPermission(actor.role, 'shipments:delete') && (
            <button
              type="button"
              onClick={() => setArchiveTarget(r)}
              title="Archive shipment"
              aria-label={`Archive shipment ${r.reference}`}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Shipment Management"
        subtitle="Manage international cargo movements, carrier assignments, container allocations, and status lifecycles"
        breadcrumbs={[{ label: 'Operations', to: '/' }, { label: 'Shipments' }]}
        actions={
          <>
            {hasPermission(actor.role, 'reports:export') && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
            {hasPermission(actor.role, 'shipments:create') && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import CSV
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
                >
                  <Plus className="h-4 w-4" />
                  New Shipment
                </button>
              </>
            )}
          </>
        }
      />

      <DataTable
        rows={filtered}
        columns={columns}
        getRowKey={(r) => r.id}
        loading={loading}
        onRowClick={(r) => navigate(`/shipments/${r.id}`)}
        searchPlaceholder="Search by reference, tracking #, title, origin, or destination..."
        searchFilter={(r, q) =>
          r.reference.toLowerCase().includes(q) ||
          r.trackingNumber.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.origin.city.toLowerCase().includes(q) ||
          r.destination.city.toLowerCase().includes(q)
        }
        toolbarRight={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ShipmentStatus | 'all')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Statuses</option>
              {Object.entries(SHIPMENT_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by transport mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as TransportMode | 'all')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Modes</option>
              {Object.entries(TRANSPORT_MODE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        }
        emptyTitle="No shipments match your filters"
        emptyDescription="Create a new shipment or clear the active status and transport mode filters."
      />

      <ShipmentFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          if (searchParams.get('new')) {
            searchParams.delete('new');
            setSearchParams(searchParams);
          }
        }}
        customers={customers}
        carriers={carriers}
        containers={containers}
      />

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingShipments={shipments}
        customers={customers}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title={`Archive Shipment ${archiveTarget?.reference ?? ''}`}
        message="Archiving removes this shipment from active operational boards while preserving linked invoices and audit trails."
        confirmLabel="Archive Shipment"
        danger
        onConfirm={async () => {
          if (!archiveTarget) return;
          await services.shipments.archive(archiveTarget.id, actor);
          bumpDataVersion();
          addToast({ type: 'info', title: `Shipment ${archiveTarget.reference} archived` });
        }}
      />
    </div>
  );
};
