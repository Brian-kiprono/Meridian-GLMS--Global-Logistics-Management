import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { COUNTRIES } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { warehouseSchema } from '../../services/validation/schemas';
import { useAppStore } from '../../stores/appStore';
import { CargoItem, StockMovement, Warehouse } from '../../types/domain';
import { formatDateTime, formatVolume } from '../../utils/format';

export const WarehousesPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [cargoList, setCargoList] = useState<CargoItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState<{ warehouse: Warehouse; type: 'receive' | 'dispatch' } | null>(null);

  // Create warehouse
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('NL');
  const [address, setAddress] = useState('');
  const [totalCapacityCbm, setTotalCapacityCbm] = useState('6000');
  const [managerName, setManagerName] = useState('');

  // Stock Movement
  const [selectedCargoId, setSelectedCargoId] = useState('');
  const [moveQty, setMoveQty] = useState('5');
  const [moveVol, setMoveVol] = useState('4.0');
  const [moveWeight, setMoveWeight] = useState('1200');
  const [moveNotes, setMoveNotes] = useState('');

  useEffect(() => {
    (async () => {
      const [wh, mov, crg] = await Promise.all([
        services.warehouses.list(),
        services.warehouses.listMovements(),
        services.cargo.list(),
      ]);
      setWarehouses(wh);
      setMovements(mov);
      setCargoList(crg);
    })();
  }, [dataVersion]);

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = warehouseSchema.safeParse({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      city: city.trim(),
      countryCode,
      address: address.trim(),
      lat: 51.9,
      lng: 4.4,
      totalCapacityCbm: Number(totalCapacityCbm),
      storageZones: ['Zone A - General', 'Zone B - Staging'],
      managerName: managerName.trim(),
    });
    if (!parsed.success) {
      addToast({ type: 'error', title: 'Validation error', detail: parsed.error.issues[0]?.message });
      return;
    }

    try {
      await services.warehouses.create(
        {
          ...parsed.data,
          status: 'active',
        },
        actor
      );
      bumpDataVersion();
      setCreateOpen(false);
      setCode('');
      setName('');
      addToast({ type: 'success', title: `Warehouse ${parsed.data.code} registered` });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget || !selectedCargoId) return;
    try {
      await services.warehouses.recordMovement(
        {
          warehouseId: moveTarget.warehouse.id,
          cargoId: selectedCargoId,
          movementType: moveTarget.type,
          quantity: Number(moveQty),
          volumeCbm: Number(moveVol),
          weightKg: Number(moveWeight),
          notes: moveNotes.trim() || undefined,
        },
        actor
      );
      bumpDataVersion();
      setMoveTarget(null);
      setMoveNotes('');
      addToast({
        type: 'success',
        title: `${moveTarget.type === 'receive' ? 'Received' : 'Dispatched'} cargo at ${moveTarget.warehouse.code}`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Inventory movement blocked',
        detail: err instanceof Error ? err.message : 'Validation failed',
      });
    }
  };

  const eligibleCargoForModal = moveTarget
    ? moveTarget.type === 'dispatch'
      ? cargoList.filter((c) => c.warehouseId === moveTarget.warehouse.id)
      : cargoList.filter((c) => c.warehouseId !== moveTarget.warehouse.id)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse & Inventory Operations"
        subtitle="Monitor hub storage utilization, receive inbound cargo, dispatch outbound freight, and audit stock movements"
        breadcrumbs={[{ label: 'Resources', to: '/' }, { label: 'Warehouses' }]}
        actions={
          hasPermission(actor.role, 'warehouses:manage') && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Register Warehouse
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {warehouses.map((w) => {
          const pct = Math.min(100, Math.round((w.occupiedCapacityCbm / w.totalCapacityCbm) * 100));
          const storedItems = cargoList.filter((c) => c.warehouseId === w.id);

          return (
            <div
              key={w.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">{w.code}</span>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{w.name}</h2>
                    <p className="text-xs text-slate-500">
                      {w.city}, {w.countryCode} · Mgr: {w.managerName}
                    </p>
                  </div>
                  <StatusTag status={pct >= 85 ? 'warning' : w.status} label={pct >= 85 ? `${pct}% Full` : w.status} />
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500">Occupied Storage</span>
                    <span className="font-mono tabular-nums">
                      {formatVolume(w.occupiedCapacityCbm, settings?.unitSystem)} /{' '}
                      {formatVolume(w.totalCapacityCbm, settings?.unitSystem)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full ${pct >= 85 ? 'bg-amber-500' : 'bg-[#0A2540] dark:bg-sky-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">Zones: {w.storageZones.join(' · ')}</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Active inventory lots: {storedItems.length}
                  </p>
                </div>
              </div>

              {hasPermission(actor.role, 'warehouses:manage') && (
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const cand = cargoList.filter((c) => c.warehouseId !== w.id);
                      setSelectedCargoId(cand[0]?.id ?? '');
                      if (cand[0]) {
                        setMoveQty(String(cand[0].quantity));
                        setMoveVol(String(cand[0].volumeCbm));
                        setMoveWeight(String(cand[0].weightKg));
                      }
                      setMoveTarget({ warehouse: w, type: 'receive' });
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                    Receive
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cand = cargoList.filter((c) => c.warehouseId === w.id);
                      setSelectedCargoId(cand[0]?.id ?? '');
                      if (cand[0]) {
                        setMoveQty(String(cand[0].quantity));
                        setMoveVol(String(cand[0].volumeCbm));
                        setMoveWeight(String(cand[0].weightKg));
                      }
                      setMoveTarget({ warehouse: w, type: 'dispatch' });
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5 text-sky-600" />
                    Dispatch
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Stock Movement Ledger */}
      <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Stock Movement History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Cargo Ref</th>
                <th className="px-4 py-2.5 text-right">Qty Delta</th>
                <th className="px-4 py-2.5 text-right">Volume Delta</th>
                <th className="px-4 py-2.5">Performed By</th>
                <th className="px-4 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 font-mono">{formatDateTime(m.occurredAt, settings?.timezone)}</td>
                  <td className="px-4 py-2.5">
                    <StatusTag status={m.movementType === 'receive' ? 'active' : 'info'} label={m.movementType} />
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold">{m.cargoReference}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{m.volumeDeltaCbm > 0 ? `+${m.volumeDeltaCbm}` : m.volumeDeltaCbm} m³</td>
                  <td className="px-4 py-2.5">{m.performedBy}</td>
                  <td className="px-4 py-2.5 text-slate-500">{m.notes ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register Logistics Warehouse">
        <form onSubmit={handleCreateWarehouse} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium">Facility Code *</label>
              <input
                type="text"
                required
                placeholder="e.g., HAM-HUB-04"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Capacity (m³) *</label>
              <input
                type="number"
                min="100"
                required
                value={totalCapacityCbm}
                onChange={(e) => setTotalCapacityCbm(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium">Warehouse Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium">City *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Country *</label>
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium">Street Address *</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium">Facility Manager *</label>
            <input
              type="text"
              required
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Create Warehouse
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        title={`${moveTarget?.type === 'receive' ? 'Receive Cargo into' : 'Dispatch Cargo from'} ${moveTarget?.warehouse.code ?? ''}`}
      >
        {eligibleCargoForModal.length === 0 ? (
          <p className="text-xs text-slate-500">No eligible cargo lots available for this movement.</p>
        ) : (
          <form onSubmit={handleRecordMovement} className="space-y-3">
            <div>
              <label className="block text-xs font-medium">Cargo Lot</label>
              <select
                value={selectedCargoId}
                onChange={(e) => {
                  setSelectedCargoId(e.target.value);
                  const found = cargoList.find((c) => c.id === e.target.value);
                  if (found) {
                    setMoveQty(String(found.quantity));
                    setMoveVol(String(found.volumeCbm));
                    setMoveWeight(String(found.weightKg));
                  }
                }}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {eligibleCargoForModal.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.cargoReference} — {c.description} ({c.quantity} units, {c.volumeCbm} m³)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium">Qty</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={moveQty}
                  onChange={(e) => setMoveQty(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Volume (m³)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={moveVol}
                  onChange={(e) => setMoveVol(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={moveWeight}
                  onChange={(e) => setMoveWeight(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium">Movement Notes</label>
              <input
                type="text"
                value={moveNotes}
                onChange={(e) => setMoveNotes(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMoveTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
                Confirm Movement
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
