import { Plus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { CargoClassification, CargoItem, HazardClass } from '../../types/domain';
import { formatVolume, formatWeight } from '../../utils/format';

export const CargoPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [cargo, setCargo] = useState<CargoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [description, setDescription] = useState('');
  const [classification, setClassification] = useState<CargoClassification>('general');
  const [weightKg, setWeightKg] = useState('1200');
  const [volumeCbm, setVolumeCbm] = useState('6.5');
  const [quantity, setQuantity] = useState('10');
  const [packagingType, setPackagingType] = useState<CargoItem['packagingType']>('pallet');
  const [hazardClass, setHazardClass] = useState<HazardClass>('none');
  const [handlingRequirements, setHandlingRequirements] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      const list = await services.cargo.list();
      setCargo(list);
      setLoading(false);
    })();
  }, [dataVersion]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const item = await services.cargo.create(
        {
          classification,
          description: description.trim(),
          weightKg: Number(weightKg),
          volumeCbm: Number(volumeCbm),
          quantity: Number(quantity),
          packagingType,
          hazardClass,
          handlingRequirements: handlingRequirements.trim() || undefined,
          status: 'registered',
        },
        actor
      );
      bumpDataVersion();
      setModalOpen(false);
      setDescription('');
      addToast({ type: 'success', title: `Cargo ${item.cargoReference} registered` });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const columns: ColumnDef<CargoItem>[] = [
    {
      key: 'ref',
      header: 'Cargo Ref',
      sortValue: (r) => r.cargoReference,
      render: (r) => <span className="font-mono text-xs font-semibold">{r.cargoReference}</span>,
    },
    {
      key: 'desc',
      header: 'Description & Packaging',
      render: (r) => (
        <div>
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{r.description}</p>
          <p className="text-[11px] text-slate-500">
            {r.classification} · {r.quantity} × {r.packagingType}
          </p>
        </div>
      ),
    },
    {
      key: 'hazard',
      header: 'Hazard Class',
      hideOnMobile: true,
      render: (r) =>
        r.hazardClass === 'none' ? (
          <span className="text-xs text-slate-500">Non-hazardous</span>
        ) : (
          <StatusTag status="warning" label={r.hazardClass.replace(/_/g, ' ')} />
        ),
    },
    {
      key: 'weight',
      header: 'Weight',
      align: 'right',
      sortValue: (r) => r.weightKg,
      render: (r) => (
        <span className="font-mono text-xs">{formatWeight(r.weightKg, settings?.unitSystem)}</span>
      ),
    },
    {
      key: 'volume',
      header: 'Volume',
      align: 'right',
      hideOnMobile: true,
      sortValue: (r) => r.volumeCbm,
      render: (r) => (
        <span className="font-mono text-xs">{formatVolume(r.volumeCbm, settings?.unitSystem)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusTag status={r.status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cargo Inventory & Classification"
        subtitle="Track cargo manifests, hazard classifications, weights, cubic volumes, and container or warehouse allocations"
        breadcrumbs={[{ label: 'Operations', to: '/' }, { label: 'Cargo' }]}
        actions={
          hasPermission(actor.role, 'cargo:manage') && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Register Cargo
            </button>
          )
        }
      />

      <DataTable
        rows={cargo}
        columns={columns}
        getRowKey={(r) => r.id}
        loading={loading}
        searchPlaceholder="Search cargo reference or description..."
        searchFilter={(r, q) =>
          r.cargoReference.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.classification.toLowerCase().includes(q)
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Cargo Lot">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium">Description *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium">Classification</label>
              <select
                value={classification}
                onChange={(e) => setClassification(e.target.value as CargoClassification)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {['general', 'electronics', 'perishable', 'machinery', 'pharmaceutical', 'textiles', 'automotive', 'chemical'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Hazard Class</label>
              <select
                value={hazardClass}
                onChange={(e) => setHazardClass(e.target.value as HazardClass)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="none">None</option>
                <option value="lithium_battery">Lithium Battery</option>
                <option value="flammable">Flammable</option>
                <option value="corrosive">Corrosive</option>
                <option value="oxidizer">Oxidizer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Weight (kg) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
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
              <label className="block text-xs font-medium">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Packaging</label>
              <select
                value={packagingType}
                onChange={(e) => setPackagingType(e.target.value as CargoItem['packagingType'])}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {['pallet', 'crate', 'carton', 'drum', 'bulk'].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium">Handling Requirements</label>
            <input
              type="text"
              value={handlingRequirements}
              onChange={(e) => setHandlingRequirements(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Register Cargo
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
