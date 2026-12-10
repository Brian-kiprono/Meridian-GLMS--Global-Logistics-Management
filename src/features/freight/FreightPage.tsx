import { ArrowRight, Plus, Ship } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { CURRENCIES, GLOBAL_HUBS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { calculateSampleFreightCostMinor } from '../../services/validation/businessRules';
import { freightBookingSchema } from '../../services/validation/schemas';
import { useAppStore } from '../../stores/appStore';
import { Carrier, CurrencyCode, Customer, FreightBooking, TransportMode } from '../../types/domain';
import { formatDateOnly, formatWeight } from '../../utils/format';
import { formatMoney } from '../../utils/money';

export const FreightPage: React.FC = () => {
  const navigate = useNavigate();
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [bookings, setBookings] = useState<FreightBooking[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Booking Request Form
  const [customerId, setCustomerId] = useState('');
  const [carrierId, setCarrierId] = useState('');
  const [originCode, setOriginCode] = useState('CNSHA');
  const [destCode, setDestCode] = useState('NLRTM');
  const [mode, setMode] = useState<TransportMode>('ocean');
  const [cargoDescription, setCargoDescription] = useState('');
  const [weightKg, setWeightKg] = useState('3200');
  const [volumeCbm, setVolumeCbm] = useState('14.0');
  const [incoterm, setIncoterm] = useState<FreightBooking['incoterm']>('CIF');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [departureDate, setDepartureDate] = useState(new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [bkg, cus, car] = await Promise.all([
        services.freight.listBookings(),
        services.customers.list(),
        services.fleet.listCarriers(),
      ]);
      const scopedBkg =
        actor.role === 'customer' && actor.customerId
          ? bkg.filter((b) => b.customerId === actor.customerId)
          : bkg;
      setBookings(scopedBkg);
      setCustomers(cus);
      setCarriers(car);
      if (cus[0]) setCustomerId((prev) => prev || cus[0].id);
      if (car[0]) setCarrierId((prev) => prev || car[0].id);
      setLoading(false);
    })();
  }, [actor.role, actor.customerId, dataVersion]);

  const sampleEstimatedMinor = useMemo(
    () => calculateSampleFreightCostMinor(mode, Number(weightKg) || 0, Number(volumeCbm) || 0),
    [mode, weightKg, volumeCbm]
  );

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const carrierMap = useMemo(() => new Map(carriers.map((c) => [c.id, c.name])), [carriers]);

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    const origin = GLOBAL_HUBS.find((h) => h.portOrHubCode === originCode) ?? GLOBAL_HUBS[0];
    const destination = GLOBAL_HUBS.find((h) => h.portOrHubCode === destCode) ?? GLOBAL_HUBS[1];

    const parsed = freightBookingSchema.safeParse({
      customerId,
      carrierId: carrierId || undefined,
      origin,
      destination,
      transportMode: mode,
      cargoDescription: cargoDescription.trim(),
      weightKg: Number(weightKg),
      volumeCbm: Number(volumeCbm),
      incoterm,
      currency,
      scheduledDeparture: new Date(`${departureDate}T08:00:00Z`).toISOString(),
    });

    if (!parsed.success) {
      addToast({ type: 'error', title: 'Validation error', detail: parsed.error.issues[0]?.message });
      return;
    }

    try {
      const created = await services.freight.createBooking(
        {
          ...parsed.data,
          estimatedCostMinor: sampleEstimatedMinor,
          isSampleRate: true,
        },
        actor
      );
      bumpDataVersion();
      setModalOpen(false);
      setCargoDescription('');
      addToast({
        type: 'success',
        title: `Quote ${created.quotationReference} & Booking ${created.bookingReference} created`,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const handleConfirm = async (bkg: FreightBooking) => {
    await services.freight.updateBookingStatus(bkg.id, 'confirmed', actor);
    bumpDataVersion();
    addToast({ type: 'success', title: `Booking ${bkg.bookingReference} confirmed` });
  };

  const handleConvert = async (bkg: FreightBooking) => {
    try {
      const shp = await services.freight.convertBookingToShipment(bkg.id, actor);
      bumpDataVersion();
      addToast({ type: 'success', title: `Converted to Shipment ${shp.reference}` });
      navigate(`/shipments/${shp.id}`);
    } catch (err) {
      addToast({ type: 'error', title: 'Conversion failed', detail: err instanceof Error ? err.message : 'Error' });
    }
  };

  const columns: ColumnDef<FreightBooking>[] = [
    {
      key: 'ref',
      header: 'Booking / Quote',
      sortValue: (r) => r.bookingReference,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">{r.bookingReference}</p>
          <p className="font-mono text-[11px] text-slate-500">{r.quotationReference}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer & Cargo',
      render: (r) => (
        <div>
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
            {customerMap.get(r.customerId) ?? r.customerId}
          </p>
          <p className="max-w-[240px] truncate text-[11px] text-slate-500">{r.cargoDescription}</p>
        </div>
      ),
    },
    {
      key: 'lane',
      header: 'Lane & Mode',
      hideOnMobile: true,
      render: (r) => (
        <div className="text-xs">
          <p>
            {r.origin.city} → {r.destination.city}
          </p>
          <p className="text-[11px] text-slate-500">
            {TRANSPORT_MODE_LABELS[r.transportMode]} · {r.incoterm} · {carrierMap.get(r.carrierId ?? '') ?? 'Unassigned'}
          </p>
        </div>
      ),
    },
    {
      key: 'load',
      header: 'Weight / Departure',
      hideOnMobile: true,
      render: (r) => (
        <div className="font-mono text-xs">
          <p>{formatWeight(r.weightKg, settings?.unitSystem)}</p>
          <p className="text-[11px] text-slate-500">{formatDateOnly(r.scheduledDeparture, settings?.timezone)}</p>
        </div>
      ),
    },
    {
      key: 'estimate',
      header: 'Sample Tariff Estimate',
      align: 'right',
      sortValue: (r) => r.estimatedCostMinor,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold">{formatMoney(r.estimatedCostMinor, r.currency)}</p>
          {r.isSampleRate && <p className="text-[10px] text-slate-500">Sample Demo Rate</p>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusTag status={r.status} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          {r.status === 'quoted' && hasPermission(actor.role, 'freight:manage') && (
            <button
              type="button"
              onClick={() => handleConfirm(r)}
              className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700"
            >
              Confirm
            </button>
          )}
          {r.status === 'confirmed' && !r.convertedShipmentId && hasPermission(actor.role, 'shipments:create') && (
            <button
              type="button"
              onClick={() => handleConvert(r)}
              className="inline-flex items-center gap-1 rounded bg-[#0A2540] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#113457]"
            >
              Create Shipment <ArrowRight className="h-3 w-3" />
            </button>
          )}
          {r.convertedShipmentId && (
            <button
              type="button"
              onClick={() => navigate(`/shipments/${r.convertedShipmentId}`)}
              className="text-[11px] font-medium text-sky-700 hover:underline dark:text-sky-400"
            >
              View Shipment
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Freight Quotations & Bookings"
        subtitle="Manage multimodal freight requests, sample tariff quotations, carrier allocations, and shipment conversions"
        breadcrumbs={[{ label: 'Operations', to: '/' }, { label: 'Freight' }]}
        actions={
          hasPermission(actor.role, 'freight:manage') && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              New Freight Request
            </button>
          )
        }
      />

      <DataTable
        rows={bookings}
        columns={columns}
        getRowKey={(r) => r.id}
        loading={loading}
        searchPlaceholder="Search booking reference, quote #, or cargo..."
        searchFilter={(r, q) =>
          r.bookingReference.toLowerCase().includes(q) ||
          r.quotationReference.toLowerCase().includes(q) ||
          r.cargoDescription.toLowerCase().includes(q)
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Freight Quote & Booking Request"
        subtitle="Calculates an indicative estimate using Sample Demo Tariffs (not live carrier spot market rates)"
      >
        <form onSubmit={handleCreateBooking} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium">Customer *</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Preferred Carrier</label>
              <select
                value={carrierId}
                onChange={(e) => setCarrierId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {carriers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Origin Hub *</label>
              <select
                value={originCode}
                onChange={(e) => setOriginCode(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {GLOBAL_HUBS.map((h) => (
                  <option key={h.portOrHubCode} value={h.portOrHubCode}>
                    {h.city}, {h.countryCode} ({h.portOrHubCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Destination Hub *</label>
              <select
                value={destCode}
                onChange={(e) => setDestCode(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {GLOBAL_HUBS.map((h) => (
                  <option key={h.portOrHubCode} value={h.portOrHubCode}>
                    {h.city}, {h.countryCode} ({h.portOrHubCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Transport Mode *</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as TransportMode)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {Object.entries(TRANSPORT_MODE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium">Incoterm</label>
                <select
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value as FreightBooking['incoterm'])}
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {['CIF', 'FOB', 'EXW', 'DDP', 'DAP'].map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium">Cargo Description *</label>
              <input
                type="text"
                required
                value={cargoDescription}
                onChange={(e) => setCargoDescription(e.target.value)}
                placeholder="e.g., Palletized medical laboratory centrifuges"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Weight (kg) *</label>
              <input
                type="number"
                step="0.1"
                min="1"
                required
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Volume (m³) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={volumeCbm}
                onChange={(e) => setVolumeCbm(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Scheduled Departure *</label>
              <input
                type="date"
                required
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Ship className="h-3.5 w-3.5" />
                Sample Tariff Estimate
              </div>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {formatMoney(sampleEstimatedMinor, currency)}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              Generate Quote & Booking
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
