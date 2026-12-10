import { CheckCircle2, Plus } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Delivery, DeliveryStatus, Driver, Shipment, Vehicle } from '../../types/domain';
import { formatDateTime } from '../../utils/format';

export const DeliveriesPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<Delivery | null>(null);

  // Form
  const [shipmentId, setShipmentId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [recipientName, setRecipientName] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [instructions, setInstructions] = useState('');

  // POD Confirmation
  const [ackText, setAckText] = useState('Received in good order and condition');
  const [nextDelStatus, setNextDelStatus] = useState<DeliveryStatus>('completed');
  const [failureReason, setFailureReason] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [del, shp, drv, veh] = await Promise.all([
        services.deliveries.list(),
        services.shipments.list(false),
        services.fleet.listDrivers(),
        services.fleet.listVehicles(),
      ]);
      const scopedShp =
        actor.role === 'customer' && actor.customerId
          ? shp.filter((s) => s.customerId === actor.customerId)
          : shp;
      const allowedIds = new Set(scopedShp.map((s) => s.id));
      const scopedDel = actor.role === 'customer' ? del.filter((d) => allowedIds.has(d.shipmentId)) : del;

      setDeliveries(scopedDel);
      setShipments(scopedShp);
      setDrivers(drv);
      setVehicles(veh);
      if (scopedShp[0]) {
        setShipmentId((prev) => {
          if (prev) return prev;
          setRecipientName(scopedShp[0].recipientName);
          setDestinationAddress(scopedShp[0].recipientAddress);
          return scopedShp[0].id;
        });
      }
      setLoading(false);
    })();
  }, [actor.role, actor.customerId, dataVersion]);

  const shipmentMap = useMemo(() => new Map(shipments.map((s) => [s.id, s])), [shipments]);
  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d.fullName])), [drivers]);
  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v.registrationNumber])), [vehicles]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const del = await services.deliveries.create(
        {
          shipmentId,
          driverId: driverId || undefined,
          vehicleId: vehicleId || undefined,
          scheduledAt: new Date(`${scheduledDate}T10:00:00Z`).toISOString(),
          status: driverId && vehicleId ? 'assigned' : 'pending',
          destinationAddress: destinationAddress.trim(),
          recipientName: recipientName.trim(),
          instructions: instructions.trim() || undefined,
        },
        actor
      );
      bumpDataVersion();
      setCreateOpen(false);
      addToast({ type: 'success', title: `Delivery ${del.deliveryReference} scheduled` });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const handleUpdateDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    try {
      await services.deliveries.updateStatus(
        confirmTarget.id,
        nextDelStatus,
        {
          recipientAcknowledgment: nextDelStatus === 'completed' ? ackText.trim() : undefined,
          failureReason: nextDelStatus === 'failed' ? failureReason.trim() : undefined,
        },
        actor
      );
      bumpDataVersion();
      setConfirmTarget(null);
      addToast({ type: 'success', title: `Delivery ${confirmTarget.deliveryReference} updated to ${nextDelStatus}` });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const columns: ColumnDef<Delivery>[] = [
    {
      key: 'ref',
      header: 'Delivery Ref',
      sortValue: (r) => r.deliveryReference,
      render: (r) => {
        const shp = shipmentMap.get(r.shipmentId);
        return (
          <div>
            <p className="font-mono text-xs font-semibold">{r.deliveryReference}</p>
            {shp && (
              <Link to={`/shipments/${shp.id}`} className="font-mono text-[11px] text-sky-700 hover:underline dark:text-sky-400">
                {shp.reference}
              </Link>
            )}
          </div>
        );
      },
    },
    {
      key: 'recipient',
      header: 'Recipient & Destination',
      render: (r) => (
        <div>
          <p className="text-xs font-medium">{r.recipientName}</p>
          <p className="max-w-[240px] truncate text-[11px] text-slate-500">{r.destinationAddress}</p>
        </div>
      ),
    },
    {
      key: 'assignment',
      header: 'Driver & Vehicle',
      hideOnMobile: true,
      render: (r) => (
        <div className="text-xs">
          <p>{r.driverId ? driverMap.get(r.driverId) ?? 'Driver' : 'Unassigned Driver'}</p>
          <p className="font-mono text-[11px] text-slate-500">
            {r.vehicleId ? vehicleMap.get(r.vehicleId) ?? 'Vehicle' : 'No vehicle'}
          </p>
        </div>
      ),
    },
    {
      key: 'scheduled',
      header: 'Scheduled',
      hideOnMobile: true,
      render: (r) => (
        <span className="font-mono text-xs">{formatDateTime(r.scheduledAt, settings?.timezone)}</span>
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
      render: (r) =>
        hasPermission(actor.role, 'deliveries:manage') &&
        r.status !== 'completed' &&
        r.status !== 'cancelled' ? (
          <button
            type="button"
            onClick={() => {
              setConfirmTarget(r);
              setNextDelStatus('completed');
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Update / POD
          </button>
        ) : (
          <span className="text-[11px] text-slate-500">{r.recipientAcknowledgment ? 'POD Recorded' : ''}</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Final-Mile Delivery Dispatch"
        subtitle="Coordinate driver and vehicle assignments, scheduled delivery windows, and proof-of-delivery confirmations"
        breadcrumbs={[{ label: 'Operations', to: '/' }, { label: 'Deliveries' }]}
        actions={
          hasPermission(actor.role, 'deliveries:manage') && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Schedule Delivery
            </button>
          )
        }
      />

      <DataTable
        rows={deliveries}
        columns={columns}
        getRowKey={(r) => r.id}
        loading={loading}
        searchPlaceholder="Search delivery ref, recipient, or address..."
        searchFilter={(r, q) =>
          r.deliveryReference.toLowerCase().includes(q) ||
          r.recipientName.toLowerCase().includes(q) ||
          r.destinationAddress.toLowerCase().includes(q)
        }
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Delivery Dispatch">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium">Associated Shipment *</label>
            <select
              value={shipmentId}
              onChange={(e) => {
                setShipmentId(e.target.value);
                const found = shipments.find((s) => s.id === e.target.value);
                if (found) {
                  setRecipientName(found.recipientName);
                  setDestinationAddress(found.recipientAddress);
                }
              }}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {shipments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.reference} — {s.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium">Assign Driver</label>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Leave Unassigned (Pending)</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} ({d.availability})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Assign Vehicle</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Leave Unassigned</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} ({v.type.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium">Scheduled Date *</label>
            <input
              type="date"
              required
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium">Recipient Name *</label>
            <input
              type="text"
              required
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium">Delivery Address *</label>
            <input
              type="text"
              required
              value={destinationAddress}
              onChange={(e) => setDestinationAddress(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium">Delivery Instructions</label>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Schedule Delivery
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title={`Update Delivery · ${confirmTarget?.deliveryReference ?? ''}`}
      >
        <form onSubmit={handleUpdateDelivery} className="space-y-3">
          <div>
            <label className="block text-xs font-medium">Delivery Outcome</label>
            <select
              value={nextDelStatus}
              onChange={(e) => setNextDelStatus(e.target.value as DeliveryStatus)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed (Record POD & Mark Shipment Delivered)</option>
              <option value="rescheduled">Rescheduled</option>
              <option value="failed">Failed Attempt</option>
            </select>
          </div>
          {nextDelStatus === 'completed' && (
            <div>
              <label className="block text-xs font-medium">Recipient Acknowledgment *</label>
              <input
                type="text"
                required
                value={ackText}
                onChange={(e) => setAckText(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          )}
          {nextDelStatus === 'failed' && (
            <div>
              <label className="block text-xs font-medium">Failure Reason *</label>
              <input
                type="text"
                required
                value={failureReason}
                onChange={(e) => setFailureReason(e.target.value)}
                placeholder="e.g., Consignee dock closed; re-attempt scheduled"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmTarget(null)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Save Delivery Update
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
