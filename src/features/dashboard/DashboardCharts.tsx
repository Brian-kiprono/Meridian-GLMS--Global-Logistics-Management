import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface StatusChartDatum {
  name: string;
  count: number;
  color: string;
}

export interface ModeChartDatum {
  mode: string;
  shipments: number;
  delivered: number;
  delayed: number;
}

export interface RegionChartDatum {
  region: string;
  count: number;
}

export interface TimelineChartDatum {
  label: string;
  shipments: number;
  cargoCbm: number;
}

export const DashboardCharts: React.FC<{
  statusData: StatusChartDatum[];
  modeData: ModeChartDatum[];
  regionData: RegionChartDatum[];
  timelineData: TimelineChartDatum[];
}> = ({ statusData, modeData, regionData, timelineData }) => {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Volume & Cargo Trend */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Shipment & Cargo Volume Trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Count of shipments and cargo cubic volume (m³) by creation window
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
            <BarChart data={timelineData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                contentStyle={{
                  fontSize: '12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="shipments" name="Shipments" fill="#0A2540" radius={[3, 3, 0, 0]} />
              <Bar dataKey="cargoCbm" name="Cargo Volume (m³)" fill="#0284C7" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Status Distribution */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Shipment Status Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Operational breakdown across active, transit, customs, and completed stages
          </p>
        </div>
        <div className="h-64 w-full">
          {statusData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No shipments in selected timeframe
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={2}
                >
                  {statusData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Freight Mode & Delivery Performance */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Transport Mode & Delay Analysis
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total volume vs delivered and delayed counts per freight mode
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
            <BarChart data={modeData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="mode" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="shipments" name="Total" fill="#0284C7" radius={[3, 3, 0, 0]} />
              <Bar dataKey="delivered" name="Delivered" fill="#16A34A" radius={[3, 3, 0, 0]} />
              <Bar dataKey="delayed" name="Delayed" fill="#DC2626" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Regional Activity */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Regional Origin & Destination Activity
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Active cargo movements grouped by international trade region
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
            <BarChart data={regionData} layout="vertical" margin={{ top: 8, right: 16, left: 24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis type="category" dataKey="region" width={100} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '6px' }} />
              <Bar dataKey="count" name="Shipments" fill="#0A2540" radius={[0, 3, 3, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default DashboardCharts;
