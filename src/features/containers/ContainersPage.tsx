import { PackagePlus, Plus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { CONTAINER_SPECS } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { containerSchema } from '../../services/validation/schemas';
import { useAppStore } from '../../stores/appStore';
import { CargoItem, Container, ContainerType } from '../../types/domain';
import { formatVolume, formatWeight } from '../../utils/format';

export const ContainersPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [containers, setContainers] = useState<Container[]>([]);
  const [cargoList, setCargoList] = useState<CargoItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [loadTarget, setLoadTarget] = useState<Container | null>(null);
  const [selectedCargoId, setSelectedCargoId] = useState('');

  // Create container state
  const [containerNumber, setContainerNumber] = useState('');
  const [type, setType] = useState<ContainerType>('40ft_high_cube');
  const [currentLocation, setCurrentLocation] = useState('Rotterdam Maasvlakte Depot');

  useEffect(() => {
    (async () => {
      const [cnt, crg] = await Promise.all([services.containers.list(), services.cargo.list()]);
      setContainers(cnt);
      setCargoList(crg);
    })();
  }, [dataVersion]);

  const unassignedCargo = cargoList.filter((c) => !c.containerId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const spec = CONTAINER_SPECS[type];
    const parsed = containerSchema.safeParse({
      containerNumber: containerNumber.trim().toUpperCase(),
      type,
      currentLocation: currentLocation.trim(),
      availability: 'available',
      inspectionStatus: 'passed',
    });
    if (!parsed.success) {
      addToast({ type: 'error', title: 'Invalid container number', detail: parsed.error.issues[0]?.message });
      return;
    }

    try {
      await services.containers.create(
        {
          ...parsed.data,
          maxWeightKg: spec.maxWeightKg,
          maxVolumeCbm: spec.maxVolumeCbm,
        },
        actor
      );
      bumpDataVersion();
      setCreateOpen(false);
      setContainerNumber('');
      addToast({ type: 'success', title: `Container ${parsed.data.containerNumber} registered` });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const handleLoadCargo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loadTarget || !selectedCargoId) return;
    try {
      await services.containers.assignCargo(loadTarget.id, selectedCargoId, actor);
      bumpDataVersion();
      setLoadTarget(null);
      setSelectedCargoId('');
      addToast({ type: 'success', title: `Cargo loaded into ${loadTarget.containerNumber}` });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Capacity Validation Blocked Assignment',
        detail: err instanceof Error ? err.message : 'Capacity exceeded',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Container Fleet & Capacity Utilization"
        subtitle="ISO 6346 container registry with strict payload weight and cubic volume enforcement"
        breadcrumbs={[{ label: 'Operations', to: '/' }, { label: 'Containers' }]}
        actions={
          hasPermission(actor.role, 'containers:manage') && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Register Container
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {containers.map((c) => {
          const weightPct = Math.min(100, Math.round((c.currentWeightKg / c.maxWeightKg) * 100));
          const volPct = Math.min(100, Math.round((c.currentVolumeCbm / c.maxVolumeCbm) * 100));
          const loadedCargo = cargoList.filter((crg) => crg.containerId === c.id);

          return (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {c.containerNumber}
                    </p>
                    <p className="text-xs text-slate-500">{CONTAINER_SPECS[c.type].label}</p>
                  </div>
                  <StatusTag status={c.availability} />
                </div>

                <div className="mt-3 space-y-2.5 text-xs">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-500">Payload Weight</span>
                      <span className="font-mono tabular-nums">
                        {formatWeight(c.currentWeightKg, settings?.unitSystem)} /{' '}
                        {formatWeight(c.maxWeightKg, settings?.unitSystem)} ({weightPct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full ${weightPct >= 85 ? 'bg-amber-500' : 'bg-sky-600'}`}
                        style={{ width: `${weightPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-500">Cubic Volume</span>
                      <span className="font-mono tabular-nums">
                        {formatVolume(c.currentVolumeCbm, settings?.unitSystem)} /{' '}
                        {formatVolume(c.maxVolumeCbm, settings?.unitSystem)} ({volPct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full ${volPct >= 85 ? 'bg-amber-500' : 'bg-[#0A2540] dark:bg-sky-400'}`}
                        style={{ width: `${volPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                    <span>Location: {c.currentLocation}</span>
                    <StatusTag status={c.inspectionStatus} label={`Inspection: ${c.inspectionStatus}`} />
                  </div>

                  {loadedCargo.length > 0 && (
                    <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Loaded Cargo ({loadedCargo.length})
                      </p>
                      <ul className="mt-1 space-y-1">
                        {loadedCargo.map((item) => (
                          <li key={item.id} className="flex items-center justify-between text-[11px]">
                            <span className="truncate">
                              <span className="font-mono">{item.cargoReference}</span> · {item.description}
                            </span>
                            {hasPermission(actor.role, 'containers:manage') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await services.containers.unassignCargo(item.id, actor);
                                  bumpDataVersion();
                                  addToast({ type: 'info', title: `Unloaded ${item.cargoReference}` });
                                }}
                                className="ml-2 text-red-600 hover:underline shrink-0"
                              >
                                Unload
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {hasPermission(actor.role, 'containers:manage') && (
                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={c.availability === 'maintenance' || c.inspectionStatus === 'flagged'}
                    onClick={() => {
                      setLoadTarget(c);
                      setSelectedCargoId(unassignedCargo[0]?.id ?? '');
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Load Unassigned Cargo
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Register Container Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register ISO Container">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium">ISO 6346 Container Number *</label>
            <input
              type="text"
              required
              placeholder="e.g., MRDU4102883"
              value={containerNumber}
              onChange={(e) => setContainerNumber(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium">Container Specification *</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ContainerType)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {Object.entries(CONTAINER_SPECS).map(([k, spec]) => (
                <option key={k} value={k}>
                  {spec.label} (Max {spec.maxWeightKg.toLocaleString()} kg / {spec.maxVolumeCbm} m³)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium">Current Depot / Location *</label>
            <input
              type="text"
              required
              value={currentLocation}
              onChange={(e) => setCurrentLocation(e.target.value)}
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
              Register Container
            </button>
          </div>
        </form>
      </Modal>

      {/* Load Cargo Modal */}
      <Modal
        open={Boolean(loadTarget)}
        onClose={() => setLoadTarget(null)}
        title={`Load Cargo into ${loadTarget?.containerNumber ?? ''}`}
        subtitle={
          loadTarget
            ? `Remaining Capacity: ${(loadTarget.maxWeightKg - loadTarget.currentWeightKg).toLocaleString()} kg · ${(loadTarget.maxVolumeCbm - loadTarget.currentVolumeCbm).toFixed(2)} m³`
            : undefined
        }
      >
        {unassignedCargo.length === 0 ? (
          <p className="text-xs text-slate-500">
            All registered cargo items are already loaded into containers. Register new cargo in the Cargo module first.
          </p>
        ) : (
          <form onSubmit={handleLoadCargo} className="space-y-3">
            <div>
              <label className="block text-xs font-medium">Select Unassigned Cargo Lot</label>
              <select
                value={selectedCargoId}
                onChange={(e) => setSelectedCargoId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {unassignedCargo.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.cargoReference} — {item.description} ({item.weightKg} kg, {item.volumeCbm} m³)
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLoadTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
                Validate & Load Cargo
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
