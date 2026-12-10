import { Lock, Plus, Radio } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Driver, Vehicle, VehicleType } from '../../types/domain';
import { formatDateOnly, formatWeight } from '../../utils/format';

export const FleetPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [regNumber, setRegNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('semi_truck');
  const [maxWeightKg, setMaxWeightKg] = useState('24000');
  const [maxVolumeCbm, setMaxVolumeCbm] = useState('72');
  const [currentHub, setCurrentHub] = useState('Rotterdam Maasvlakte');

  useEffect(() => {
    (async () => {
      const [veh, drv] = await Promise.all([
        services.fleet.listVehicles(),
        services.fleet.listDrivers(),
      ]);
      setVehicles(veh);
      setDrivers(drv);
    })();
  }, [dataVersion]);

  const canViewDriverPii = hasPermission(actor.role, 'fleet:view_driver_pii');

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const now = new Date();
      const nextYear = new Date(now.getTime() + 365 * 86400000).toISOString();
      const nextMaint = new Date(now.getTime() + 90 * 86400000).toISOString();
      await services.fleet.createVehicle(
        {
          registrationNumber: regNumber.trim().toUpperCase(),
          type: vehicleType,
          maxWeightKg: Number(maxWeightKg),
          maxVolumeCbm: Number(maxVolumeCbm),
          availability: 'available',
          currentHub: currentHub.trim(),
          insuranceExpiresAt: nextYear,
          permitExpiresAt: nextYear,
          lastMaintenanceAt: now.toISOString(),
          nextMaintenanceAt: nextMaint,
        },
        actor
      );
      bumpDataVersion();
      setModalOpen(false);
      setRegNumber('');
      addToast({ type: 'success', title: 'Fleet vehicle registered' });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fleet Vehicles & Drivers"
        subtitle="Manage commercial transport vehicles, permits, maintenance schedules, and access-controlled driver rosters"
        breadcrumbs={[{ label: 'Resources', to: '/' }, { label: 'Fleet' }]}
        actions={
          hasPermission(actor.role, 'fleet:manage') && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Register Vehicle
            </button>
          )
        }
      />

      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Radio className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>
          <strong>Telematics Status:</strong> Live GPS vehicle tracking is not connected in Local Demo Mode. Vehicle
          assignments and hub locations are managed from dispatch records until an external GPS telematics provider is
          configured.
        </p>
      </div>

      {/* Vehicles Table */}
      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Registered Vehicles ({vehicles.length})</h2>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5">Registration</th>
              <th className="px-4 py-2.5">Type & Hub</th>
              <th className="px-4 py-2.5 text-right">Max Payload</th>
              <th className="px-4 py-2.5">Insurance / Permit Expiry</th>
              <th className="px-4 py-2.5">Next Maintenance</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {vehicles.map((v) => (
              <tr key={v.id}>
                <td className="px-4 py-3 font-mono font-semibold">{v.registrationNumber}</td>
                <td className="px-4 py-3">
                  <p className="font-medium capitalize">{v.type.replace(/_/g, ' ')}</p>
                  <p className="text-[11px] text-slate-500">{v.currentHub}</p>
                </td>
                <td className="px-4 py-3 text-right font-mono">
                  {formatWeight(v.maxWeightKg, settings?.unitSystem)} · {v.maxVolumeCbm} m³
                </td>
                <td className="px-4 py-3 font-mono">
                  Ins: {formatDateOnly(v.insuranceExpiresAt, settings?.timezone)}
                  <br />
                  Prm: {formatDateOnly(v.permitExpiresAt, settings?.timezone)}
                </td>
                <td className="px-4 py-3 font-mono">{formatDateOnly(v.nextMaintenanceAt, settings?.timezone)}</td>
                <td className="px-4 py-3">
                  <StatusTag status={v.availability} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Drivers Table (RBAC Protected PII) */}
      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Driver Roster ({drivers.length})</h2>
          {!canViewDriverPii && (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
              <Lock className="h-3.5 w-3.5" />
              Personal contact details masked for role "{actor.role.replace(/_/g, ' ')}"
            </span>
          )}
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5">Code</th>
              <th className="px-4 py-2.5">Driver</th>
              <th className="px-4 py-2.5">License</th>
              <th className="px-4 py-2.5">Home Hub</th>
              <th className="px-4 py-2.5">Private Contact (RBAC)</th>
              <th className="px-4 py-2.5">Availability</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {drivers.map((d) => (
              <tr key={d.id}>
                <td className="px-4 py-3 font-mono font-semibold">{d.employeeCode}</td>
                <td className="px-4 py-3 font-medium">{d.fullName}</td>
                <td className="px-4 py-3">
                  {d.licenseCategory} (exp. {formatDateOnly(d.licenseExpiresAt, settings?.timezone)})
                </td>
                <td className="px-4 py-3">{d.homeHub}</td>
                <td className="px-4 py-3 font-mono text-[11px]">
                  {canViewDriverPii ? `${d.phonePrivate} · Emergency: ${d.emergencyContactPrivate}` : '•••••••• (Restricted)'}
                </td>
                <td className="px-4 py-3">
                  <StatusTag status={d.availability === 'available' ? 'available' : 'in_use'} label={d.availability.replace(/_/g, ' ')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Fleet Vehicle">
        <form onSubmit={handleAddVehicle} className="space-y-3">
          <div>
            <label className="block text-xs font-medium">Registration Plate *</label>
            <input
              type="text"
              required
              placeholder="e.g., DE-HH-4920"
              value={regNumber}
              onChange={(e) => setRegNumber(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium">Vehicle Type</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="semi_truck">Semi Truck</option>
                <option value="box_truck">Box Truck</option>
                <option value="reefer_truck">Reefer Truck</option>
                <option value="van">Cargo Van</option>
                <option value="flatbed">Flatbed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Assigned Hub *</label>
              <input
                type="text"
                required
                value={currentHub}
                onChange={(e) => setCurrentHub(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Max Weight (kg)</label>
              <input
                type="number"
                required
                value={maxWeightKg}
                onChange={(e) => setMaxWeightKg(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Max Volume (m³)</label>
              <input
                type="number"
                required
                value={maxVolumeCbm}
                onChange={(e) => setMaxVolumeCbm(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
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
              Save Vehicle
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
