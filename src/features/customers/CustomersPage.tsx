import { Plus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { COUNTRIES } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { customerSchema } from '../../services/validation/schemas';
import { useAppStore } from '../../stores/appStore';
import { Customer, CustomerType } from '../../types/domain';

export const CustomersPage: React.FC = () => {
  const navigate = useNavigate();
  const { actor, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<CustomerType>('corporate');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [countryCode, setCountryCode] = useState('NL');
  const [taxId, setTaxId] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      const list = await services.customers.list();
      setCustomers(
        actor.role === 'customer' && actor.customerId
          ? list.filter((c) => c.id === actor.customerId)
          : list
      );
      setLoading(false);
    })();
  }, [actor.role, actor.customerId, dataVersion]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = customerSchema.safeParse({
      name: name.trim(),
      type,
      contactName: contactName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      address: address.trim(),
      countryCode,
      taxId: taxId.trim() || undefined,
      accountStatus: 'active',
      notes: notes.trim() || undefined,
    });
    if (!parsed.success) {
      addToast({ type: 'error', title: 'Validation error', detail: parsed.error.issues[0]?.message });
      return;
    }

    try {
      const created = await services.customers.create(parsed.data, actor);
      bumpDataVersion();
      setModalOpen(false);
      setName('');
      setContactName('');
      setEmail('');
      setPhone('');
      setAddress('');
      addToast({ type: 'success', title: `Customer ${created.customerReference} created` });
    } catch (err) {
      addToast({ type: 'error', title: 'Error', detail: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const columns: ColumnDef<Customer>[] = [
    {
      key: 'ref',
      header: 'Reference',
      sortValue: (r) => r.customerReference,
      render: (r) => (
        <Link
          to={`/customers/${r.id}`}
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400"
        >
          {r.customerReference}
        </Link>
      ),
    },
    {
      key: 'name',
      header: 'Organization / Name',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{r.name}</p>
          <p className="text-[11px] capitalize text-slate-500">
            {r.type} · {r.countryCode}
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Primary Contact',
      hideOnMobile: true,
      render: (r) => (
        <div className="text-xs">
          <p>{r.contactName}</p>
          <p className="font-mono text-[11px] text-slate-500">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      hideOnMobile: true,
      render: (r) => <span className="font-mono text-xs">{r.phone}</span>,
    },
    {
      key: 'status',
      header: 'Account Status',
      render: (r) => <StatusTag status={r.accountStatus} />,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers & Trade Partners"
        subtitle="Manage importers, exporters, corporate accounts, and associated operational history"
        breadcrumbs={[{ label: 'Resources', to: '/' }, { label: 'Customers' }]}
        actions={
          hasPermission(actor.role, 'customers:manage') && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              New Customer
            </button>
          )
        }
      />

      <DataTable
        rows={customers}
        columns={columns}
        getRowKey={(r) => r.id}
        loading={loading}
        onRowClick={(r) => navigate(`/customers/${r.id}`)}
        searchPlaceholder="Search customer name, reference, email, or country..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.customerReference.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.countryCode.toLowerCase().includes(q)
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Customer Account">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium">Organization or Individual Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Customer Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as CustomerType)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="corporate">Corporate</option>
                <option value="importer">Importer</option>
                <option value="exporter">Exporter</option>
                <option value="partner">Business Partner</option>
                <option value="individual">Individual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Country *</label>
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Primary Contact Name *</label>
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Phone (with country code) *</label>
              <input
                type="text"
                required
                placeholder="+31 10 555 0199"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">VAT / Tax ID</label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium">Business Address *</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium">Operational Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Save Customer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
