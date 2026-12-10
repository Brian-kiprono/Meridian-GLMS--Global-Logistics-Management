import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ConfirmDialog } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { SHIPMENT_STATUS_LABELS } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Customer, FreightBooking, Invoice, Shipment } from '../../types/domain';
import { formatDateOnly } from '../../utils/format';
import { formatMoney } from '../../utils/money';

export const CustomerDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [bookings, setBookings] = useState<FreightBooking[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      if (actor.role === 'customer' && actor.customerId && id !== actor.customerId) {
        setCustomer(null);
        setShipments([]);
        setBookings([]);
        setInvoices([]);
        return;
      }
      const [cus, shp, bkg, inv] = await Promise.all([
        services.customers.getById(id),
        services.shipments.list(false),
        services.freight.listBookings(),
        services.invoices.listInvoices(),
      ]);
      setCustomer(cus ?? null);
      setShipments(shp.filter((s) => s.customerId === id));
      setBookings(bkg.filter((b) => b.customerId === id));
      setInvoices(inv.filter((i) => i.customerId === id));
    })();
  }, [id, actor.role, actor.customerId, dataVersion]);

  if (!customer) {
    return <div className="py-12 text-center text-sm text-slate-500">Customer account not found.</div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${customer.name} (${customer.customerReference})`}
        subtitle={`${customer.type} · ${customer.countryCode} · Tax ID: ${customer.taxId ?? 'Not specified'}`}
        breadcrumbs={[
          { label: 'Resources', to: '/' },
          { label: 'Customers', to: '/customers' },
          { label: customer.customerReference },
        ]}
        actions={
          hasPermission(actor.role, 'customers:manage') && (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="rounded-md border border-red-300 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
            >
              Delete Account
            </button>
          )
        }
      />

      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Account Profile</h2>
          <StatusTag status={customer.accountStatus} />
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Primary Contact</dt>
            <dd className="mt-0.5 font-medium">{customer.contactName}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email & Phone</dt>
            <dd className="mt-0.5 font-mono">
              {customer.email} · {customer.phone}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Business Address</dt>
            <dd className="mt-0.5">{customer.address}</dd>
          </div>
          {customer.notes && (
            <div className="sm:col-span-3">
              <dt className="text-slate-500">Notes</dt>
              <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{customer.notes}</dd>
            </div>
          )}
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="border-b border-slate-200 pb-3 text-sm font-semibold dark:border-slate-800">
            Shipments ({shipments.length}) & Bookings ({bookings.length})
          </h2>
          {shipments.length === 0 ? (
            <p className="py-6 text-xs text-slate-500">No shipments linked to this customer.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {shipments.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <Link to={`/shipments/${s.id}`} className="font-mono font-semibold text-sky-700 hover:underline dark:text-sky-400">
                      {s.reference}
                    </Link>
                    <p className="text-slate-500">
                      {s.origin.city} → {s.destination.city}
                    </p>
                  </div>
                  <StatusTag status={s.status} label={SHIPMENT_STATUS_LABELS[s.status]} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="border-b border-slate-200 pb-3 text-sm font-semibold dark:border-slate-800">
            Invoices ({invoices.length})
          </h2>
          {invoices.length === 0 ? (
            <p className="py-6 text-xs text-slate-500">No invoices billed to this customer.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {invoices.map((inv) => (
                <li key={inv.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <Link to={`/invoices/${inv.id}`} className="font-mono font-semibold text-sky-700 hover:underline dark:text-sky-400">
                      {inv.invoiceNumber}
                    </Link>
                    <p className="text-slate-500">Due {formatDateOnly(inv.dueAt, settings?.timezone)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold">{formatMoney(inv.totalMinor, inv.currency)}</span>
                    <StatusTag status={inv.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete Customer ${customer.customerReference}`}
        message="Deletion is only permitted if this customer has no linked shipments or invoices."
        confirmLabel="Delete Customer"
        danger
        onConfirm={async () => {
          try {
            await services.customers.deleteIfUnlinked(customer.id, actor);
            bumpDataVersion();
            addToast({ type: 'info', title: 'Customer deleted' });
            navigate('/customers');
          } catch (err) {
            addToast({
              type: 'error',
              title: 'Deletion blocked by referential integrity check',
              detail: err instanceof Error ? err.message : 'Linked records exist',
            });
          }
        }}
      />
    </div>
  );
};
