import { ShieldAlert } from 'lucide-react';
import React, { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ToastViewport } from './components/feedback/ToastViewport';
import { AppShell } from './components/layout/AppShell';
import { hasPermission, ROLE_DEFINITIONS } from './config/permissions';
import { AuditLogsPage } from './features/audit/AuditLogsPage';
import { CargoPage } from './features/cargo/CargoPage';
import { CarriersPage } from './features/carriers/CarriersPage';
import { ContainersPage } from './features/containers/ContainersPage';
import { CustomerDetailPage } from './features/customers/CustomerDetailPage';
import { CustomersPage } from './features/customers/CustomersPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { DeliveriesPage } from './features/deliveries/DeliveriesPage';
import { DocumentsPage } from './features/documents/DocumentsPage';
import { InvoiceDetailPage } from './features/finance/InvoiceDetailPage';
import { InvoicesPage } from './features/finance/InvoicesPage';
import { FleetPage } from './features/fleet/FleetPage';
import { FreightPage } from './features/freight/FreightPage';
import { NotificationsPage } from './features/notifications/NotificationsPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { RoutesMapPage } from './features/routes/RoutesMapPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { ShipmentDetailPage } from './features/shipments/ShipmentDetailPage';
import { ShipmentsPage } from './features/shipments/ShipmentsPage';
import { PublicTrackingPage, TrackingPage } from './features/tracking/TrackingPages';
import { UsersPage } from './features/users/UsersPage';
import { WarehousesPage } from './features/warehouses/WarehousesPage';
import { useAppStore } from './stores/appStore';
import { Permission } from './types/domain';

const PermissionGuard: React.FC<{ permission: Permission; children: React.ReactNode }> = ({
  permission,
  children,
}) => {
  const { actor } = useAppStore();
  if (!hasPermission(actor.role, permission)) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-amber-600" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Access Restricted by Role</h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Your active role ({ROLE_DEFINITIONS[actor.role]?.label ?? actor.role}) does not include permission{' '}
          <span className="font-mono">{permission}</span>. Switch roles in the top bar to preview other workspaces.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#113457]"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }
  return <>{children}</>;
};

export default function App() {
  const { initialized, initialize, setOnline } = useAppStore();

  useEffect(() => {
    void initialize();

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [initialize, setOnline]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-[#0A2540]" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Initializing Meridian Local Logistics Workspace...
          </p>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Unauthenticated Public Shipment Tracking Portal */}
        <Route path="/track" element={<PublicTrackingPage />} />
        <Route path="/track/:trackingNumber" element={<PublicTrackingPage />} />

        {/* Authenticated Enterprise Workspace */}
        <Route path="/" element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route
            path="shipments"
            element={
              <PermissionGuard permission="shipments:view">
                <ShipmentsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="shipments/:id"
            element={
              <PermissionGuard permission="shipments:view">
                <ShipmentDetailPage />
              </PermissionGuard>
            }
          />
          <Route
            path="tracking"
            element={
              <PermissionGuard permission="tracking:view">
                <TrackingPage />
              </PermissionGuard>
            }
          />
          <Route
            path="routes"
            element={
              <PermissionGuard permission="routes:view">
                <RoutesMapPage />
              </PermissionGuard>
            }
          />
          <Route
            path="freight"
            element={
              <PermissionGuard permission="freight:view">
                <FreightPage />
              </PermissionGuard>
            }
          />
          <Route
            path="cargo"
            element={
              <PermissionGuard permission="cargo:manage">
                <CargoPage />
              </PermissionGuard>
            }
          />
          <Route
            path="containers"
            element={
              <PermissionGuard permission="containers:manage">
                <ContainersPage />
              </PermissionGuard>
            }
          />
          <Route
            path="deliveries"
            element={
              <PermissionGuard permission="deliveries:view">
                <DeliveriesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="warehouses"
            element={
              <PermissionGuard permission="warehouses:view">
                <WarehousesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="fleet"
            element={
              <PermissionGuard permission="fleet:view">
                <FleetPage />
              </PermissionGuard>
            }
          />
          <Route
            path="carriers"
            element={
              <PermissionGuard permission="carriers:manage">
                <CarriersPage />
              </PermissionGuard>
            }
          />
          <Route
            path="customers"
            element={
              <PermissionGuard permission="customers:view">
                <CustomersPage />
              </PermissionGuard>
            }
          />
          <Route
            path="customers/:id"
            element={
              <PermissionGuard permission="customers:view">
                <CustomerDetailPage />
              </PermissionGuard>
            }
          />
          <Route
            path="documents"
            element={
              <PermissionGuard permission="documents:view">
                <DocumentsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="invoices"
            element={
              <PermissionGuard permission="invoices:view">
                <InvoicesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="invoices/:id"
            element={
              <PermissionGuard permission="invoices:view">
                <InvoiceDetailPage />
              </PermissionGuard>
            }
          />
          <Route
            path="reports"
            element={
              <PermissionGuard permission="reports:view">
                <ReportsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="notifications"
            element={
              <PermissionGuard permission="notifications:view">
                <NotificationsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="users"
            element={
              <PermissionGuard permission="users:manage">
                <UsersPage />
              </PermissionGuard>
            }
          />
          <Route
            path="audit"
            element={
              <PermissionGuard permission="audit:view">
                <AuditLogsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="settings"
            element={
              <PermissionGuard permission="settings:manage">
                <SettingsPage />
              </PermissionGuard>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <ToastViewport />
    </BrowserRouter>
  );
}
