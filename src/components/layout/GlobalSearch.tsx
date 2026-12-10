import { Box, Building2, Container as ContainerIcon, FileText, MapPin, Package, Search, Users } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';

interface SearchResultItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  path: string;
  kind: 'shipment' | 'customer' | 'container' | 'booking' | 'invoice' | 'warehouse';
}

export const GlobalSearch: React.FC = () => {
  const navigate = useNavigate();
  const actor = useAppStore((s) => s.actor);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      setResults([]);
      return;
    }

    let cancelled = false;
    (async () => {
      const [shipments, customers, containers, bookings, invoices, warehouses] = await Promise.all([
        services.shipments.list(false),
        services.customers.list(),
        services.containers.list(),
        services.freight.listBookings(),
        services.invoices.listInvoices(),
        services.warehouses.list(),
      ]);

      if (cancelled) return;
      const isCustomer = actor.role === 'customer' && Boolean(actor.customerId);
      const scopedShipments = isCustomer ? shipments.filter((s) => s.customerId === actor.customerId) : shipments;
      const scopedCustomers = isCustomer ? customers.filter((c) => c.id === actor.customerId) : customers;
      const scopedBookings = isCustomer ? bookings.filter((b) => b.customerId === actor.customerId) : bookings;
      const scopedInvoices = isCustomer ? invoices.filter((i) => i.customerId === actor.customerId) : invoices;
      const matches: SearchResultItem[] = [];

      for (const s of scopedShipments) {
        if (
          s.reference.toLowerCase().includes(q) ||
          s.trackingNumber.toLowerCase().includes(q) ||
          s.title.toLowerCase().includes(q) ||
          s.origin.city.toLowerCase().includes(q) ||
          s.destination.city.toLowerCase().includes(q)
        ) {
          matches.push({
            id: `s-${s.id}`,
            category: 'Shipment',
            title: `${s.reference} · ${s.title}`,
            subtitle: `${s.trackingNumber} · ${s.origin.city} to ${s.destination.city}`,
            path: `/shipments/${s.id}`,
            kind: 'shipment',
          });
        }
      }

      for (const c of scopedCustomers) {
        if (c.name.toLowerCase().includes(q) || c.customerReference.toLowerCase().includes(q)) {
          matches.push({
            id: `c-${c.id}`,
            category: 'Customer',
            title: c.name,
            subtitle: `${c.customerReference} · ${c.countryCode}`,
            path: `/customers/${c.id}`,
            kind: 'customer',
          });
        }
      }

      if (!isCustomer) {
        for (const cnt of containers) {
          if (cnt.containerNumber.toLowerCase().includes(q) || cnt.currentLocation.toLowerCase().includes(q)) {
            matches.push({
              id: `cnt-${cnt.id}`,
              category: 'Container',
              title: cnt.containerNumber,
              subtitle: `${cnt.type.replace(/_/g, ' ')} · ${cnt.currentLocation}`,
              path: '/containers',
              kind: 'container',
            });
          }
        }
      }

      for (const b of scopedBookings) {
        if (b.bookingReference.toLowerCase().includes(q) || b.quotationReference.toLowerCase().includes(q)) {
          matches.push({
            id: `b-${b.id}`,
            category: 'Freight Booking',
            title: `${b.bookingReference} (${b.quotationReference})`,
            subtitle: `${b.origin.city} to ${b.destination.city}`,
            path: '/freight',
            kind: 'booking',
          });
        }
      }

      for (const inv of scopedInvoices) {
        if (inv.invoiceNumber.toLowerCase().includes(q)) {
          matches.push({
            id: `inv-${inv.id}`,
            category: 'Invoice',
            title: inv.invoiceNumber,
            subtitle: `Status: ${inv.status.replace(/_/g, ' ')}`,
            path: `/invoices/${inv.id}`,
            kind: 'invoice',
          });
        }
      }

      if (!isCustomer) {
        for (const w of warehouses) {
          if (w.name.toLowerCase().includes(q) || w.code.toLowerCase().includes(q) || w.city.toLowerCase().includes(q)) {
            matches.push({
              id: `wh-${w.id}`,
              category: 'Warehouse',
              title: `${w.code} · ${w.name}`,
              subtitle: `${w.city}, ${w.countryCode}`,
              path: '/warehouses',
              kind: 'warehouse',
            });
          }
        }
      }

      setResults(matches.slice(0, 10));
    })();

    return () => {
      cancelled = true;
    };
  }, [query, dataVersion, actor.role, actor.customerId]);

  const iconFor = (kind: SearchResultItem['kind']) => {
    switch (kind) {
      case 'shipment':
        return <Package className="h-4 w-4 text-sky-600" />;
      case 'customer':
        return <Users className="h-4 w-4 text-emerald-600" />;
      case 'container':
        return <ContainerIcon className="h-4 w-4 text-indigo-600" />;
      case 'booking':
        return <Box className="h-4 w-4 text-amber-600" />;
      case 'invoice':
        return <FileText className="h-4 w-4 text-slate-600 dark:text-slate-300" />;
      case 'warehouse':
        return <Building2 className="h-4 w-4 text-teal-600" />;
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search shipments, tracking, containers, invoices... (Ctrl+K)"
          aria-label="Global operational search"
          className="w-full rounded-md border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-950"
        />
      </div>

      {open && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-96 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {results.length === 0 ? (
            <div className="flex items-center gap-2 px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
              <MapPin className="h-4 w-4 shrink-0" />
              <span>No matching records found for “{query}”.</span>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {results.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setQuery('');
                      navigate(item.path);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  >
                    <span className="mt-0.5 shrink-0">{iconFor(item.kind)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{item.title}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.category} · {item.subtitle}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
