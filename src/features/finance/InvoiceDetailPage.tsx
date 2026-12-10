import { CreditCard, Printer, Send } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Customer, Invoice, PaymentRecord, Shipment } from '../../types/domain';
import { formatDateOnly } from '../../utils/format';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../../utils/money';

export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [payOpen, setPayOpen] = useState(false);

  const [payMajor, setPayMajor] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentRecord['method']>('wire_transfer');
  const [payNotes, setPayNotes] = useState('');

  useEffect(() => {
    if (!id) return;
    (async () => {
      const inv = await services.invoices.getInvoiceById(id);
      if (!inv || (actor.role === 'customer' && actor.customerId && inv.customerId !== actor.customerId)) {
        setInvoice(null);
        return;
      }
      const [cus, shp, pay] = await Promise.all([
        services.customers.getById(inv.customerId),
        inv.shipmentId ? services.shipments.getById(inv.shipmentId) : Promise.resolve(undefined),
        services.invoices.listPayments(inv.id),
      ]);
      setInvoice(inv);
      setCustomer(cus ?? null);
      setShipment(shp ?? null);
      setPayments(pay);
      const remaining = Math.max(0, inv.totalMinor - inv.paidMinor);
      setPayMajor(String(fromMinorUnits(remaining, inv.currency)));
    })();
  }, [id, actor.role, actor.customerId, dataVersion]);

  if (!invoice) {
    return <div className="py-12 text-center text-sm text-slate-500">Invoice not found.</div>;
  }

  const outstandingMinor = Math.max(0, invoice.totalMinor - invoice.paidMinor);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amountMinor = toMinorUnits(Number(payMajor), invoice.currency);
      await services.invoices.recordPayment(
        {
          invoiceId: invoice.id,
          amountMinor,
          method: payMethod,
          notes: payNotes.trim() || undefined,
        },
        actor
      );
      bumpDataVersion();
      setPayOpen(false);
      setPayNotes('');
      addToast({ type: 'success', title: `Payment recorded against ${invoice.invoiceNumber}` });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Payment validation failed',
        detail: err instanceof Error ? err.message : 'Invalid payment',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title={`Invoice ${invoice.invoiceNumber}`}
          subtitle={`Billed to ${customer?.name ?? invoice.customerId}`}
          breadcrumbs={[
            { label: 'Finance', to: '/' },
            { label: 'Invoices', to: '/invoices' },
            { label: invoice.invoiceNumber },
          ]}
          actions={
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Invoice
              </button>
              {invoice.status === 'draft' && hasPermission(actor.role, 'invoices:create') && (
                <button
                  type="button"
                  onClick={async () => {
                    await services.invoices.issueInvoice(invoice.id, actor);
                    bumpDataVersion();
                    addToast({ type: 'success', title: `Issued ${invoice.invoiceNumber}` });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sky-600 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Issue Invoice
                </button>
              )}
              {outstandingMinor > 0 &&
                invoice.status !== 'draft' &&
                invoice.status !== 'cancelled' &&
                hasPermission(actor.role, 'invoices:record_payment') && (
                  <button
                    type="button"
                    onClick={() => setPayOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Record Payment
                  </button>
                )}
            </>
          }
        />
      </div>

      {/* Print-Ready Invoice Sheet */}
      <article className="print-only-container rounded-lg border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
          <div>
            <p className="font-display text-xl font-bold text-[#0A2540] dark:text-white">
              {settings?.companyName ?? 'Meridian Global Logistics'}
            </p>
            <p className="text-xs text-slate-500">{settings?.companyLegalName}</p>
            <p className="text-xs text-slate-500">{settings?.companyAddress}</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-bold">{invoice.invoiceNumber}</p>
            <div className="mt-1">
              <StatusTag status={invoice.status} />
            </div>
            <p className="mt-2 font-mono text-xs text-slate-500">
              Issued: {formatDateOnly(invoice.issuedAt, settings?.timezone)}
              <br />
              Due: {formatDateOnly(invoice.dueAt, settings?.timezone)}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div>
            <p className="font-semibold text-slate-500">Bill To</p>
            <p className="mt-1 text-sm font-semibold">{customer?.name}</p>
            <p className="text-slate-600 dark:text-slate-300">{customer?.address}</p>
            <p className="font-mono text-slate-500">
              {customer?.email} {customer?.taxId ? `· Tax ID: ${customer.taxId}` : ''}
            </p>
          </div>
          {shipment && (
            <div className="sm:text-right">
              <p className="font-semibold text-slate-500">Shipment Reference</p>
              <Link to={`/shipments/${shipment.id}`} className="mt-1 inline-block font-mono text-sm font-semibold text-sky-700 hover:underline dark:text-sky-400">
                {shipment.reference}
              </Link>
              <p className="text-slate-600 dark:text-slate-300">
                {shipment.origin.city} → {shipment.destination.city}
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Unit Price</th>
                <th className="py-2.5 px-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {invoice.lineItems.map((li) => (
                <tr key={li.id}>
                  <td className="py-3 px-3">{li.description}</td>
                  <td className="py-3 px-3 text-right font-mono">{li.quantity}</td>
                  <td className="py-3 px-3 text-right font-mono">{formatMoney(li.unitPriceMinor, invoice.currency)}</td>
                  <td className="py-3 px-3 text-right font-mono font-medium">{formatMoney(li.totalMinor, invoice.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Additional Fees</dt>
              <dd className="font-mono">{formatMoney(invoice.additionalFeesMinor, invoice.currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Subtotal</dt>
              <dd className="font-mono">{formatMoney(invoice.subtotalMinor, invoice.currency)}</dd>
            </div>
            {invoice.discountMinor > 0 && (
              <div className="flex justify-between">
                <dt className="text-slate-500">Discount</dt>
                <dd className="font-mono">-{formatMoney(invoice.discountMinor, invoice.currency)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-slate-500">Tax ({(invoice.taxRateBasisPoints / 100).toFixed(2)}%)</dt>
              <dd className="font-mono">{formatMoney(invoice.taxMinor, invoice.currency)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold dark:border-slate-800">
              <dt>Invoice Total</dt>
              <dd className="font-mono">{formatMoney(invoice.totalMinor, invoice.currency)}</dd>
            </div>
            <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
              <dt>Paid to Date</dt>
              <dd className="font-mono">-{formatMoney(invoice.paidMinor, invoice.currency)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold dark:border-slate-800">
              <dt>Balance Due</dt>
              <dd className="font-mono">{formatMoney(outstandingMinor, invoice.currency)}</dd>
            </div>
          </dl>
        </div>

        {payments.length > 0 && (
          <div className="mt-8 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">Verified Payment Records</h3>
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {payments.map((p) => (
                <li key={p.id} className="flex justify-between font-mono">
                  <span>
                    {p.paymentReference} · {p.method.replace(/_/g, ' ')} · {formatDateOnly(p.paidAt, settings?.timezone)}
                  </span>
                  <span>{formatMoney(p.amountMinor, p.currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title={`Record Payment · ${invoice.invoiceNumber}`}>
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <p className="text-xs text-slate-500">
            Outstanding Balance:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {formatMoney(outstandingMinor, invoice.currency)}
            </strong>
          </p>
          <div>
            <label className="block text-xs font-medium">Payment Amount ({invoice.currency}) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={payMajor}
              onChange={(e) => setPayMajor(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium">Settlement Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentRecord['method'])}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="wire_transfer">International Wire Transfer</option>
              <option value="ach">ACH / SEPA Settlement</option>
              <option value="letter_of_credit">Letter of Credit</option>
              <option value="manual_settlement">Manual Ledger Settlement</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium">Reference / Notes</label>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Confirm Payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
