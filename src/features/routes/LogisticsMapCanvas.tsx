import { Layers, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  Map as MapLibreMap,
  Popup,
  setWorkerUrl,
  type MapLayerMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getRuntimeConfig } from '../../config/environment';
import { GLOBAL_HUBS, SHIPMENT_STATUS_LABELS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import {
  buildGraticuleGeoJson,
  type GeoFeature,
  type GeoFeatureCollection,
  type GeoLineString,
  type GeoMultiLineString,
  type GeoPoint,
  splitAntimeridianPath,
  WORLD_LAND_GEOJSON,
} from '../../data/geo/worldLandGeoJson';
import { useAppStore } from '../../stores/appStore';
import { LogisticsRoute, Shipment, Warehouse } from '../../types/domain';

// Point MapLibre GL v6 explicitly to Vite-served/bundled worker asset instead of relative import.meta.url guessing
setWorkerUrl(maplibreWorkerUrl);

interface GeoJSONSourceLike {
  setData(data: GeoFeatureCollection<GeoMultiLineString | GeoLineString | GeoPoint>): void;
}

interface LogisticsMapCanvasProps {
  shipments: Shipment[];
  routes: LogisticsRoute[];
  warehouses: Warehouse[];
  selectedShipmentId: string | null;
  onSelectShipment: (shipment: Shipment) => void;
}

const MODE_COLORS: Record<string, string> = {
  ocean: '#0284C7',
  air: '#4F46E5',
  road: '#16A34A',
  rail: '#D97706',
  multimodal: '#0E345A',
};

function hasWebGlSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl')
    );
  } catch {
    return false;
  }
}

