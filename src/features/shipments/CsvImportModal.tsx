import { AlertCircle, CheckCircle2, Download, Upload } from 'lucide-react';
import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { GLOBAL_HUBS } from '../../config/logistics';
import { services } from '../../infrastructure/serviceContainer';
import { csvShipmentImportRowSchema } from '../../services/validation/schemas';
import { useAppStore } from '../../stores/appStore';
import { Customer, Shipment } from '../../types/domain';
import { downloadCsv } from '../../utils/format';
import { toMinorUnits } from '../../utils/money';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  existingShipments: Shipment[];
  customers: Customer[];
}

interface ParsedRow {
  rowIndex: number;
  raw: Record<string, string>;
  valid: boolean;
  duplicate: boolean;
  error?: string;
}

const TARGET_FIELDS = [
  { key: 'title', label: 'Shipment Title *' },
  { key: 'customerName', label: 'Customer Name *' },
  { key: 'originCity', label: 'Origin City *' },
  { key: 'destinationCity', label: 'Destination City *' },
  { key: 'transportMode', label: 'Transport Mode (ocean/air/road/rail/multimodal) *' },
  { key: 'cargoDescription', label: 'Cargo Description *' },
  { key: 'cargoWeightKg', label: 'Weight (kg) *' },
  { key: 'cargoVolumeCbm', label: 'Volume (m³) *' },
  { key: 'packageCount', label: 'Packages *' },
  { key: 'currency', label: 'Currency (USD/EUR/...) *' },
  { key: 'shippingCostMajor', label: 'Shipping Cost *' },
] as const;

