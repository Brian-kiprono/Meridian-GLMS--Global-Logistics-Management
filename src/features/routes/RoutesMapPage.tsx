import { Globe, List, MapPin, Search } from 'lucide-react';
import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { StatusTag } from '../../components/ui/StatusTag';
import { GLOBAL_HUBS, SHIPMENT_STATUS_LABELS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { LogisticsRoute, Shipment, ShipmentStatus, TransportMode, Warehouse } from '../../types/domain';

const LazyMapCanvas = lazy(() => import('./LogisticsMapCanvas'));

export const RoutesMapPage: React.FC = () => {
  const { actor, dataVersion } = useAppStore();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [routes, setRoutes] = useState<LogisticsRoute[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [modeFilter, setModeFilter] = useState<TransportMode | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | 'all'>('all');
  const [locationQuery, setLocationQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [shp, rte, wh] = await Promise.all([
        services.shipments.list(false),
        services.routing.listRoutes(),
        services.warehouses.list(),
      ]);
      const scopedShp =
        actor.role === 'customer' && actor.customerId
          ? shp.filter((s) => s.customerId === actor.customerId)
          : shp;
      setShipments(scopedShp);
      setRoutes(rte);
      setWarehouses(wh);
      if (scopedShp[0]) {
        setSelectedId((prev) => prev ?? scopedShp[0].id);
      }
    })();
  }, [actor.role, actor.customerId, dataVersion]);

  const filteredShipments = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    return shipments.filter((s) => {
      if (modeFilter !== 'all' && s.transportMode !== modeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        const text = `${s.reference} ${s.origin.city} ${s.origin.name} ${s.destination.city} ${s.destination.name} ${s.currentLocation?.city ?? ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [shipments, modeFilter, statusFilter, locationQuery]);

  const selectedShipment =
    filteredShipments.find((s) => s.id === selectedId) ?? filteredShipments[0] ?? null;
  const selectedRoute = selectedShipment
    ? routes.find((r) => r.id === selectedShipment.routeId)
    : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Global Routes & Network Map"
        subtitle="GeoJSON demonstration routing across international maritime ports, airfreight hubs, and intermodal corridors"
        breadcrumbs={[{ label: 'Operations', to: '/' }, { label: 'Global Routes' }]}
        actions={
          <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium ${
                viewMode === 'map'
                  ? 'bg-[#0A2540] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Map View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-[#0A2540] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List View
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={locationQuery}
            onChange={(e) => setLocationQuery(e.target.value)}
            placeholder="Search port, city, hub, or shipment reference..."
            className="w-full rounded-md border border-slate-300 py-1.5 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <select
          aria-label="Filter by mode"
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as TransportMode | 'all')}
          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="all">All Transport Modes</option>
          {Object.entries(TRANSPORT_MODE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ShipmentStatus | 'all')}
          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="all">All Statuses</option>
          {Object.entries(SHIPMENT_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-slate-500">
          Showing {filteredShipments.length} routes · {GLOBAL_HUBS.length} global hubs
        </span>
      </div>

      {viewMode === 'map' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Suspense
              fallback={
                <div className="h-[460px] animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              }
            >
              <LazyMapCanvas
                shipments={filteredShipments}
                routes={routes}
                warehouses={warehouses}
                selectedShipmentId={selectedShipment?.id ?? null}
                onSelectShipment={(s) => setSelectedId(s.id)}
              />
            </Suspense>
          </div>

          {/* Route Inspector & Shipment Selector */}
          <div className="flex flex-col rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold">Route & Waypoint Inspector</h2>
              <p className="text-xs text-slate-500">Select a shipment to focus its GeoJSON corridor</p>
            </div>
            <div className="max-h-56 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
              {filteredShipments.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs ${
                    selectedShipment?.id === s.id
                      ? 'bg-sky-50 dark:bg-sky-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{s.reference}</p>
                    <p className="truncate text-slate-500">
                      {s.origin.city} → {s.destination.city}
                    </p>
                  </div>
                  <StatusTag status={s.status} label={SHIPMENT_STATUS_LABELS[s.status]} />
                </button>
              ))}
            </div>

            {selectedShipment && (
              <div className="border-t border-slate-200 p-4 text-xs dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                    {selectedShipment.reference}
                  </span>
                  <Link to={`/shipments/${selectedShipment.id}`} className="text-sky-700 hover:underline dark:text-sky-400">
                    Open Dossier
                  </Link>
                </div>
                <p className="mt-1 font-medium text-slate-900 dark:text-slate-100">{selectedShipment.title}</p>
                <p className="mt-1 text-slate-500">
                  Mode: {TRANSPORT_MODE_LABELS[selectedShipment.transportMode]} · Current:{' '}
                  {selectedShipment.currentLocation?.name ?? selectedShipment.origin.name}
                </p>

                {selectedRoute && (
                  <div className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800">
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      {selectedRoute.name} (Demo Route)
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px] text-slate-500">
                      {selectedRoute.waypoints.map((w, idx) => (
                        <li key={w.name} className="flex items-center gap-1.5">
                          <MapPin className="h-3 w-3 text-sky-600" />
                          <span>
                            {idx + 1}. {w.name} ({w.countryCode})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Shipment</th>
                <th className="px-4 py-2.5">Origin</th>
                <th className="px-4 py-2.5">Destination</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Current Location</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredShipments.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3 font-mono font-semibold">
                    <Link to={`/shipments/${s.id}`} className="text-sky-700 hover:underline dark:text-sky-400">
                      {s.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {s.origin.name} ({s.origin.countryCode})
                  </td>
                  <td className="px-4 py-3">
                    {s.destination.name} ({s.destination.countryCode})
                  </td>
                  <td className="px-4 py-3">{TRANSPORT_MODE_LABELS[s.transportMode]}</td>
                  <td className="px-4 py-3">{s.currentLocation?.name ?? s.origin.name}</td>
                  <td className="px-4 py-3">
                    <StatusTag status={s.status} label={SHIPMENT_STATUS_LABELS[s.status]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
