import { Plus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Carrier, Shipment, TransportMode } from '../../types/domain';
import { formatDateOnly } from '../../utils/format';

export const CarriersPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [carrierCode, setCarrierCode] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [mode, setMode] = useState<TransportMode>('ocean');
  const [regions, setRegions] = useState('Europe, Asia Pacific');

  useEffect(() => {
    (async () => {
      const [car, shp] = await Promise.all([
        services.fleet.listCarriers(),
        services.shipments.list(false),
      ]);
      setCarriers(car);
      setShipments(shp);
    })();
  }, [dataVersion]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await services.fleet.createCarrier(
        {
          carrierCode: carrierCode.trim().toUpperCase(),
          name: name.trim(),
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          supportedModes: [mode],
          serviceRegions: regions.split(',').map((r) => r.trim()).filter(Boolean),
          operationalStatus: 'active',
          contractValidUntil: new Date(Date.now() + 365 * 86400000).toISOString(),
        },
        actor
      );
      bumpDataVersion();
      setModalOpen(false);
      setName('');
      setCarrierCode('');
      addToast({ type: 'success', title: 'Carrier partner onboarded' });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Carriers & Transport Partners"
        subtitle="Manage contracted ocean lines, airfreight carriers, rail operators, and regional drayage partners"
        breadcrumbs={[{ label: 'Resources', to: '/' }, { label: 'Carriers' }]}
        actions={
          hasPermission(actor.role, 'carriers:manage') && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Onboard Carrier
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {carriers.map((c) => {
          const assigned = shipments.filter((s) => s.carrierId === c.id);
          const delayedCount = assigned.filter((s) => s.status === 'delayed').length;
          const onTimePct =
            assigned.length > 0 ? Math.round(((assigned.length - delayedCount) / assigned.length) * 100) : 100;

          return (
            <div
              key={c.id}
              className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <span className="font-mono text-xs text-slate-500">{c.carrierCode}</span>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{c.name}</h2>
                </div>
                <StatusTag status={c.operationalStatus} />
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Supported Modes</dt>
                  <dd className="mt-0.5 font-medium capitalize">{c.supportedModes.join(' · ')}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Service Regions</dt>
                  <dd className="mt-0.5 font-medium">{c.serviceRegions.join(' · ')}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Assigned Shipments</dt>
                  <dd className="mt-0.5 font-mono font-semibold">
                    {assigned.length} ({onTimePct}% non-delayed)
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Contract Valid Until</dt>
                  <dd className="mt-0.5 font-mono">{formatDateOnly(c.contractValidUntil, settings?.timezone)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">Operations Desk</dt>
                  <dd className="mt-0.5 font-mono text-[11px]">
                    {c.contactEmail} · {c.contactPhone}
                  </dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Onboard Freight Carrier">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium">Carrier Code *</label>
              <input
                type="text"
                required
                placeholder="CRR-OCN-05"
                value={carrierCode}
                onChange={(e) => setCarrierCode(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Primary Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as TransportMode)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="ocean">Ocean</option>
                <option value="air">Air</option>
                <option value="road">Road</option>
                <option value="rail">Rail</option>
                <option value="multimodal">Multimodal</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium">Carrier Legal Name *</label>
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
              <label className="block text-xs font-medium">Contact Email *</label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Contact Phone *</label>
              <input
                type="text"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium">Service Regions (comma separated)</label>
            <input
              type="text"
              value={regions}
              onChange={(e) => setRegions(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Onboard Carrier
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
