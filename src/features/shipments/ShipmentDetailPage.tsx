import { Download, Edit3, FileText, MapPin, Plus, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ShipmentCorridorMap } from '../../components/maps/ShipmentCorridorMap';
import { StatusTag } from '../../components/ui/StatusTag';
import {
  ALLOWED_SHIPMENT_TRANSITIONS,
  DOCUMENT_CATEGORY_LABELS,
  SHIPMENT_STATUS_LABELS,
  TRANSPORT_MODE_LABELS,
} from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import {
  Carrier,
  Container,
  Customer,
  DocumentCategory,
  LogisticsDocument,
  LogisticsRoute,
  Shipment,
  ShipmentStatus,
  TrackingEvent,
} from '../../types/domain';
import { formatDateTime, formatFileSize, formatVolume, formatWeight } from '../../utils/format';
import { formatMoney } from '../../utils/money';
import { ShipmentFormModal } from './ShipmentFormModal';

export const ShipmentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();

  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [events, setEvents] = useState<TrackingEvent[]>([]);
  const [docs, setDocs] = useState<LogisticsDocument[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [routes, setRoutes] = useState<LogisticsRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);

  const [nextStatus, setNextStatus] = useState<ShipmentStatus | ''>('');
  const [transitionLoc, setTransitionLoc] = useState('');
  const [transitionCountry, setTransitionCountry] = useState('');
  const [transitionNote, setTransitionNote] = useState('');
  const [transitioning, setTransitioning] = useState(false);

  const [docCategory, setDocCategory] = useState<DocumentCategory>('bill_of_lading');
  const [docTitle, setDocTitle] = useState('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [shp, evts, allDocs, cus, car, cnt, rte] = await Promise.all([
        services.shipments.getById(id),
        services.tracking.getEventsByShipmentId(id),
        services.documents.list(false),
        services.customers.list(),
        services.fleet.listCarriers(),
        services.containers.list(),
        services.routing.listRoutes(),
      ]);
      if (cancelled) return;
      if (!shp || (actor.role === 'customer' && actor.customerId && shp.customerId !== actor.customerId)) {
        setShipment(null);
        setLoading(false);
        return;
      }
      setShipment(shp);
      setEvents(evts);
      setDocs(allDocs.filter((d) => d.shipmentId === id && (actor.role !== 'customer' || !d.isConfidential)));
      setCustomers(cus);
      setCarriers(car);
      setContainers(cnt);
      setRoutes(rte);
      const allowed = ALLOWED_SHIPMENT_TRANSITIONS[shp.status] ?? [];
      setNextStatus(allowed[0] ?? '');
      setTransitionLoc(shp.currentLocation?.city ?? shp.origin.city);
      setTransitionCountry(shp.currentLocation?.countryCode ?? shp.origin.countryCode);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, actor.role, actor.customerId, dataVersion]);

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading shipment dossier...</div>;
  }

  if (!shipment) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-semibold">Shipment record not found</p>
        <Link to="/shipments" className="mt-3 inline-block text-xs font-medium text-sky-700 hover:underline">
          Return to Shipments
        </Link>
      </div>
    );
  }

  const customer = customers.find((c) => c.id === shipment.customerId);
  const carrier = carriers.find((c) => c.id === shipment.carrierId);
  const container = containers.find((c) => c.id === shipment.containerId);
  const matchedRoute = routes.find((r) => r.id === shipment.routeId);
  const routePoints: Array<[number, number]> = matchedRoute
    ? matchedRoute.waypoints.map((w) => [w.lng, w.lat])
    : [
        [shipment.origin.lng, shipment.origin.lat],
        [shipment.destination.lng, shipment.destination.lat],
      ];
  const allowedNext = ALLOWED_SHIPMENT_TRANSITIONS[shipment.status] ?? [];

  const handleTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextStatus) return;
    setTransitioning(true);
    try {
      await services.shipments.transitionStatus(
        shipment.id,
        nextStatus,
        transitionLoc.trim(),
        transitionCountry.trim().toUpperCase(),
        transitionNote.trim(),
        actor
      );
      setTransitionNote('');
      bumpDataVersion();
      addToast({
        type: 'success',
        title: `Status updated to ${SHIPMENT_STATUS_LABELS[nextStatus]}`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Status transition blocked',
        detail: err instanceof Error ? err.message : 'Invalid transition',
      });
    } finally {
      setTransitioning(false);
    }
  };

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await services.documents.upload(
        {
          file,
          title: docTitle.trim() || `${DOCUMENT_CATEGORY_LABELS[docCategory]} — ${shipment.reference}`,
          category: docCategory,
          shipmentId: shipment.id,
          customerId: shipment.customerId,
          isConfidential: docCategory === 'customs_declaration',
        },
        actor
      );
      setDocTitle('');
      bumpDataVersion();
      addToast({ type: 'success', title: `Document "${file.name}" attached to ${shipment.reference}` });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Document upload failed',
        detail: err instanceof Error ? err.message : 'Validation error',
      });
    }
    e.target.value = '';
  };

  const handleDownload = async (doc: LogisticsDocument) => {
    try {
      const { blob, fileName } = await services.documents.download(doc.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Download failed',
        detail: err instanceof Error ? err.message : 'File missing',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${shipment.reference} · ${shipment.title}`}
        subtitle={`Tracking ${shipment.trackingNumber} · ${TRANSPORT_MODE_LABELS[shipment.transportMode]} · Priority: ${shipment.priority}`}
        breadcrumbs={[
          { label: 'Operations', to: '/' },
          { label: 'Shipments', to: '/shipments' },
          { label: shipment.reference },
        ]}
        actions={
          <>
            <Link
              to={`/track/${shipment.trackingNumber}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Public Tracking View
            </Link>
            {hasPermission(actor.role, 'shipments:edit') && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Details
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold">Operational Specifications</h2>
            <StatusTag status={shipment.status} label={SHIPMENT_STATUS_LABELS[shipment.status]} />
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Customer Account</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {customer ? (
                  <Link to={`/customers/${customer.id}`} className="text-sky-700 hover:underline dark:text-sky-400">
                    {customer.name} ({customer.customerReference})
                  </Link>
                ) : (
                  shipment.customerId
                )}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Assigned Carrier & Container</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {carrier?.name ?? 'Unassigned'} ·{' '}
                <span className="font-mono">{container?.containerNumber ?? 'No container'}</span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Origin & Sender</dt>
              <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                <p className="font-medium">
                  {shipment.origin.name} ({shipment.origin.countryCode})
                </p>
                <p className="text-slate-500">{shipment.senderName}</p>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Destination & Recipient</dt>
              <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                <p className="font-medium">
                  {shipment.destination.name} ({shipment.destination.countryCode})
                </p>
                <p className="text-slate-500">{shipment.recipientName}</p>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Cargo Load</dt>
              <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                {formatWeight(shipment.cargoWeightKg, settings?.unitSystem)} ·{' '}
                {formatVolume(shipment.cargoVolumeCbm, settings?.unitSystem)} · {shipment.packageCount} pkgs
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Estimated Freight Cost</dt>
              <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatMoney(shipment.shippingCostMinor, shipment.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Schedule (UTC / Active TZ)</dt>
              <dd className="mt-0.5 font-mono text-slate-700 dark:text-slate-300">
                ETD: {formatDateTime(shipment.expectedDeparture, settings?.timezone)}
                <br />
                ETA: {formatDateTime(shipment.expectedArrival, settings?.timezone)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Handling & Internal Notes</dt>
              <dd className="mt-0.5 text-slate-700 dark:text-slate-300">
                {shipment.specialInstructions || 'Standard handling'}
                {actor.role !== 'customer' && shipment.internalNotes && (
                  <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Internal: {shipment.internalNotes}
                  </p>
                )}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="border-b border-slate-200 pb-3 text-sm font-semibold dark:border-slate-800">
            Workflow Status Transition
          </h2>
          {!hasPermission(actor.role, 'shipments:edit') ? (
            <p className="mt-4 text-xs text-slate-500">
              Your current role ({actor.role.replace(/_/g, ' ')}) has read-only access to shipment status.
            </p>
          ) : allowedNext.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              This shipment is in a terminal state ({SHIPMENT_STATUS_LABELS[shipment.status]}). No further operational
              transitions are permitted.
            </p>
          ) : (
            <form onSubmit={handleTransition} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Next Valid Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ShipmentStatus)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {allowedNext.map((st) => (
                    <option key={st} value={st}>
                      {SHIPMENT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Location</label>
                  <input
                    type="text"
                    required
                    value={transitionLoc}
                    onChange={(e) => setTransitionLoc(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">ISO Country</label>
                  <input
                    type="text"
                    maxLength={2}
                    required
                    value={transitionCountry}
                    onChange={(e) => setTransitionCountry(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Event Description
                </label>
                <textarea
                  rows={2}
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  placeholder="Checkpoint details recorded in tracking timeline..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                disabled={transitioning}
                className="w-full rounded-md bg-[#0A2540] px-3 py-2 text-xs font-medium text-white hover:bg-[#113457] disabled:opacity-50"
              >
                {transitioning ? 'Updating...' : 'Record Status Transition'}
              </button>
            </form>
          )}
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Route Corridor & Position Map</h2>
            <p className="text-xs text-slate-500">
              {shipment.origin.city} ({shipment.origin.countryCode}) → {shipment.destination.city} (
              {shipment.destination.countryCode}) · Demonstration stored coordinates
            </p>
          </div>
          <Link to="/routes" className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400">
            Open Full Global Map
          </Link>
        </div>
        <ShipmentCorridorMap
          routePoints={routePoints}
          originLabel={`${shipment.origin.name} (${shipment.origin.countryCode})`}
          destinationLabel={`${shipment.destination.name} (${shipment.destination.countryCode})`}
          currentLocationCoords={
            shipment.currentLocation ? [shipment.currentLocation.lng, shipment.currentLocation.lat] : undefined
          }
          currentLocationLabel={shipment.currentLocation?.name}
          transportMode={shipment.transportMode}
          heightClass="h-[240px]"
        />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="border-b border-slate-200 pb-3 text-sm font-semibold dark:border-slate-800">
            Stored Tracking Timeline ({events.length} events)
          </h2>
          {events.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No tracking events logged yet.</p>
          ) : (
            <ol className="mt-4 space-y-4">
              {events.map((ev) => (
                <li key={ev.id} className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <div className="min-w-0 flex-1 border-b border-slate-100 pb-3 last:border-0 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{ev.eventType}</p>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatDateTime(ev.occurredAt, settings?.timezone)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {ev.locationName} ({ev.countryCode}) · Source: {ev.source.replace(/_/g, ' ')}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold">Attached Trade & Customs Documents ({docs.length})</h2>
          </div>

          {hasPermission(actor.role, 'documents:upload') && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                className="rounded border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Document title (optional)"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="min-w-[140px] flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0A2540] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#113457]">
                <Plus className="h-3.5 w-3.5" />
                Attach File
                <input type="file" onChange={handleQuickUpload} className="sr-only" />
              </label>
            </div>
          )}

          {docs.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No documents attached to this shipment yet.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {docs.map((doc) => (
                <li key={doc.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">{doc.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {doc.documentReference} · {DOCUMENT_CATEGORY_LABELS[doc.category]} ·{' '}
                        {formatFileSize(doc.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  {hasPermission(actor.role, 'documents:download') && (
                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ShipmentFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        existing={shipment}
        customers={customers}
        carriers={carriers}
        containers={containers}
      />
    </div>
  );
};
