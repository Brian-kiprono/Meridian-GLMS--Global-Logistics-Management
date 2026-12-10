import { Maximize2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { splitAntimeridianPath, WORLD_LAND_GEOJSON } from '../../data/geo/worldLandGeoJson';
import { useAppStore } from '../../stores/appStore';
import { TransportMode } from '../../types/domain';

interface ShipmentCorridorMapProps {
  routePoints: Array<[number, number]>;
  originLabel: string;
  destinationLabel: string;
  currentLocationCoords?: [number, number];
  currentLocationLabel?: string;
  transportMode: TransportMode;
  heightClass?: string;
}

const MODE_COLORS: Record<TransportMode, string> = {
  ocean: '#0284C7',
  air: '#4F46E5',
  road: '#16A34A',
  rail: '#D97706',
  multimodal: '#0E345A',
};

export const ShipmentCorridorMap: React.FC<ShipmentCorridorMapProps> = ({
  routePoints,
  originLabel,
  destinationLabel,
  currentLocationCoords,
  currentLocationLabel,
  transportMode,
  heightClass = 'h-[260px]',
}) => {
  const { theme } = useAppStore();
  const [fitToCorridor, setFitToCorridor] = useState(true);
  const isDark = theme === 'dark';

  const crossesAntimeridian = useMemo(() => {
    for (let i = 1; i < routePoints.length; i++) {
      if (Math.abs(routePoints[i][0] - routePoints[i - 1][0]) > 180) return true;
    }
    return false;
  }, [routePoints]);

  const segments = useMemo(() => splitAntimeridianPath(routePoints), [routePoints]);

  const viewBox = useMemo(() => {
    if (!fitToCorridor || crossesAntimeridian || routePoints.length === 0) {
      return '0 0 1000 500';
    }
    const allPts = currentLocationCoords ? [...routePoints, currentLocationCoords] : routePoints;
    const xs = allPts.map(([lng]) => ((lng + 180) / 360) * 1000);
    const ys = allPts.map(([, lat]) => ((90 - lat) / 180) * 500);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const padX = Math.max(70, (maxX - minX) * 0.28);
    const vw = Math.min(1000, Math.max(240, maxX - minX + padX * 2));
    const vh = Math.min(500, vw * 0.5);
    const vx = Math.max(0, Math.min(1000 - vw, (minX + maxX) / 2 - vw / 2));
    const adjustedY = Math.max(0, Math.min(500 - vh, (minY + maxY) / 2 - vh / 2));

    return `${vx.toFixed(1)} ${adjustedY.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`;
  }, [fitToCorridor, crossesAntimeridian, routePoints, currentLocationCoords]);

  const project = (lng: number, lat: number): [number, number] => [
    ((lng + 180) / 360) * 1000,
    ((90 - lat) / 180) * 500,
  ];

  const origin = routePoints[0];
  const dest = routePoints[routePoints.length - 1];
  const routeColor = MODE_COLORS[transportMode] ?? '#0284C7';

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 ${heightClass}`}
    >
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={`Corridor map from ${originLabel} to ${destinationLabel}`}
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
              strokeWidth={0.6}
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
              strokeWidth={0.7}
            />
          );
        })}
        {segments.map((seg, idx) => {
          const d = seg
            .map((pt, i) => {
              const [x, y] = project(pt[0], pt[1]);
              return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke={routeColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
        {origin && (
          <circle
            cx={project(origin[0], origin[1])[0]}
            cy={project(origin[0], origin[1])[1]}
            r={4.5}
            fill="#0F766E"
            stroke="#FFFFFF"
            strokeWidth={1.5}
          >
            <title>{`Origin: ${originLabel}`}</title>
          </circle>
        )}
        {dest && (
          <circle
            cx={project(dest[0], dest[1])[0]}
            cy={project(dest[0], dest[1])[1]}
            r={4.5}
            fill="#B45309"
            stroke="#FFFFFF"
            strokeWidth={1.5}
          >
            <title>{`Destination: ${destinationLabel}`}</title>
          </circle>
        )}
        {currentLocationCoords && (
          <g>
            <circle
              cx={project(currentLocationCoords[0], currentLocationCoords[1])[0]}
              cy={project(currentLocationCoords[0], currentLocationCoords[1])[1]}
              r={9}
              fill="#0284C7"
              opacity={0.25}
            />
            <circle
              cx={project(currentLocationCoords[0], currentLocationCoords[1])[0]}
              cy={project(currentLocationCoords[0], currentLocationCoords[1])[1]}
              r={5}
              fill="#0284C7"
              stroke="#FFFFFF"
              strokeWidth={1.5}
            >
              <title>{`Current: ${currentLocationLabel ?? 'Reported Position'}`}</title>
            </circle>
          </g>
        )}
      </svg>

      <div className="absolute bottom-2 left-2 z-10 flex flex-wrap items-center gap-3 rounded border border-slate-200 bg-white/90 px-2.5 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#0F766E]" /> Origin
        </span>
        {currentLocationCoords && (
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#0284C7]" /> Reported Position
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#B45309]" /> Destination
        </span>
      </div>

      {!crossesAntimeridian && (
        <button
          type="button"
          onClick={() => setFitToCorridor((f) => !f)}
          className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded border border-slate-200 bg-white/95 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <Maximize2 className="h-3 w-3" />
          {fitToCorridor ? 'Full World' : 'Fit Route'}
        </button>
      )}
    </div>
  );
};
