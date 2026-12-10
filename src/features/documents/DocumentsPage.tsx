import { Archive, Download, FileText, Lock, Shield, Upload } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { ColumnDef, DataTable } from '../../components/tables/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusTag } from '../../components/ui/StatusTag';
import { DOCUMENT_CATEGORY_LABELS, FILE_UPLOAD_CONSTRAINTS } from '../../config/logistics';
import { hasPermission } from '../../config/permissions';
import { services } from '../../infrastructure/serviceContainer';
import { useAppStore } from '../../stores/appStore';
import { Customer, DocumentCategory, LogisticsDocument, Shipment } from '../../types/domain';
import { formatDateTime, formatFileSize } from '../../utils/format';

export const DocumentsPage: React.FC = () => {
  const { actor, settings, dataVersion, addToast, bumpDataVersion } = useAppStore();
  const [docs, setDocs] = useState<LogisticsDocument[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [catFilter, setCatFilter] = useState<DocumentCategory | 'all'>('all');
  const [uploadOpen, setUploadOpen] = useState(false);

  // Upload state
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('bill_of_lading');
  const [shipmentId, setShipmentId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [isConfidential, setIsConfidential] = useState(false);

  useEffect(() => {
    (async () => {
      const [d, s, c] = await Promise.all([
        services.documents.list(false),
        services.shipments.list(false),
        services.customers.list(),
      ]);
      const scopedShp =
        actor.role === 'customer' && actor.customerId
          ? s.filter((item) => item.customerId === actor.customerId)
          : s;
      const allowedShipIds = new Set(scopedShp.map((item) => item.id));
      const scopedDocs =
        actor.role === 'customer' && actor.customerId
          ? d.filter(
              (doc) =>
                !doc.isConfidential &&
                (doc.customerId === actor.customerId || (doc.shipmentId ? allowedShipIds.has(doc.shipmentId) : false))
            )
          : d;
      setDocs(scopedDocs);
      setShipments(scopedShp);
      setCustomers(c);
    })();
  }, [actor.role, actor.customerId, dataVersion]);

  const filtered = useMemo(
    () => (catFilter === 'all' ? docs : docs.filter((d) => d.category === catFilter)),
    [docs, catFilter]
  );

  const shipmentMap = useMemo(() => new Map(shipments.map((s) => [s.id, s.reference])), [shipments]);
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    try {
      const doc = await services.documents.upload(
        {
          file,
          title: title.trim() || file.name,
          category,
          shipmentId: shipmentId || undefined,
          customerId: customerId || undefined,
          isConfidential,
        },
        actor
      );
      bumpDataVersion();
      setUploadOpen(false);
      setFile(null);
      setTitle('');
      addToast({ type: 'success', title: `Uploaded ${doc.documentReference}` });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'File upload rejected',
        detail: err instanceof Error ? err.message : 'Security validation failed',
      });
    }
  };

  const handleDownload = async (doc: LogisticsDocument) => {
    try {
      const { blob, fileName } = await services.documents.download(doc.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ type: 'error', title: 'Download failed', detail: err instanceof Error ? err.message : 'Error' });
    }
  };

  const columns: ColumnDef<LogisticsDocument>[] = [
    {
      key: 'ref',
      header: 'Document Ref',
      sortValue: (r) => r.documentReference,
      render: (r) => (
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-slate-400 shrink-0" />
          <div>
            <p className="font-mono text-xs font-semibold">{r.documentReference}</p>
            <p className="text-[11px] text-slate-500">{DOCUMENT_CATEGORY_LABELS[r.category]}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Title & File',
      render: (r) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium">{r.title}</span>
            {r.isConfidential && <Lock className="h-3.5 w-3.5 text-amber-600" aria-label="Confidential" />}
          </div>
          <p className="font-mono text-[11px] text-slate-500">
            {r.fileName} · {formatFileSize(r.sizeBytes)}
          </p>
        </div>
      ),
    },
    {
      key: 'links',
      header: 'Associations',
      hideOnMobile: true,
      render: (r) => (
        <div className="text-xs text-slate-600 dark:text-slate-300">
          {r.shipmentId ? `Shipment ${shipmentMap.get(r.shipmentId) ?? r.shipmentId}` : '—'}
          {r.customerId ? ` · ${customerMap.get(r.customerId) ?? ''}` : ''}
        </div>
      ),
    },
    {
      key: 'uploaded',
      header: 'Uploaded',
      hideOnMobile: true,
      render: (r) => (
        <div className="text-xs">
          <p>{r.uploadedBy}</p>
          <p className="font-mono text-[11px] text-slate-500">{formatDateTime(r.uploadedAt, settings?.timezone)}</p>
        </div>
      ),
    },
    {
      key: 'storage',
      header: 'Storage',
      hideOnMobile: true,
      render: (r) => (
        <StatusTag
          status={r.storageBackend === 'firebase_storage' ? 'active' : 'info'}
          label={r.storageBackend === 'firebase_storage' ? 'Cloud Storage' : 'Local IndexedDB'}
        />
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          {hasPermission(actor.role, 'documents:download') && (
            <button
              type="button"
              onClick={() => handleDownload(r)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          )}
          {hasPermission(actor.role, 'documents:archive') && (
            <button
              type="button"
              onClick={async () => {
                await services.documents.archive(r.id, actor);
                bumpDataVersion();
                addToast({ type: 'info', title: `Archived ${r.documentReference}` });
              }}
              aria-label={`Archive ${r.documentReference}`}
              className="rounded p-1.5 text-slate-400 hover:text-red-600"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Trade & Customs Document Vault"
        subtitle="Manage Bills of Lading, Air Waybills, Customs Declarations, Commercial Invoices, and Proof of Delivery"
        breadcrumbs={[{ label: 'Resources', to: '/' }, { label: 'Documents' }]}
        actions={
          hasPermission(actor.role, 'documents:upload') && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2540] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#113457]"
            >
              <Upload className="h-4 w-4" />
              Upload Document
            </button>
          )
        }
      />

      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <p>
          <strong>Storage Security Notice:</strong> In Local Demo Mode, uploaded documents are stored in browser-local
          IndexedDB (not shared across users). Allowed formats:{' '}
          {FILE_UPLOAD_CONSTRAINTS.allowedExtensions.join(', ')} (max 10 MB). Configure Firebase Storage for
          multi-user authenticated document sharing.
        </p>
      </div>

      <DataTable
        rows={filtered}
        columns={columns}
        getRowKey={(r) => r.id}
        searchPlaceholder="Search document reference, title, or filename..."
        searchFilter={(r, q) =>
          r.documentReference.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.fileName.toLowerCase().includes(q)
        }
        toolbarRight={
          <select
            aria-label="Filter by document category"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as DocumentCategory | 'all')}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Categories</option>
            {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        }
      />

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Trade Document">
        <form onSubmit={handleUpload} className="space-y-3">
          <div>
            <label className="block text-xs font-medium">Document Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium">Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Commercial Invoice #9012"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium">Link to Shipment</label>
              <select
                value={shipmentId}
                onChange={(e) => setShipmentId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">None</option>
                {shipments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.reference}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Link to Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">None</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium">Select File (Max 10 MB) *</label>
            <input
              type="file"
              required
              accept={FILE_UPLOAD_CONSTRAINTS.allowedExtensions.join(',')}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium"
            />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={isConfidential}
              onChange={(e) => setIsConfidential(e.target.checked)}
            />
            Mark as confidential customs/financial document
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white">
              Validate & Store Document
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
