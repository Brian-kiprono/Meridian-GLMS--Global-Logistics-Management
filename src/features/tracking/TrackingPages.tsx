import { Compass, ExternalLink, MapPin, Search, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ShipmentCorridorMap } from '../../components/maps/ShipmentCorridorMap';
import { StatusTag } from '../../components/ui/StatusTag';
import { SHIPMENT_STATUS_LABELS, TRANSPORT_MODE_LABELS } from '../../config/logistics';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { PublicTrackingResult, Shipment } from '../../types/domain';
import { formatDateTime } from '../../utils/format';

export const TrackingPage: React.FC = () => {
  const { settings } = useAppStore();
  const [query, setQuery] = useState('MRD-8841-2093-AA');
  const [samples, setSamples] = useState<Shipment[]>([]);
  const [result, setResult] = useState<PublicTrackingResult | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    (async () => {
      const list = await services.shipments.list(false);
      setSamples(list.slice(0, 5));
      if (list[0]) {
        setQuery(list[0].trackingNumber);
        const res = await services.tracking.lookupPublicByTrackingNumber(list[0].trackingNumber);
        setResult(res);
        setSearched(true);
      }
    })();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await services.tracking.lookupPublicByTrackingNumber(query);
    setResult(res);
    setSearched(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shipment Tracking"
        subtitle="Event-backed shipment milestone tracking (Demonstration mode — uses stored shipment events, not live AIS/GPS carrier feeds)"
        breadcrumbs={[{ label: 'Operations', to: '/' }, { label: 'Tracking' }]}
        actions={
          <Link
            to="/track"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Public Portal
          </Link>
        }
      />

      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter tracking number (e.g. MRD-8841-2093-AA) or shipment reference..."
              className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#113457]"
          >
            Track Shipment
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Quick lookup:</span>
          {samples.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={async () => {
                setQuery(s.trackingNumber);
                const res = await services.tracking.lookupPublicByTrackingNumber(s.trackingNumber);
                setResult(res);
                setSearched(true);
              }}
              className="rounded border border-slate-200 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {s.trackingNumber}
            </button>
          ))}
        </div>
      </div>

      {searched && !result && (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          No shipment matched tracking number <span className="font-mono font-semibold">{query}</span>.
        </div>
      )}

      {result && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <p className="font-mono text-xs text-slate-500">
                {result.trackingNumber} · {result.shipmentReference} · Demonstration Stored Events
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                {result.originLabel} → {result.destinationLabel}
              </h2>
            </div>
            <StatusTag status={result.status} label={SHIPMENT_STATUS_LABELS[result.status]} />
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Transport Mode</dt>
              <dd className="mt-0.5 font-medium">{TRANSPORT_MODE_LABELS[result.transportMode]}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Current Reported Location</dt>
              <dd className="mt-0.5 font-medium">{result.currentLocationLabel ?? result.originLabel}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Carrier</dt>
              <dd className="mt-0.5 font-medium">{result.carrierName ?? 'Assigned Carrier'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Estimated Arrival</dt>
              <dd className="mt-0.5 font-mono">{formatDateTime(result.estimatedArrival, settings?.timezone)}</dd>
            </div>
          </dl>

          {result.routePoints.length >= 2 && (
            <div className="mt-5">
              <ShipmentCorridorMap
                routePoints={result.routePoints}
                originLabel={result.originLabel}
                destinationLabel={result.destinationLabel}
                currentLocationCoords={result.currentLocationCoords}
                currentLocationLabel={result.currentLocationLabel}
                transportMode={result.transportMode}
                heightClass="h-[240px]"
              />
            </div>
          )}

          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Compass className="h-4 w-4 text-sky-600" />
              Chronological Event History
            </h3>
            {result.events.length === 0 ? (
              <p className="text-xs text-slate-500">No public tracking milestones recorded yet.</p>
            ) : (
              <ol className="space-y-4">
                {result.events.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    <div className="flex-1 border-b border-slate-100 pb-3 last:border-0 dark:border-slate-800">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {ev.eventType}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {formatDateTime(ev.occurredAt, settings?.timezone)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {ev.locationName} ({ev.countryCode})
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PublicTrackingPage: React.FC = () => {
  const { trackingNumber } = useParams<{ trackingNumber?: string }>();
  const [query, setQuery] = useState(trackingNumber ?? '');
  const [result, setResult] = useState<PublicTrackingResult | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (trackingNumber) {
      setQuery(trackingNumber);
      void services.tracking.lookupPublicByTrackingNumber(trackingNumber).then((r) => {
        setResult(r);
        setSearched(true);
      });
    }
  }, [trackingNumber]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await services.tracking.lookupPublicByTrackingNumber(query);
    setResult(res);
    setSearched(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-[#0A2540] px-6 py-4 text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-lg font-bold tracking-tight">Meridian</span>
            <span className="text-xs text-sky-300">Public Shipment Tracking</span>
          </div>
          <Link
            to="/"
            className="rounded border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
          >
            Operations Console
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Public Privacy Scope & Demonstration Mode Notice
          </div>
          <p className="mt-1">
            This public tracking interface exposes only approved milestone events, route ports, and estimated arrival
            times. Internal operational notes, freight charges, customer PII, staff identifiers, and confidential trade
            documents are stripped at the service layer. Data shown in Local Mode reflects demonstration records.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <input
            type="text"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter Tracking ID (e.g., MRD-8841-2093-AA)"
            className="min-w-[220px] flex-1 rounded-md border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="rounded-md bg-[#0A2540] px-5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
          >
            Look Up Shipment
          </button>
        </form>

        {searched && !result && (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            No public shipment record found for <span className="font-mono font-semibold">{query}</span>.
          </div>
        )}

        {result && (
          <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  {result.trackingNumber} · {result.shipmentReference}
                </p>
                <h1 className="mt-1 text-lg font-semibold">
                  {result.originLabel} → {result.destinationLabel}
                </h1>
              </div>
              <StatusTag status={result.status} label={SHIPMENT_STATUS_LABELS[result.status]} />
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Mode</dt>
                <dd className="mt-0.5 font-medium">{TRANSPORT_MODE_LABELS[result.transportMode]}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Last Reported Location</dt>
                <dd className="mt-0.5 font-medium">{result.currentLocationLabel ?? result.originLabel}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Estimated Arrival (UTC)</dt>
                <dd className="mt-0.5 font-mono">{formatDateTime(result.estimatedArrival, 'UTC')}</dd>
              </div>
            </dl>

            {result.routePoints.length >= 2 && (
              <div className="mt-5">
                <ShipmentCorridorMap
                  routePoints={result.routePoints}
                  originLabel={result.originLabel}
                  destinationLabel={result.destinationLabel}
                  currentLocationCoords={result.currentLocationCoords}
                  currentLocationLabel={result.currentLocationLabel}
                  transportMode={result.transportMode}
                  heightClass="h-[240px]"
                />
              </div>
            )}

            <ol className="mt-6 space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
              {result.events.map((ev) => (
                <li key={ev.id} className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <div className="flex-1">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-xs font-semibold">{ev.eventType}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatDateTime(ev.occurredAt, 'UTC')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
                    <p className="text-[11px] text-slate-500">
                      {ev.locationName} ({ev.countryCode})
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </main>
    </div>
  );
};
