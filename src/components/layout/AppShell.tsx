import {
  BarChart3,
  Bell,
  Box,
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Container as ContainerIcon,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  Receipt,
  Settings,
  Ship,
  Sun,
  Truck,
  Users,
  Warehouse as WarehouseIcon,
  WifiOff,
  X,
} from 'lucide-react';
import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { getRuntimeConfig } from '../../config/environment';
import { hasPermission, ROLE_DEFINITIONS } from '../../config/permissions';
import { useAppStore } from '../../stores/appStore';
import { Permission } from '../../types/domain';
import { GlobalSearch } from './GlobalSearch';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: Permission;
}

const NAV_GROUPS: Array<{ group: string; items: NavItem[] }> = [
  {
    group: 'Overview',
    items: [{ label: 'Dashboard', to: '/', icon: LayoutDashboard, permission: 'dashboard:view' }],
  },
  {
    group: 'Operations',
    items: [
      { label: 'Shipments', to: '/shipments', icon: Package, permission: 'shipments:view' },
      { label: 'Tracking', to: '/tracking', icon: Compass, permission: 'tracking:view' },
      { label: 'Global Routes', to: '/routes', icon: Globe, permission: 'routes:view' },
      { label: 'Freight', to: '/freight', icon: Ship, permission: 'freight:view' },
      { label: 'Cargo', to: '/cargo', icon: Box, permission: 'cargo:manage' },
      { label: 'Containers', to: '/containers', icon: ContainerIcon, permission: 'containers:manage' },
      { label: 'Deliveries', to: '/deliveries', icon: Truck, permission: 'deliveries:view' },
    ],
  },
  {
    group: 'Resources',
    items: [
      { label: 'Warehouses', to: '/warehouses', icon: WarehouseIcon, permission: 'warehouses:view' },
      { label: 'Fleet', to: '/fleet', icon: Truck, permission: 'fleet:view' },
      { label: 'Carriers', to: '/carriers', icon: Building2, permission: 'carriers:manage' },
      { label: 'Customers', to: '/customers', icon: Users, permission: 'customers:view' },
      { label: 'Documents', to: '/documents', icon: FileText, permission: 'documents:view' },
    ],
  },
  {
    group: 'Finance',
    items: [
      { label: 'Invoices & Payments', to: '/invoices', icon: Receipt, permission: 'invoices:view' },
      { label: 'Reports', to: '/reports', icon: BarChart3, permission: 'reports:view' },
    ],
  },
  {
    group: 'Administration',
    items: [
      { label: 'Notifications', to: '/notifications', icon: Bell, permission: 'notifications:view' },
      { label: 'Users & Roles', to: '/users', icon: Users, permission: 'users:manage' },
      { label: 'Audit Logs', to: '/audit', icon: History, permission: 'audit:view' },
      { label: 'Settings', to: '/settings', icon: Settings, permission: 'settings:manage' },
    ],
  },
];

const MeridianMark: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
    <rect width="32" height="32" rx="6" fill="#0E345A" />
    <circle cx="16" cy="16" r="9.5" stroke="#38BDF8" strokeWidth="1.5" />
    <ellipse cx="16" cy="16" rx="4.5" ry="9.5" stroke="#93C5FD" strokeWidth="1.25" />
    <path d="M7 16H25" stroke="#38BDF8" strokeWidth="1.25" />
    <path d="M9.5 11.5L16 16L22.5 10" stroke="#FFFFFF" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const AppShell: React.FC = () => {
  const {
    actor,
    availableDemoUsers,
    switchDemoUser,
    theme,
    setTheme,
    sidebarCollapsed,
    toggleSidebar,
    mobileNavOpen,
    setMobileNavOpen,
    unreadNotifications,
    isOnline,
    pendingSyncCount,
  } = useAppStore();

  const runtime = getRuntimeConfig();

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[#0A2540] text-slate-200">
      <div className="flex h-[60px] items-center justify-between border-b border-white/10 px-4">
        <Link to="/" className="flex items-center gap-2.5 overflow-hidden" onClick={() => setMobileNavOpen(false)}>
          <MeridianMark />
          {(!sidebarCollapsed || isMobile) && (
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              Meridian
            </span>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded p-1 text-slate-300 hover:bg-white/10 lg:inline-flex"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav aria-label="Primary Logistics Navigation" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((grp) => {
          const visibleItems = grp.items.filter((item) => hasPermission(actor.role, item.permission));
          if (visibleItems.length === 0) return null;
          return (
            <div key={grp.group}>
              {(!sidebarCollapsed || isMobile) && (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400">
                  {grp.group}
                </p>
              )}
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setMobileNavOpen(false)}
                        title={sidebarCollapsed && !isMobile ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-sky-600/25 text-white'
                              : 'text-slate-300 hover:bg-white/8 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {(!sidebarCollapsed || isMobile) && <span className="truncate">{item.label}</span>}
                        {(!sidebarCollapsed || isMobile) && item.to === '/notifications' && unreadNotifications > 0 && (
                          <span className="ml-auto font-mono text-[11px] tabular-nums text-sky-300">
                            {unreadNotifications}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {(!sidebarCollapsed || isMobile) && (
        <div className="border-t border-white/10 p-3 text-xs">
          <Link
            to="/track"
            onClick={() => setMobileNavOpen(false)}
            className="flex items-center justify-between rounded-md border border-white/15 bg-white/5 px-3 py-2 text-slate-200 hover:bg-white/10"
          >
            <span className="font-medium">Public Tracking Portal</span>
            <FileSpreadsheet className="h-3.5 w-3.5 text-sky-300" />
          </Link>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden shrink-0 border-r border-slate-200 transition-all duration-150 lg:block dark:border-slate-800 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw]">{renderNavContent(true)}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-[60px] items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <GlobalSearch />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                <WifiOff className="h-3.5 w-3.5" />
                Offline Local Mode
              </span>
            )}

            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              title="Operating mode & pending local queue"
            >
              <span>{runtime.appMode === 'firebase' ? 'Production Mode' : 'DEMO MODE · Local IndexedDB'}</span>
              {pendingSyncCount > 0 && (
                <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                  · {pendingSyncCount} local
                </span>
              )}
            </span>

            <Link
              to="/notifications"
              aria-label={`Notifications (${unreadNotifications} unread)`}
              className="relative rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded bg-red-600 px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => void setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="demo-role-switcher" className="sr-only">
                Active Demo User Profile
              </label>
              <select
                id="demo-role-switcher"
                value={actor.id}
                onChange={(e) => switchDemoUser(e.target.value)}
                className="max-w-[190px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                {availableDemoUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({ROLE_DEFINITIONS[u.role]?.label ?? u.role})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
