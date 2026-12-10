import { Plus, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { CURRENCIES } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { CurrencyCode, Customer, Invoice, InvoiceStatus, PaymentRecord, Shipment } from '../../types/domain';
import { formatDateOnly } from '../../utils/format';
import { calculateInvoiceTotals, formatMoney, toMinorUnits } from '../../utils/money';
import { generateId } from '../../utils/reference';

export const InvoicesPage: React.FC = () => {
  const navigate = useNavigate();
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'all'>('all');
  const [createOpen, setCreateOpen] = useState(false);

  // Invoice builder state
  const [customerId, setCustomerId] = useState('');
  const [shipmentId, setShipmentId] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [taxPercent, setTaxPercent] = useState('19');
  const [additionalFeesMajor, setAdditionalFeesMajor] = useState('150');
  const [discountMajor, setDiscountMajor] = useState('0');
  const [issueImmediately, setIssueImmediately] = useState(true);
  const [lineItems, setLineItems] = useState<Array<{ id: string; description: string; quantity: number; unitPriceMajor: number }>>([
    { id: generateId(), description: 'International Freight Transport Charge', quantity: 1, unitPriceMajor: 4200 },
  ]);

  useEffect(() => {
    (async () => {
      const [inv, pay, cus, shp] = await Promise.all([
        services.invoices.listInvoices(),
        services.invoices.listPayments(),
        services.customers.list(),
        services.shipments.list(false),
      ]);
      const scopedInv =
        actor.role === 'customer' && actor.customerId
          ? inv.filter((i) => i.customerId === actor.customerId)
          : inv;
      setInvoices(scopedInv);
      setPayments(pay);
      setCustomers(cus);
      setShipments(shp);
      if (cus[0]) setCustomerId((prev) => prev || cus[0].id);
    })();
  }, [actor.role, actor.customerId, dataVersion]);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);

  const filtered = useMemo(
    () => (statusFilter === 'all' ? invoices : invoices.filter((i) => i.status === statusFilter)),
    [invoices, statusFilter]
  );

  const previewTotals = useMemo(() => {
    const mappedItems = lineItems.map((li) => ({
      quantity: li.quantity,
      unitPriceMinor: toMinorUnits(li.unitPriceMajor, currency),
    }));
    return calculateInvoiceTotals({
      lineItems: mappedItems,
      freightChargeMinor: 0,
      additionalFeesMinor: toMinorUnits(Number(additionalFeesMajor) || 0, currency),
      taxRateBasisPoints: Math.round((Number(taxPercent) || 0) * 100),
      discountMinor: toMinorUnits(Number(discountMajor) || 0, currency),
    });
  }, [lineItems, additionalFeesMajor, taxPercent, discountMajor, currency]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const mappedItems = lineItems.map((li) => {
        const unitPriceMinor = toMinorUnits(li.unitPriceMajor, currency);
        return {
          id: li.id,
          description: li.description.trim(),
          quantity: li.quantity,
          unitPriceMinor,
          totalMinor: Math.round(li.quantity * unitPriceMinor),
        };
      });
      const created = await services.invoices.createInvoice(
        {
          customerId,
          shipmentId: shipmentId || undefined,
          currency,
          lineItems: mappedItems,
          freightChargeMinor: 0,
          additionalFeesMinor: toMinorUnits(Number(additionalFeesMajor) || 0, currency),
          taxRateBasisPoints: Math.round((Number(taxPercent) || 0) * 100),
          discountMinor: toMinorUnits(Number(discountMajor) || 0, currency),
          status: issueImmediately ? 'issued' : 'draft',
          issuedAt: new Date().toISOString(),
          dueAt: new Date(`${dueDate}T23:59:59Z`).toISOString(),
        },
        actor
      );
      bumpDataVersion();
      setCreateOpen(false);
      addToast({ type: 'success', title: `Invoice ${created.invoiceNumber} created` });
      navigate(`/invoices/${created.id}`);
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const columns: ColumnDef<Invoice>[] = [
    {
      key: 'number',
      header: 'Invoice #',
      sortValue: (r) => r.invoiceNumber,
      render: (r) => (
        <Link
          to={`/invoices/${r.id}`}
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400"
        >
          {r.invoiceNumber}
        </Link>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => <span className="text-xs font-medium">{customerMap.get(r.customerId) ?? r.customerId}</span>,
    },
    {
      key: 'dates',
      header: 'Issued / Due',
      hideOnMobile: true,
      render: (r) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
          {formatDateOnly(r.issuedAt, settings?.timezone)} → {formatDateOnly(r.dueAt, settings?.timezone)}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      sortValue: (r) => r.totalMinor,
      render: (r) => <span className="font-mono text-xs font-semibold">{formatMoney(r.totalMinor, r.currency)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance Due',
      align: 'right',
      hideOnMobile: true,
      render: (r) => (
        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
          {formatMoney(Math.max(0, r.totalMinor - r.paidMinor), r.currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusTag status={r.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices & Financial Records"
        subtitle="Decimal-safe multi-currency invoicing, tax/discount computation, and verified payment ledgers"
        breadcrumbs={[{ label: 'Finance', to: '/' }, { label: 'Invoices & Payments' }]}
        actions={
          hasPermission(actor.role, 'invoices:create') && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Create Invoice
            </button>
          )
        }
      />

      <DataTable
        rows={filtered}
        columns={columns}
        getRowKey={(r) => r.id}
        onRowClick={(r) => navigate(`/invoices/${r.id}`)}
        searchPlaceholder="Search invoice number..."
        searchFilter={(r, q) =>
          r.invoiceNumber.toLowerCase().includes(q) ||
          (customerMap.get(r.customerId) ?? '').toLowerCase().includes(q)
        }
        toolbarRight={
          <select
            aria-label="Filter by invoice status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as InvoiceStatus | 'all')}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Statuses</option>
            {['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled'].map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        }
      />

      {/* Payment Ledger History */}
      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Recorded Payment Ledger ({payments.length})</h2>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5">Payment Ref</th>
              <th className="px-4 py-2.5">Method</th>
              <th className="px-4 py-2.5">Recorded By</th>
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2.5 font-mono font-semibold">{p.paymentReference}</td>
                <td className="px-4 py-2.5 capitalize">{p.method.replace(/_/g, ' ')}</td>
                <td className="px-4 py-2.5">{p.recordedBy}</td>
                <td className="px-4 py-2.5 font-mono">{formatDateOnly(p.paidAt, settings?.timezone)}</td>
                <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatMoney(p.amountMinor, p.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Freight Invoice" maxWidthClass="max-w-3xl">
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium">Customer *</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Associated Shipment</label>
              <select
                value={shipmentId}
                onChange={(e) => setShipmentId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">General Account Invoice</option>
                {shipments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.reference} — {s.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Payment Due Date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Line Items</span>
              <button
                type="button"
                onClick={() =>
                  setLineItems((prev) => [
                    ...prev,
                    { id: generateId(), description: 'Port & Customs Clearance', quantity: 1, unitPriceMajor: 250 },
                  ])
                }
                className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
              >
                + Add Line Item
              </button>
            </div>
            {lineItems.map((li, idx) => (
              <div key={li.id} className="grid grid-cols-12 items-center gap-2">
                <input
                  type="text"
                  required
                  value={li.description}
                  onChange={(e) =>
                    setLineItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                    )
                  }
                  className="col-span-6 rounded border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  min="1"
                  required
                  value={li.quantity}
                  onChange={(e) =>
                    setLineItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x))
                    )
                  }
                  className="col-span-2 rounded border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={li.unitPriceMajor}
                  onChange={(e) =>
                    setLineItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, unitPriceMajor: Number(e.target.value) || 0 } : x))
                    )
                  }
                  className="col-span-3 rounded border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={lineItems.length <= 1}
                  onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium">Additional Fees</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={additionalFeesMajor}
                onChange={(e) => setAdditionalFeesMajor(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Tax Rate (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Discount</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={discountMajor}
                onChange={(e) => setDiscountMajor(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-950">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={issueImmediately}
                onChange={(e) => setIssueImmediately(e.target.checked)}
              />
              Issue invoice immediately (uncheck to save as Draft)
            </label>
            <div className="text-right font-mono">
              <span className="text-slate-500">Tax: {formatMoney(previewTotals.taxMinor, currency)} · </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Total: {formatMoney(previewTotals.totalMinor, currency)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Create Invoice
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
