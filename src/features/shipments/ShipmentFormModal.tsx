import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { CURRENCIES, GLOBAL_HUBS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import { services } from '../../infrastructure/serviceContainer';
import { shipmentFormSchema } from '../../services/validation/schemas';
import { useAppStore } from '../../stores/appStore';
import {
  Carrier,
  Container,
  CurrencyCode,
  Customer,
  PriorityLevel,
  Shipment,
  ShipmentType,
  TransportMode,
} from '../../types/domain';
import { fromMinorUnits, toMinorUnits } from '../../utils/money';

interface ShipmentFormModalProps {
  open: boolean;
  onClose: () => void;
  existing?: Shipment;
  customers: Customer[];
  carriers: Carrier[];
  containers: Container[];
}

export const ShipmentFormModal: React.FC<ShipmentFormModalProps> = ({
  open,
  onClose,
  existing,
  customers,
  carriers,
  containers,
}) => {
  const { actor, settings, addToast, bumpDataVersion } = useAppStore();
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const defaultOrigin = existing?.origin ?? GLOBAL_HUBS[2];
  const defaultDest = existing?.destination ?? GLOBAL_HUBS[0];

  const [title, setTitle] = useState(existing?.title ?? '');
  const [customerId, setCustomerId] = useState(existing?.customerId ?? customers[0]?.id ?? '');
  const [senderName, setSenderName] = useState(existing?.senderName ?? '');
  const [senderAddress, setSenderAddress] = useState(existing?.senderAddress ?? defaultOrigin.name);
  const [recipientName, setRecipientName] = useState(existing?.recipientName ?? '');
  const [recipientAddress, setRecipientAddress] = useState(existing?.recipientAddress ?? defaultDest.name);
  const [originCode, setOriginCode] = useState(existing?.origin.portOrHubCode ?? defaultOrigin.portOrHubCode ?? 'CNSHA');
  const [destCode, setDestCode] = useState(existing?.destination.portOrHubCode ?? defaultDest.portOrHubCode ?? 'NLRTM');
  const [shipmentType, setShipmentType] = useState<ShipmentType>(existing?.shipmentType ?? 'import');
  const [transportMode, setTransportMode] = useState<TransportMode>(existing?.transportMode ?? 'ocean');
  const [cargoDescription, setCargoDescription] = useState(existing?.cargoDescription ?? '');
  const [cargoWeightKg, setCargoWeightKg] = useState(String(existing?.cargoWeightKg ?? 2500));
  const [cargoVolumeCbm, setCargoVolumeCbm] = useState(String(existing?.cargoVolumeCbm ?? 12));
  const [packageCount, setPackageCount] = useState(String(existing?.packageCount ?? 10));
  const [containerId, setContainerId] = useState(existing?.containerId ?? '');
  const [carrierId, setCarrierId] = useState(existing?.carrierId ?? carriers[0]?.id ?? '');
  const [expectedDeparture, setExpectedDeparture] = useState(
    existing?.expectedDeparture ? existing.expectedDeparture.slice(0, 10) : new Date().toISOString().slice(0, 10)
  );
  const [expectedArrival, setExpectedArrival] = useState(
    existing?.expectedArrival
      ? existing.expectedArrival.slice(0, 10)
      : new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [currency, setCurrency] = useState<CurrencyCode>(existing?.currency ?? settings?.defaultCurrency ?? 'USD');
  const [costMajor, setCostMajor] = useState(
    existing ? String(fromMinorUnits(existing.shippingCostMinor, existing.currency)) : '4500'
  );
  const [priority, setPriority] = useState<PriorityLevel>(existing?.priority ?? 'standard');
  const [specialInstructions, setSpecialInstructions] = useState(existing?.specialInstructions ?? '');
  const [internalNotes, setInternalNotes] = useState(existing?.internalNotes ?? '');

  useEffect(() => {
    if (!customerId && (existing?.customerId || customers[0]?.id)) {
      setCustomerId(existing?.customerId ?? customers[0]?.id ?? '');
    }
    if (!carrierId && (existing?.carrierId || carriers[0]?.id)) {
      setCarrierId(existing?.carrierId ?? carriers[0]?.id ?? '');
    }
  }, [customerId, carrierId, existing, customers, carriers]);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (existing) {
      setTitle(existing.title);
      setCustomerId(existing.customerId);
      setSenderName(existing.senderName);
      setSenderAddress(existing.senderAddress);
      setRecipientName(existing.recipientName);
      setRecipientAddress(existing.recipientAddress);
      setOriginCode(existing.origin.portOrHubCode ?? defaultOrigin.portOrHubCode ?? 'CNSHA');
      setDestCode(existing.destination.portOrHubCode ?? defaultDest.portOrHubCode ?? 'NLRTM');
      setShipmentType(existing.shipmentType);
      setTransportMode(existing.transportMode);
      setCargoDescription(existing.cargoDescription);
      setCargoWeightKg(String(existing.cargoWeightKg));
      setCargoVolumeCbm(String(existing.cargoVolumeCbm));
      setPackageCount(String(existing.packageCount));
      setContainerId(existing.containerId ?? '');
      setCarrierId(existing.carrierId ?? '');
      setExpectedDeparture(existing.expectedDeparture.slice(0, 10));
      setExpectedArrival(existing.expectedArrival.slice(0, 10));
      setCurrency(existing.currency);
      setCostMajor(String(fromMinorUnits(existing.shippingCostMinor, existing.currency)));
      setPriority(existing.priority);
      setSpecialInstructions(existing.specialInstructions ?? '');
      setInternalNotes(existing.internalNotes ?? '');
    }
  }, [open, existing, defaultOrigin.portOrHubCode, defaultDest.portOrHubCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const originHub = GLOBAL_HUBS.find((h) => h.portOrHubCode === originCode) ?? defaultOrigin;
    const destHub = GLOBAL_HUBS.find((h) => h.portOrHubCode === destCode) ?? defaultDest;

    const payload = {
      title: title.trim(),
      customerId,
      senderName: senderName.trim(),
      senderAddress: senderAddress.trim(),
      recipientName: recipientName.trim(),
      recipientAddress: recipientAddress.trim(),
      origin: originHub,
      destination: destHub,
      shipmentType,
      transportMode,
      cargoDescription: cargoDescription.trim(),
      cargoWeightKg: Number(cargoWeightKg),
      cargoVolumeCbm: Number(cargoVolumeCbm),
      packageCount: Number(packageCount),
      containerId: containerId || undefined,
      carrierId: carrierId || undefined,
      expectedDeparture: new Date(`${expectedDeparture}T08:00:00Z`).toISOString(),
      expectedArrival: new Date(`${expectedArrival}T16:00:00Z`).toISOString(),
      shippingCostMinor: toMinorUnits(Number(costMajor), currency),
      currency,
      priority,
      specialInstructions: specialInstructions.trim() || undefined,
      internalNotes: internalNotes.trim() || undefined,
    };

    const parsed = shipmentFormSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'form';
        nextErrs[key] = issue.message;
      }
      setErrors(nextErrs);
      return;
    }

    setSubmitting(true);
    try {
      if (existing) {
        await services.shipments.update(existing.id, parsed.data, actor);
        addToast({ type: 'success', title: `Shipment ${existing.reference} updated` });
      } else {
        const created = await services.shipments.create(parsed.data, actor);
        addToast({
          type: 'success',
          title: `Shipment ${created.reference} created`,
          detail: `Tracking number: ${created.trackingNumber}`,
        });
      }
      bumpDataVersion();
      onClose();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Unable to save shipment',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? `Edit Shipment · ${existing.reference}` : 'Create New Shipment'}
      subtitle="Validated operational shipment record with unique reference and tracking number generation"
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {Object.keys(errors).length > 0 && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            Please correct the highlighted fields: {Object.values(errors)[0]}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Shipment Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Industrial Robotics Assembly — Batch 19"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Customer *</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.customerReference})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Type *</label>
              <select
                value={shipmentType}
                onChange={(e) => setShipmentType(e.target.value as ShipmentType)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="import">Import</option>
                <option value="export">Export</option>
                <option value="domestic">Domestic</option>
                <option value="cross_trade">Cross-Trade</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Mode *</label>
              <select
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value as TransportMode)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {Object.entries(TRANSPORT_MODE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Origin Hub *</label>
            <select
              value={originCode}
              onChange={(e) => setOriginCode(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {GLOBAL_HUBS.map((h) => (
                <option key={h.portOrHubCode} value={h.portOrHubCode}>
                  {h.city}, {h.countryCode} ({h.portOrHubCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Destination Hub *</label>
            <select
              value={destCode}
              onChange={(e) => setDestCode(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {GLOBAL_HUBS.map((h) => (
                <option key={h.portOrHubCode} value={h.portOrHubCode}>
                  {h.city}, {h.countryCode} ({h.portOrHubCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Sender Name *</label>
            <input
              type="text"
              required
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Recipient Name *</label>
            <input
              type="text"
              required
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Sender Address *</label>
            <input
              type="text"
              required
              value={senderAddress}
              onChange={(e) => setSenderAddress(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Recipient Address *</label>
            <input
              type="text"
              required
              value={recipientAddress}
              onChange={(e) => setRecipientAddress(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Cargo Description *
            </label>
            <input
              type="text"
              required
              value={cargoDescription}
              onChange={(e) => setCargoDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Weight (kg) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={cargoWeightKg}
                onChange={(e) => setCargoWeightKg(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Volume (m³) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={cargoVolumeCbm}
                onChange={(e) => setCargoVolumeCbm(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Packages *</label>
              <input
                type="number"
                min="1"
                required
                value={packageCount}
                onChange={(e) => setPackageCount(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Carrier</label>
            <select
              value={carrierId}
              onChange={(e) => setCarrierId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Unassigned</option>
              {carriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.carrierCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Container Assignment (Capacity Validated)
            </label>
            <select
              value={containerId}
              onChange={(e) => setContainerId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">No container assigned</option>
              {containers.map((cnt) => (
                <option key={cnt.id} value={cnt.id}>
                  {cnt.containerNumber} ({cnt.availability} · {cnt.maxWeightKg - cnt.currentWeightKg}kg free)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Expected Departure *</label>
            <input
              type="date"
              required
              value={expectedDeparture}
              onChange={(e) => setExpectedDeparture(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Expected Arrival *</label>
            <input
              type="date"
              required
              value={expectedArrival}
              onChange={(e) => setExpectedArrival(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Estimated Shipping Cost
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={costMajor}
                onChange={(e) => setCostMajor(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="standard">Standard</option>
                <option value="express">Express</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Special Handling Instructions (Public-Safe)
            </label>
            <textarea
              rows={2}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Internal Operational Notes (Never Exposed Publicly)
            </label>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#113457] disabled:opacity-50"
          >
            {submitting ? 'Saving...' : existing ? 'Save Changes' : 'Create Shipment'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
