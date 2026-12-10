import { Check, Plus, ShieldCheck, UserCheck, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { hasPermission, PERMISSION_GROUPS, ROLE_DEFINITIONS } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Customer, RoleId, UserAccount } from '../../types/domain';
import { formatDateTime } from '../../utils/format';

const ROLE_IDS = Object.keys(ROLE_DEFINITIONS) as RoleId[];

export const UsersPage: React.FC = () => {
  const { actor, settings, switchDemoUser, bumpDataVersion, addToast, dataVersion } = useAppStore();
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'directory' | 'matrix'>('directory');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RoleId>('logistics_officer');
  const [department, setDepartment] = useState('Global Operations');
  const [customerId, setCustomerId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canManage = hasPermission(actor.role, 'users:manage');
  const tz = settings?.timezone ?? 'UTC';

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([services.users.list(), services.customers.list()])
      .then(([uList, cList]) => {
        if (!active) return;
        setUsers(uList);
        setCustomers(cList);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataVersion]);

  const handleRoleChange = async (userId: string, nextRole: RoleId) => {
    try {
      await services.users.updateRole(userId, nextRole, actor);
      bumpDataVersion();
      addToast({
        type: 'success',
        title: 'User role updated',
        detail: `Assigned ${ROLE_DEFINITIONS[nextRole].label}`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Role update failed',
        detail: err instanceof Error ? err.message : 'Unable to update role',
      });
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !email.trim()) {
      setFormError('Full name and work email are required.');
      return;
    }
    if (role === 'customer' && !customerId) {
      setFormError('Select a linked customer account for Customer Portal users.');
      return;
    }

    setSubmitting(true);
    try {
      await services.users.create(
        {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
          department: department.trim() || 'Operations',
          status: 'active',
          customerId: role === 'customer' ? customerId : undefined,
        },
        actor
      );
      setModalOpen(false);
      setName('');
      setEmail('');
      setCustomerId('');
      bumpDataVersion();
      addToast({ type: 'success', title: 'User provisioned', detail: `${name.trim()} added to workspace directory.` });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create user.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: ColumnDef<UserAccount>[] = [
    {
      key: 'name',
      header: 'User',
      sortValue: (u) => u.name,
      render: (u) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {u.name}
            {u.id === actor.id && (
              <span className="ml-2 font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                (Current)
              </span>
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      hideOnMobile: true,
      sortValue: (u) => u.department,
      render: (u) => <span className="text-xs text-slate-700 dark:text-slate-300">{u.department}</span>,
    },
    {
      key: 'role',
      header: 'Assigned Role',
      sortValue: (u) => u.role,
      render: (u) =>
        canManage ? (
          <select
            aria-label={`Role for ${u.name}`}
            value={u.role}
            onChange={(e) => void handleRoleChange(u.id, e.target.value as RoleId)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            {ROLE_IDS.map((r) => (
              <option key={r} value={r}>
                {ROLE_DEFINITIONS[r].label}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {ROLE_DEFINITIONS[u.role]?.label ?? u.role}
          </span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => <StatusTag status={u.status} />,
    },
    {
      key: 'lastActive',
      header: 'Last Active',
      hideOnMobile: true,
      sortValue: (u) => u.lastActiveAt,
      render: (u) => (
        <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
          {formatDateTime(u.lastActiveAt, tz)}
        </span>
      ),
    },
    {
      key: 'preview',
      header: 'Session',
      align: 'right',
      render: (u) => (
        <button
          type="button"
          disabled={u.id === actor.id}
          onClick={() => switchDemoUser(u.id)}
          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <UserCheck className="h-3.5 w-3.5" />
          Preview Role
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Role Access Control"
        subtitle="Manage enterprise user accounts, inspect granular RBAC permissions across 10 logistics roles, and preview role-scoped views."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Users & Roles' }]}
        actions={
          canManage && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Plus className="h-4 w-4" />
              Add User
            </button>
          )
        }
      />

      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === 'directory'
              ? 'border-[#0A2540] text-[#0A2540] dark:border-sky-400 dark:text-sky-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          User Directory ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('matrix')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === 'matrix'
              ? 'border-[#0A2540] text-[#0A2540] dark:border-sky-400 dark:text-sky-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          RBAC Permission Matrix (10 Roles)
        </button>
      </div>

      {activeTab === 'directory' ? (
        <DataTable
          rows={users}
          columns={columns}
          getRowKey={(u) => u.id}
          loading={loading}
          searchPlaceholder="Search users by name, email, department, or role..."
          searchFilter={(u, q) =>
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.department.toLowerCase().includes(q) ||
            u.role.toLowerCase().includes(q)
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                <th className="sticky left-0 z-10 min-w-[220px] bg-slate-50 px-4 py-3 font-semibold text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                  Capability / Permission
                </th>
                {ROLE_IDS.map((r) => (
                  <th
                    key={r}
                    className={`min-w-[110px] px-3 py-3 text-center font-semibold ${
                      actor.role === r
                        ? 'bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                    title={ROLE_DEFINITIONS[r].description}
                  >
                    {ROLE_DEFINITIONS[r].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {PERMISSION_GROUPS.map((grp) => (
                <React.Fragment key={grp.group}>
                  <tr className="bg-slate-50/70 dark:bg-slate-950/40">
                    <td
                      colSpan={ROLE_IDS.length + 1}
                      className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      {grp.group}
                    </td>
                  </tr>
                  {grp.items.map((perm) => (
                    <tr key={perm.key} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="sticky left-0 bg-white px-4 py-2.5 font-medium text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        <div>{perm.label}</div>
                        <div className="font-mono text-[10px] text-slate-400">{perm.key}</div>
                      </td>
                      {ROLE_IDS.map((r) => {
                        const allowed = hasPermission(r, perm.key);
                        return (
                          <td
                            key={r}
                            className={`px-3 py-2.5 text-center ${
                              actor.role === r ? 'bg-sky-50/40 dark:bg-sky-950/20' : ''
                            }`}
                          >
                            {allowed ? (
                              <span
                                className="inline-flex h-5 w-5 items-center justify-center rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                title="Permitted"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </span>
                            ) : (
                              <span className="text-slate-300 dark:text-slate-700">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Provision Workspace User" maxWidthClass="max-w-lg">
        <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-4">
          {formError && (
            <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {formError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Full Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Henrik Lindqvist"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Work Email *</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="henrik.lindqvist@meridian-glms.example"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Role *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as RoleId)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {ROLE_IDS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_DEFINITIONS[r].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          {role === 'customer' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Linked Customer Account *
              </label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.customerReference})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#113457] disabled:opacity-50"
            >
              {submitting ? 'Provisioning...' : 'Provision User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