function createLocalWorldStyle(theme: 'light' | 'dark'): StyleSpecification {
  const isDark = theme === 'dark';
  return {
    version: 8,
    name: 'Meridian GeoJSON World Basemap',
    sources: {
      'meridian-world-graticule': {
        type: 'geojson',
        data: buildGraticuleGeoJson() as never,
      },
      'meridian-world-land': {
        type: 'geojson',
        data: WORLD_LAND_GEOJSON as never,
      },
    },
    layers: [
      {
        id: 'ocean-bg',
        type: 'background',
        paint: {
          'background-color': isDark ? '#0B192C' : '#DCE9F6',
        },
      },
      {
        id: 'world-graticule-lines',
        type: 'line',
        source: 'meridian-world-graticule',
        paint: {
          'line-color': isDark ? '#1E3A5F' : '#C4D7EC',
          'line-width': 0.8,
          'line-dasharray': [3, 3],
        },
      },
      {
        id: 'world-land-fill',
        type: 'fill',
        source: 'meridian-world-land',
        paint: {
          'fill-color': isDark ? '#1B2D42' : '#F4F7FA',
        },
      },
      {
        id: 'world-land-outline',
        type: 'line',
        source: 'meridian-world-land',
        paint: {
          'line-color': isDark ? '#334E68' : '#94A3B8',
          'line-width': 1,
        },
      },
    ],
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const LogisticsMapCanvas: React.FC<LogisticsMapCanvasProps> = ({
  shipments,
  routes,
  warehouses,
  selectedShipmentId,
  onSelectShipment,
}) => {
  const { theme } = useAppStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const shipmentsRef = useRef<Shipment[]>(shipments);
  const onSelectRef = useRef(onSelectShipment);

  shipmentsRef.current = shipments;
  onSelectRef.current = onSelectShipment;

  const [styleVersion, setStyleVersion] = useState(0);
  const [mapFailed, setMapFailed] = useState(() => !hasWebGlSupport());
  const [basemapMode, setBasemapMode] = useState<'geojson' | 'vector'>('geojson');
  const [activeBasemapLabel, setActiveBasemapLabel] = useState<'Vector Tiles' | 'Embedded GeoJSON World'>(
    'Embedded GeoJSON World'
  );
  const [svgZoom, setSvgZoom] = useState(1);

  const selectedShipment = useMemo(
    () => shipments.find((s) => s.id === selectedShipmentId) ?? null,
    [shipments, selectedShipmentId]
  );

  // Initialize MapLibre immediately with embedded Natural Earth GeoJSON style; optionally upgrade to remote tiles
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapFailed) return;

    let disposed = false;
    let map: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let workerWatchdogId: number | null = null;
    const runtime = getRuntimeConfig();

    const mountMap = async () => {
      let chosenStyle: StyleSpecification = createLocalWorldStyle(theme);
      let label: 'Vector Tiles' | 'Embedded GeoJSON World' = 'Embedded GeoJSON World';

      if (basemapMode === 'vector') {
        const remoteStyleUrl =
          runtime.mapStyleUrl ||
          (theme === 'dark'
            ? 'https://tiles.openfreemap.org/styles/dark'
            : 'https://tiles.openfreemap.org/styles/positron');

        try {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 2500);
          const res = await fetch(remoteStyleUrl, { signal: controller.signal });
          window.clearTimeout(timeoutId);

          if (res.ok) {
            const styleJson = (await res.json()) as StyleSpecification;
            if (styleJson && typeof styleJson === 'object' && Array.isArray(styleJson.layers)) {
              chosenStyle = styleJson;
              label = 'Vector Tiles';
            }
          }
        } catch {
          // Offline or blocked external tiles -> stay on deterministic local Natural Earth GeoJSON style
        }
      }

      if (disposed || !containerRef.current) return;

      try {
        map = new MapLibreMap({
          container: containerRef.current,
          style: chosenStyle,
          bounds: [
            [-158, -50],
            [172, 68],
          ],
          fitBoundsOptions: { padding: 14 },
          minZoom: 0.4,
          maxZoom: 12,
          attributionControl: false,
          renderWorldCopies: false,
        });
      } catch {
        setMapFailed(true);
        return;
      }

      mapRef.current = map;
      setActiveBasemapLabel(label);
      popupRef.current = new Popup({ closeButton: false, closeOnClick: false, offset: 10 });

      let fellBackToLocal = label === 'Embedded GeoJSON World';
      let renderedAnySourceData = false;

      const triggerStyleReady = () => {
        if (!disposed) {
          map?.resize();
          setStyleVersion((v) => v + 1);
        }
      };

      const showHoverPopup = (e: MapLayerMouseEvent, buildHtml: (props: Record<string, unknown>) => string) => {
        if (!map) return;
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== 'Point') return;
        map.getCanvas().style.cursor = 'pointer';
        const coords = feat.geometry.coordinates.slice() as [number, number];
        popupRef.current
          ?.setLngLat(coords)
          .setHTML(buildHtml((feat.properties ?? {}) as Record<string, unknown>))
          .addTo(map);
      };

      const hideHoverPopup = () => {
        if (!map) return;
        map.getCanvas().style.cursor = '';
        popupRef.current?.remove();
      };

      map.on('click', 'meridian-positions-circle', (e: MapLayerMouseEvent) => {
        const sid = e.features?.[0]?.properties?.shipmentId as string | undefined;
        const found = shipmentsRef.current.find((s) => s.id === sid);
        if (found) onSelectRef.current(found);
      });

      map.on('click', 'meridian-routes-line', (e: MapLayerMouseEvent) => {
        const sid = e.features?.[0]?.properties?.shipmentId as string | undefined;
        const found = shipmentsRef.current.find((s) => s.id === sid);
        if (found) onSelectRef.current(found);
      });

      map.on('mouseenter', 'meridian-positions-circle', (e) =>
        showHoverPopup(e, (p) =>
          `<div style="font-family:sans-serif;font-size:11px;line-height:1.4;color:#0f172a;">
            <strong>${escapeHtml(String(p.reference ?? ''))}</strong> · ${escapeHtml(String(p.statusLabel ?? ''))}<br/>
            <span>${escapeHtml(String(p.modeLabel ?? ''))} · ${escapeHtml(String(p.locationName ?? ''))}</span>
          </div>`
        )
      );
      map.on('mouseleave', 'meridian-positions-circle', hideHoverPopup);

      map.on('mouseenter', 'meridian-hubs-circle', (e) =>
        showHoverPopup(e, (p) =>
          `<div style="font-family:sans-serif;font-size:11px;line-height:1.4;color:#0f172a;">
            <strong>${escapeHtml(String(p.name ?? ''))}</strong><br/>
            <span>${escapeHtml(String(p.kind ?? ''))} · ${escapeHtml(String(p.code ?? ''))}</span>
          </div>`
        )
      );
      map.on('mouseleave', 'meridian-hubs-circle', hideHoverPopup);

      map.on('mouseenter', 'meridian-warehouses-circle', (e) =>
        showHoverPopup(e, (p) =>
          `<div style="font-family:sans-serif;font-size:11px;line-height:1.4;color:#0f172a;">
            <strong>${escapeHtml(String(p.name ?? ''))}</strong><br/>
            <span>Warehouse ${escapeHtml(String(p.code ?? ''))} · ${escapeHtml(String(p.utilization ?? ''))} utilized</span>
          </div>`
        )
      );
      map.on('mouseleave', 'meridian-warehouses-circle', hideHoverPopup);

      map.on('style.load', triggerStyleReady);
      map.on('load', () => {
        renderedAnySourceData = true;
        triggerStyleReady();
      });
      map.on('sourcedata', (ev) => {
        if (ev.isSourceLoaded) {
          renderedAnySourceData = true;
        }
      });

      map.on('webglcontextlost', () => {
        if (!disposed) setMapFailed(true);
      });

      map.on('error', (ev) => {
        if (disposed || !map) return;
        const msg = String((ev as { error?: { message?: string } })?.error?.message ?? '').toLowerCase();
        if (msg.includes('worker') || msg.includes('webgl') || msg.includes('security')) {
          setMapFailed(true);
          return;
        }
        if (!fellBackToLocal) {
          fellBackToLocal = true;
          setActiveBasemapLabel('Embedded GeoJSON World');
          setBasemapMode('geojson');
          try {
            map.setStyle(createLocalWorldStyle(theme));
          } catch {
            setMapFailed(true);
          }
        }
      });

      if (map.isStyleLoaded()) {
        triggerStyleReady();
      }

      // If WebWorker fails silently inside a restricted sandbox, switch smoothly to the SVG Natural Earth GeoJSON map
      workerWatchdogId = window.setTimeout(() => {
        if (!disposed && !renderedAnySourceData && map && !map.loaded()) {
          setMapFailed(true);
        }
      }, 2500);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          map?.resize();
        });
        resizeObserver.observe(containerRef.current);
      }
    };

    void mountMap();

    return () => {
      disposed = true;
      if (workerWatchdogId !== null) window.clearTimeout(workerWatchdogId);
      resizeObserver?.disconnect();
      popupRef.current?.remove();
      popupRef.current = null;
      if (map) {
        map.remove();
      }
      mapRef.current = null;
    };
  }, [theme, basemapMode, mapFailed]);

  // Synchronize GeoJSON routes, hubs, warehouses, selected endpoints, and active shipment markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0 || !map.isStyleLoaded()) return;

    const routeFeatures: Array<GeoFeature<GeoMultiLineString>> = shipments.map((s) => {
      const matchedRoute = routes.find((r) => r.id === s.routeId);
      const rawCoords: Array<[number, number]> = matchedRoute
        ? matchedRoute.waypoints.map((w) => [w.lng, w.lat])
        : [
            [s.origin.lng, s.origin.lat],
            [s.destination.lng, s.destination.lat],
          ];

      return {
        type: 'Feature',
        properties: {
          shipmentId: s.id,
          reference: s.reference,
          mode: s.transportMode,
          color: MODE_COLORS[s.transportMode] ?? '#0284C7',
          selected: s.id === selectedShipmentId ? 1 : 0,
        },
        geometry: {
          type: 'MultiLineString',
          coordinates: splitAntimeridianPath(rawCoords),
        },
      };
    });

    const hubFeatures: Array<GeoFeature<GeoPoint>> = GLOBAL_HUBS.map((h) => ({
      type: 'Feature',
      properties: {
        name: h.name,
        city: h.city,
        code: h.portOrHubCode ?? '',
        kind: h.portOrHubCode?.includes('AIR') ? 'Air Hub' : 'Seaport Hub',
      },
      geometry: { type: 'Point', coordinates: [h.lng, h.lat] },
    }));

    const warehouseFeatures: Array<GeoFeature<GeoPoint>> = warehouses.map((w) => ({
      type: 'Feature',
      properties: {
        name: w.name,
        code: w.code,
        city: w.city,
        utilization: `${Math.round((w.occupiedCapacityCbm / Math.max(1, w.totalCapacityCbm)) * 100)}%`,
      },
      geometry: { type: 'Point', coordinates: [w.lng, w.lat] },
    }));

    const endpointFeatures: Array<GeoFeature<GeoPoint>> = [];
    if (selectedShipment) {
      endpointFeatures.push({
        type: 'Feature',
        properties: {
          kind: 'Origin',
          label: `${selectedShipment.origin.name} (${selectedShipment.origin.countryCode})`,
          color: '#0F766E',
        },
        geometry: {
          type: 'Point',
          coordinates: [selectedShipment.origin.lng, selectedShipment.origin.lat],
        },
      });
      endpointFeatures.push({
        type: 'Feature',
        properties: {
          kind: 'Destination',
          label: `${selectedShipment.destination.name} (${selectedShipment.destination.countryCode})`,
          color: '#B45309',
        },
        geometry: {
          type: 'Point',
          coordinates: [selectedShipment.destination.lng, selectedShipment.destination.lat],
        },
      });
    }

    const vesselPositionFeatures: Array<GeoFeature<GeoPoint>> = shipments
      .filter((s) => s.currentLocation || s.origin)
      .map((s) => {
        const loc = s.currentLocation ?? s.origin;
        return {
          type: 'Feature',
          properties: {
            shipmentId: s.id,
            reference: s.reference,
            statusLabel: SHIPMENT_STATUS_LABELS[s.status] ?? s.status,
            modeLabel: TRANSPORT_MODE_LABELS[s.transportMode] ?? s.transportMode,
            locationName: `${loc.city} (${loc.countryCode})`,
            selected: s.id === selectedShipmentId ? 1 : 0,
          },
          geometry: { type: 'Point', coordinates: [loc.lng, loc.lat] },
        };
      });

    const upsertPointOrLineSource = (
      sourceId: string,
      data: GeoFeatureCollection<GeoMultiLineString | GeoPoint>,
      addLayerFn: () => void
    ) => {
      const existing = map.getSource(sourceId) as unknown as GeoJSONSourceLike | undefined;
      if (existing) {
        existing.setData(data);
      } else {
        map.addSource(sourceId, { type: 'geojson', data: data as never });
        addLayerFn();
      }
    };

    upsertPointOrLineSource(
      'meridian-routes',
      { type: 'FeatureCollection', features: routeFeatures },
      () => {
        map.addLayer({
          id: 'meridian-routes-line',
          type: 'line',
          source: 'meridian-routes',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['case', ['==', ['get', 'selected'], 1], 3.75, 1.85],
            'line-opacity': ['case', ['==', ['get', 'selected'], 1], 0.95, 0.55],
          },
        });
      }
    );

    upsertPointOrLineSource(
      'meridian-hubs',
      { type: 'FeatureCollection', features: hubFeatures },
      () => {
        map.addLayer({
          id: 'meridian-hubs-circle',
          type: 'circle',
          source: 'meridian-hubs',
          paint: {
            'circle-radius': 4.5,
            'circle-color': '#0A2540',
            'circle-stroke-width': 1.5,
            'circle-stroke-color': '#FFFFFF',
          },
        });
      }
    );

    upsertPointOrLineSource(
      'meridian-warehouses',
      { type: 'FeatureCollection', features: warehouseFeatures },
      () => {
        map.addLayer({
          id: 'meridian-warehouses-circle',
          type: 'circle',
          source: 'meridian-warehouses',
          paint: {
            'circle-radius': 5.5,
            'circle-color': '#16A34A',
            'circle-stroke-width': 1.5,
            'circle-stroke-color': '#FFFFFF',
          },
        });
      }
    );

    upsertPointOrLineSource(
      'meridian-endpoints',
      { type: 'FeatureCollection', features: endpointFeatures },
      () => {
        map.addLayer({
          id: 'meridian-endpoints-circle',
          type: 'circle',
          source: 'meridian-endpoints',
          paint: {
            'circle-radius': 6.5,
            'circle-color': ['get', 'color'],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#FFFFFF',
          },
        });
      }
    );

    upsertPointOrLineSource(
      'meridian-positions',
      { type: 'FeatureCollection', features: vesselPositionFeatures },
      () => {
        map.addLayer({
          id: 'meridian-positions-halo',
          type: 'circle',
          source: 'meridian-positions',
          paint: {
            'circle-radius': ['case', ['==', ['get', 'selected'], 1], 13, 0],
            'circle-color': '#0284C7',
            'circle-opacity': ['case', ['==', ['get', 'selected'], 1], 0.25, 0],
          },
        });
        map.addLayer({
          id: 'meridian-positions-circle',
          type: 'circle',
          source: 'meridian-positions',
          paint: {
            'circle-radius': ['case', ['==', ['get', 'selected'], 1], 8, 6],
            'circle-color': '#0284C7',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#FFFFFF',
          },
        });
      }
    );
  }, [styleVersion, shipments, routes, warehouses, selectedShipmentId, selectedShipment]);

  // Smoothly focus selected shipment location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleVersion === 0 || !selectedShipment || !map.isStyleLoaded()) return;
    const target = selectedShipment.currentLocation ?? selectedShipment.origin;
    map.flyTo({ center: [target.lng, target.lat], zoom: 2.3, duration: 600 });
  }, [styleVersion, selectedShipment]);

  if (mapFailed) {
    // Graceful Non-WebGL / Worker-Fallback Natural Earth GeoJSON SVG Interactive Map (crisp viewBox zoom)
    const project = (lng: number, lat: number): [number, number] => [
      ((lng + 180) / 360) * 1000,
      ((90 - lat) / 180) * 500,
    ];
    const isDark = theme === 'dark';
    const focus = selectedShipment ? selectedShipment.currentLocation ?? selectedShipment.origin : null;
    const [focusX, focusY] = focus ? project(focus.lng, focus.lat) : [500, 230];
    const vw = 1000 / svgZoom;
    const vh = 500 / svgZoom;
    const vx = svgZoom === 1 ? 0 : Math.max(0, Math.min(1000 - vw, focusX - vw / 2));
    const vy = svgZoom === 1 ? 0 : Math.max(0, Math.min(500 - vh, focusY - vh / 2));

    return (
      <div className="relative h-[460px] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded border border-slate-300 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <Layers className="h-3.5 w-3.5 text-sky-600" />
          <span>Embedded GeoJSON World Map</span>
        </div>
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1 rounded-md border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setSvgZoom((z) => Math.min(2.6, Number((z + 0.4).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSvgZoom((z) => Math.max(1, Number((z - 0.4).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSvgZoom(1)}
            aria-label="Reset global view"
            className="rounded p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
        <svg
          viewBox={`${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Global Freight Logistics Corridor World Map"
          className="h-full w-full"
        >
          <rect width="1000" height="500" fill={isDark ? '#0B192C' : '#DCE9F6'} />
          {[-60, -30, 0, 30, 60].map((lat) => {
            const [, y] = project(0, lat);
            return (
              <line
                key={`lat-${lat}`}
                x1={0}
                y1={y}
                x2={1000}
                y2={y}
                stroke={isDark ? '#1E3A5F' : '#C4D7EC'}
                strokeDasharray="3 3"
                strokeWidth={0.8}
              />
            );
          })}
          {[-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map((lng) => {
            const [x] = project(lng, 0);
            return (
              <line
                key={`lng-${lng}`}
                x1={x}
                y1={0}
                x2={x}
                y2={500}
                stroke={isDark ? '#1E3A5F' : '#C4D7EC'}
                strokeDasharray="3 3"
                strokeWidth={0.8}
              />
            );
          })}
          {WORLD_LAND_GEOJSON.features.map((feat) => {
            const d = feat.geometry.coordinates[0]
              .map((coord, idx) => {
                const [x, y] = project(coord[0], coord[1]);
                return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <path
                key={String(feat.properties.name)}
                d={`${d} Z`}
                fill={isDark ? '#1B2D42' : '#F4F7FA'}
                stroke={isDark ? '#334E68' : '#94A3B8'}
                strokeWidth={0.8}
              />
            );
          })}
          {shipments.map((s) => {
            const matchedRoute = routes.find((r) => r.id === s.routeId);
            const rawCoords: Array<[number, number]> = matchedRoute
              ? matchedRoute.waypoints.map((w) => [w.lng, w.lat])
              : [
                  [s.origin.lng, s.origin.lat],
                  [s.destination.lng, s.destination.lat],
                ];
            const segments = splitAntimeridianPath(rawCoords);
            const d = segments
              .map((seg) =>
                seg
                  .map((pt, idx) => {
                    const [x, y] = project(pt[0], pt[1]);
                    return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ')
              )
              .join(' ');
            const isSel = s.id === selectedShipmentId;
            return (
              <path
                key={s.id}
                d={d}
                fill="none"
                stroke={MODE_COLORS[s.transportMode] ?? '#0284C7'}
                strokeWidth={isSel ? 3 : 1.5}
                strokeLinecap="round"
                opacity={isSel ? 0.95 : 0.55}
              />
            );
          })}
          {GLOBAL_HUBS.map((h) => {
            const [x, y] = project(h.lng, h.lat);
            return (
              <circle key={h.portOrHubCode} cx={x} cy={y} r={3.5} fill="#0A2540" stroke="#FFFFFF" strokeWidth={1}>
                <title>{`${h.name} (${h.portOrHubCode})`}</title>
              </circle>
            );
          })}
          {warehouses.map((w) => {
            const [x, y] = project(w.lng, w.lat);
            return (
              <circle key={w.id} cx={x} cy={y} r={4.5} fill="#16A34A" stroke="#FFFFFF" strokeWidth={1.2}>
                <title>{`${w.name} (${w.code})`}</title>
              </circle>
            );
          })}
          {shipments.map((s) => {
            const loc = s.currentLocation ?? s.origin;
            const [x, y] = project(loc.lng, loc.lat);
            return (
              <circle
                key={s.id}
                cx={x}
                cy={y}
                r={s.id === selectedShipmentId ? 6.5 : 4.5}
                fill="#0284C7"
                stroke="#FFFFFF"
                strokeWidth={1.5}
                className="cursor-pointer"
                onClick={() => onSelectShipment(s)}
              >
                <title>{`${s.reference} · ${s.origin.city} → ${s.destination.city}`}</title>
              </circle>
            );
          })}
        </svg>

        {/* Map Legend */}
        <div className="absolute bottom-3 left-3 z-10 rounded-md border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-sm dark:border-slate-700 dark:bg-slate-900/95">
          <p className="mb-1 font-semibold text-slate-800 dark:text-slate-200">Demonstration GeoJSON Routes</p>
          <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-3 rounded-sm bg-[#0284C7]" /> Ocean
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-3 rounded-sm bg-[#4F46E5]" /> Air
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-3 rounded-sm bg-[#D97706]" /> Rail
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-3 rounded-sm bg-[#16A34A]" /> Warehouses
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#0A2540] dark:bg-slate-200" /> Ports & Airports
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
      <div ref={containerRef} className="h-full w-full" />

      {/* Active Basemap Badge + Switcher */}
      <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] shadow-sm dark:border-slate-700 dark:bg-slate-900/95">
        <Layers className="h-3.5 w-3.5 text-sky-600" />
        <span className="font-medium text-slate-700 dark:text-slate-200">{activeBasemapLabel}</span>
        <button
          type="button"
          onClick={() => setBasemapMode((m) => (m === 'geojson' ? 'vector' : 'geojson'))}
          className="ml-1 rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {basemapMode === 'geojson' ? 'Try Tile Map' : 'GeoJSON Base'}
        </button>
      </div>

      {/* Zoom Controls */}
      <div className="absolute right-3 top-3 z-10 flex flex-col gap-1 rounded-md border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          aria-label="Zoom in"
          className="rounded p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          aria-label="Zoom out"
          className="rounded p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() =>
            mapRef.current?.fitBounds(
              [
                [-158, -50],
                [172, 68],
              ],
              { padding: 14, duration: 500 }
            )
          }
          aria-label="Reset global view"
          className="rounded p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Map Legend */}
      <div className="absolute bottom-3 left-3 z-10 rounded-md border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-sm dark:border-slate-700 dark:bg-slate-900/95">
        <p className="mb-1 font-semibold text-slate-800 dark:text-slate-200">
          Demonstration GeoJSON Routes
        </p>
        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-[#0284C7]" /> Ocean
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-[#4F46E5]" /> Air
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-[#D97706]" /> Rail
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-[#16A34A]" /> Warehouses
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#0A2540] dark:bg-slate-200" /> Ports & Airports
          </span>
        </div>
      </div>
    </div>
  );
};

export default LogisticsMapCanvas;
