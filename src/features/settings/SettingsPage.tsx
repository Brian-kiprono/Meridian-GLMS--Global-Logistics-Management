import { CheckCircle2, Cloud, Database, Globe, RefreshCw, Save, ServerOff } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { ConfirmDialog } from '../../components/ui/Modal';
import { getRuntimeConfig } from '../../config/environment';
import { CURRENCIES, TIMEZONES } from '../../config/logistics';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { CurrencyCode, MeasurementUnitSystem } from '../../types/domain';

export const SettingsPage: React.FC = () => {
  const { actor, settings, theme, setTheme, initialize, bumpDataVersion, addToast } = useAppStore();
  const runtime = getRuntimeConfig();

  const [companyName, setCompanyName] = useState('');
  const [companyLegalName, setCompanyLegalName] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('USD');
  const [timezone, setTimezone] = useState('UTC');
  const [unitSystem, setUnitSystem] = useState<MeasurementUnitSystem>('metric');
  const [shipmentReferencePrefix, setShipmentReferencePrefix] = useState('MRD');
  const [notifDelayed, setNotifDelayed] = useState(true);
  const [notifOverdue, setNotifOverdue] = useState(true);
  const [notifWarehouse, setNotifWarehouse] = useState(true);
  const [notifDocs, setNotifDocs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setCompanyName(settings.companyName);
    setCompanyLegalName(settings.companyLegalName);
    setCompanyEmail(settings.companyEmail);
    setCompanyAddress(settings.companyAddress);
    setDefaultCurrency(settings.defaultCurrency);
    setTimezone(settings.timezone);
    setUnitSystem(settings.unitSystem);
    setShipmentReferencePrefix(settings.shipmentReferencePrefix);
    setNotifDelayed(settings.notificationsEnabled.delayedShipments);
    setNotifOverdue(settings.notificationsEnabled.overdueInvoices);
    setNotifWarehouse(settings.notificationsEnabled.warehouseCapacityWarning);
    setNotifDocs(settings.notificationsEnabled.missingDocuments);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await services.settings.update(
        {
          companyName: companyName.trim(),
          companyLegalName: companyLegalName.trim(),
          companyEmail: companyEmail.trim(),
          companyAddress: companyAddress.trim(),
          defaultCurrency,
          timezone,
          unitSystem,
          shipmentReferencePrefix: shipmentReferencePrefix.trim().toUpperCase() || 'MRD',
          theme,
          notificationsEnabled: {
            delayedShipments: notifDelayed,
            overdueInvoices: notifOverdue,
            warehouseCapacityWarning: notifWarehouse,
            missingDocuments: notifDocs,
          },
        },
        actor
      );
      bumpDataVersion();
      addToast({ type: 'success', title: 'Platform settings saved' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Save failed',
        detail: err instanceof Error ? err.message : 'Unable to save settings',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    try {
      await services.settings.resetDemoDatabase();
      await initialize();
      bumpDataVersion();
      addToast({
        type: 'success',
        title: 'Demo database restored',
        detail: 'IndexedDB has been reset to the baseline international freight dataset.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Reset failed',
        detail: err instanceof Error ? err.message : 'Unable to reset database',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings & Integrations"
        subtitle="Configure organization defaults, regional units, notification rules, and inspect cloud integration readiness."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Settings' }]}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-6 xl:col-span-2">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">Company & Invoicing Profile</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Workspace Display Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Legal Entity Name
                </label>
                <input
                  type="text"
                  value={companyLegalName}
                  onChange={(e) => setCompanyLegalName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Operations Contact Email
                </label>
                <input
                  type="email"
                  value={companyEmail}
                  onChange={(e) => setCompanyEmail(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Shipment Reference Prefix
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={shipmentReferencePrefix}
                  onChange={(e) => setShipmentReferencePrefix(e.target.value.toUpperCase())}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Headquarters Address
                </label>
                <input
                  type="text"
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Regional Standards & Appearance
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Default Currency
                </label>
                <select
                  value={defaultCurrency}
                  onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name} ({c.symbol.trim()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {TIMEZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Measurement Units
                </label>
                <select
                  value={unitSystem}
                  onChange={(e) => setUnitSystem(e.target.value as MeasurementUnitSystem)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="metric">Metric (kg / m³ / km)</option>
                  <option value="imperial">Imperial (lbs / cu ft / mi)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Theme</label>
                <select
                  value={theme}
                  onChange={(e) => void setTheme(e.target.value as 'light' | 'dark')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="light">Light Workspace (Default)</option>
                  <option value="dark">Dark Workspace</option>
                </select>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">Alert Triggers</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={notifDelayed}
                  onChange={(e) => setNotifDelayed(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Flag delayed or overdue shipments
              </label>
              <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={notifOverdue}
                  onChange={(e) => setNotifOverdue(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Alert on overdue customer invoices
              </label>
              <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={notifWarehouse}
                  onChange={(e) => setNotifWarehouse(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Warn when warehouse exceeds 85% capacity
              </label>
              <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={notifDocs}
                  onChange={(e) => setNotifDocs(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Warn on missing shipping compliance documents
              </label>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#113457] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </section>
        </form>

        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Infrastructure & Adapter Status
            </h2>
            <ul className="space-y-3 text-xs">
              <li className="flex items-start gap-2.5">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">Local IndexedDB Persistence (Dexie)</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Active · Operational records and document blobs persist locally in your browser.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Cloud
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    runtime.firebaseConfigured ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">Firebase Auth / Firestore / Storage</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {runtime.firebaseConfigured
                      ? `Configured (${runtime.firebaseConfig.projectId})`
                      : 'Not configured · Add VITE_FIREBASE_* keys in .env to enable cloud sync.'}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Globe
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    runtime.mapStyleUrl ? 'text-emerald-600' : 'text-sky-600'
                  }`}
                />
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">MapLibre GL Vector Basemap</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {runtime.mapStyleUrl
                      ? 'Custom VITE_MAP_STYLE_URL active'
                      : 'Using built-in offline-safe GeoJSON world canvas & vector routes.'}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <ServerOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">External Telemetry Adapters</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Carrier webhooks, AIS vessel positions, and fleet GPS feeds operate via adapter interfaces (demo
                    events stored locally until external keys are connected).
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">Active Operating Mode</p>
                  <p className="font-mono text-slate-700 dark:text-slate-300">
                    {runtime.appMode === 'firebase' ? 'Production Cloud Mode' : 'DEMO MODE · Local IndexedDB'}
                  </p>
                </div>
              </li>
            </ul>
          </section>

          <section className="rounded-lg border border-red-200 bg-white p-5 dark:border-red-900/60 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">Reset Local Demo Workspace</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Restores all shipments, containers, warehouses, invoices, and uploaded test files in IndexedDB back to the
              original Meridian international freight dataset.
            </p>
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reset Demo Database
            </button>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetDemo}
        title="Reset Local Demo Database?"
        message="All locally created shipments, stock movements, documents, invoices, and edits in IndexedDB will be replaced with the fresh Meridian demo dataset."
        confirmLabel="Reset Demo Data"
        danger
      />
    </div>
  );
};