function parseCsvText(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };

  const splitLine = (line: string) => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).map(splitLine);
  return { headers, rows };
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  open,
  onClose,
  existingShipments,
  customers,
}) => {
  const { actor, addToast, bumpDataVersion } = useAppStore();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 2 * 1024 * 1024) {
      setFileError('Please select a valid .csv file under 2 MB.');
      return;
    }
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setFileError('CSV file appears empty or missing data rows.');
      return;
    }
    setHeaders(parsed.headers);
    setRawRows(parsed.rows);

    const autoMap: Record<string, string> = {};
    for (const tf of TARGET_FIELDS) {
      const match = parsed.headers.find(
        (h) => h.toLowerCase().replace(/[^a-z]/g, '') === tf.key.toLowerCase()
      );
      if (match) autoMap[tf.key] = match;
    }
    setMapping(autoMap);
  };

  const previewRows: ParsedRow[] = rawRows.slice(0, 50).map((row, idx) => {
    const mappedObj: Record<string, string> = {};
    for (const tf of TARGET_FIELDS) {
      const headerName = mapping[tf.key];
      const colIdx = headers.indexOf(headerName);
      mappedObj[tf.key] = colIdx >= 0 ? row[colIdx] ?? '' : '';
    }

    const candidate = {
      title: mappedObj.title,
      customerName: mappedObj.customerName,
      originCity: mappedObj.originCity,
      destinationCity: mappedObj.destinationCity,
      transportMode: mappedObj.transportMode.toLowerCase(),
      cargoDescription: mappedObj.cargoDescription,
      cargoWeightKg: Number(mappedObj.cargoWeightKg),
      cargoVolumeCbm: Number(mappedObj.cargoVolumeCbm),
      packageCount: Number(mappedObj.packageCount),
      currency: mappedObj.currency.toUpperCase(),
      shippingCostMajor: Number(mappedObj.shippingCostMajor),
    };

    const result = csvShipmentImportRowSchema.safeParse(candidate);
    const duplicate = existingShipments.some(
      (s) => s.title.toLowerCase() === mappedObj.title.toLowerCase()
    );

    return {
      rowIndex: idx + 2,
      raw: mappedObj,
      valid: result.success && !duplicate,
      duplicate,
      error: duplicate
        ? 'Duplicate shipment title already exists'
        : result.success
          ? undefined
          : result.error.issues[0]?.message ?? 'Invalid row',
    };
  });

  const validCount = previewRows.filter((r) => r.valid).length;
  const errorCount = previewRows.length - validCount;

  const handleConfirmImport = async () => {
    const validRows = previewRows.filter((r) => r.valid);
    if (validRows.length === 0) return;

    setImporting(true);
    try {
      let createdCount = 0;
      for (const item of validRows) {
        const cust =
          customers.find((c) => c.name.toLowerCase().includes(item.raw.customerName.toLowerCase())) ??
          customers[0];
        const originHub =
          GLOBAL_HUBS.find((h) => h.city.toLowerCase() === item.raw.originCity.toLowerCase()) ??
          GLOBAL_HUBS[0];
        const destHub =
          GLOBAL_HUBS.find((h) => h.city.toLowerCase() === item.raw.destinationCity.toLowerCase()) ??
          GLOBAL_HUBS[1];
        const curr = item.raw.currency.toUpperCase() as Shipment['currency'];

        await services.shipments.create(
          {
            title: item.raw.title,
            customerId: cust.id,
            senderName: cust.name,
            senderAddress: originHub.name,
            recipientName: cust.name,
            recipientAddress: destHub.name,
            origin: originHub,
            destination: destHub,
            shipmentType: originHub.countryCode === destHub.countryCode ? 'domestic' : 'import',
            transportMode: item.raw.transportMode.toLowerCase() as Shipment['transportMode'],
            cargoDescription: item.raw.cargoDescription,
            cargoWeightKg: Number(item.raw.cargoWeightKg),
            cargoVolumeCbm: Number(item.raw.cargoVolumeCbm),
            packageCount: Number(item.raw.packageCount),
            expectedDeparture: new Date().toISOString(),
            expectedArrival: new Date(Date.now() + 14 * 86400000).toISOString(),
            shippingCostMinor: toMinorUnits(Number(item.raw.shippingCostMajor), curr),
            currency: curr,
            priority: 'standard',
          },
          actor
        );
        createdCount += 1;
      }

      bumpDataVersion();
      addToast({
        type: 'success',
        title: `Imported ${createdCount} shipments`,
        detail: errorCount > 0 ? `${errorCount} invalid or duplicate rows skipped` : undefined,
      });
      onClose();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Import failed',
        detail: err instanceof Error ? err.message : 'Unable to import CSV rows',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Shipments from CSV"
      subtitle="Validate schema, map columns, detect duplicates, and preview before importing"
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#0A2540] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#113457]">
              <Upload className="h-3.5 w-3.5" />
              Select CSV File
              <input type="file" accept=".csv" onChange={handleFileChange} className="sr-only" />
            </label>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'meridian_shipment_import_template.csv',
                  TARGET_FIELDS.map((f) => f.key),
                  [
                    [
                      'Turbine Bearings Batch 04',
                      'Nordic Precision Robotics AB',
                      'Shanghai',
                      'Rotterdam',
                      'ocean',
                      'Precision steel roller bearings',
                      '4800',
                      '14.5',
                      '16',
                      'USD',
                      '3950',
                    ],
                  ]
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <Download className="h-3.5 w-3.5" />
              Download Template CSV
            </button>
          </div>
          {rawRows.length > 0 && (
            <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
              {validCount} valid · {errorCount} errors/duplicates
            </span>
          )}
        </div>

        {fileError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {fileError}
          </div>
        )}

        {headers.length > 0 && (
          <>
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                1. Column Mapping
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {TARGET_FIELDS.map((tf) => (
                  <label key={tf.key} className="text-xs text-slate-600 dark:text-slate-400">
                    <span className="block truncate font-medium">{tf.label}</span>
                    <select
                      value={mapping[tf.key] ?? ''}
                      onChange={(e) => setMapping((m) => ({ ...m, [tf.key]: e.target.value }))}
                      className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">-- Unmapped --</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                2. Validation Preview
              </h3>
              <div className="max-h-56 overflow-auto rounded border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Route</th>
                      <th className="px-3 py-2">Mode</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {previewRows.map((pr) => (
                      <tr key={pr.rowIndex}>
                        <td className="px-3 py-2 font-mono">{pr.rowIndex}</td>
                        <td className="px-3 py-2">{pr.raw.title || '—'}</td>
                        <td className="px-3 py-2">
                          {pr.raw.originCity} → {pr.raw.destinationCity}
                        </td>
                        <td className="px-3 py-2">{pr.raw.transportMode}</td>
                        <td className="px-3 py-2">
                          {pr.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                              <AlertCircle className="h-3.5 w-3.5" /> {pr.error}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={validCount === 0 || importing}
            onClick={handleConfirmImport}
            className="rounded-md bg-[#0A2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#113457] disabled:opacity-50"
          >
            {importing ? 'Importing...' : `Import ${validCount} Valid Shipments`}
          </button>
        </div>
      </div>
    </Modal>
  );
};
