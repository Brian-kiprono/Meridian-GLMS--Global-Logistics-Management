import { describe, expect, it } from 'vitest';
import { hasPermission } from '../../src/config/permissions';
import { splitAntimeridianPath, WORLD_LAND_GEOJSON } from '../../src/data/geo/worldLandGeoJson';
import {
  calculateSampleFreightCostMinor,
  computeOperationalAlerts,
  validateContainerCapacity,
  validateDocumentUpload,
  validatePaymentAmount,
  validateStatusTransition,
  validateWarehouseMovement,
} from '../../src/services/validation/businessRules';
import { Container, Invoice, Warehouse } from '../../src/types/domain';
import { sanitizeFileName } from '../../src/utils/format';
import { calculateInvoiceTotals, formatMoney, fromMinorUnits, toMinorUnits } from '../../src/utils/money';

describe('GeoJSON antimeridian splitting & world map geometry', () => {
  it('splits trans-Pacific paths cleanly across +/-180 instead of drawing backwards across Eurasia', () => {
    const segments = splitAntimeridianPath([
      [139.65, 35.4437], // Yokohama
      [-158.0, 41.0], // North Pacific
      [-118.262, 33.7288], // Los Angeles
    ]);
    expect(segments).toHaveLength(2);
    expect(segments[0][0]).toEqual([139.65, 35.4437]);
    expect(segments[0][1][0]).toBe(180);
    expect(segments[1][0][0]).toBe(-180);
    expect(segments[1][2]).toEqual([-118.262, 33.7288]);
  });

  it('provides closed GeoJSON continent polygons for offline-safe map rendering', () => {
    expect(WORLD_LAND_GEOJSON.features.length).toBeGreaterThanOrEqual(10);
    for (const f of WORLD_LAND_GEOJSON.features) {
      const ring = f.geometry.coordinates[0];
      expect(ring[0]).toEqual(ring[ring.length - 1]);
    }
  });
});

describe('Monetary precision & invoice calculations', () => {
  it('converts major amounts to integer minor units safely across decimal and zero-decimal currencies', () => {
    expect(toMinorUnits(19.99, 'USD')).toBe(1999);
    expect(toMinorUnits(1250, 'JPY')).toBe(1250);
    expect(fromMinorUnits(1999, 'USD')).toBe(19.99);
    expect(formatMoney(1999, 'USD')).toBe('$19.99');
    expect(formatMoney(1250, 'JPY')).toBe('¥1,250');
  });

  it('computes invoice subtotal, discount clamping, basis-point tax, and grand total without float drift', () => {
    const totals = calculateInvoiceTotals({
      lineItems: [
        { quantity: 2, unitPriceMinor: 45025 },
        { quantity: 1, unitPriceMinor: 10000 },
      ],
      freightChargeMinor: 150000,
      additionalFeesMinor: 25000,
      taxRateBasisPoints: 1000, // 10%
      discountMinor: 5000,
    });
    expect(totals.subtotalMinor).toBe(275050);
    // Taxable base = 275050 - 5000 = 270050 -> 10% = 27005 -> total = 297055
    expect(totals.taxMinor).toBe(27005);
    expect(totals.totalMinor).toBe(297055);
  });
});

describe('Shipment status lifecycle rules', () => {
  it('permits valid operational workflow transitions and blocks invalid jumps', () => {
    expect(validateStatusTransition('draft', 'booked').valid).toBe(true);
    expect(validateStatusTransition('in_transit', 'at_port').valid).toBe(true);
    expect(validateStatusTransition('delivered', 'in_transit').valid).toBe(false);
    expect(validateStatusTransition('cancelled', 'booked').valid).toBe(false);
  });
});

describe('Container capacity enforcement', () => {
  const baseContainer: Container = {
    id: 'cnt-1',
    containerNumber: 'MRDU4012345',
    type: '40ft_standard',
    maxWeightKg: 28000,
    maxVolumeCbm: 67.5,
    currentWeightKg: 20000,
    currentVolumeCbm: 50,
    currentLocation: 'Rotterdam',
    availability: 'in_use',
    loadingStatus: 'partial',
    inspectionStatus: 'passed',
    lastInspectedAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-01-10T00:00:00.000Z',
  };

  it('allows cargo within remaining weight and volume bounds', () => {
    expect(validateContainerCapacity(baseContainer, 5000, 10).valid).toBe(true);
  });

  it('rejects cargo exceeding container weight or volume capacity', () => {
    expect(validateContainerCapacity(baseContainer, 9000, 5).valid).toBe(false);
    expect(validateContainerCapacity(baseContainer, 1000, 20).valid).toBe(false);
  });

  it('blocks loading flagged or under-maintenance containers', () => {
    expect(validateContainerCapacity({ ...baseContainer, inspectionStatus: 'flagged' }, 100, 1).valid).toBe(false);
    expect(validateContainerCapacity({ ...baseContainer, availability: 'maintenance' }, 100, 1).valid).toBe(false);
  });
});

describe('Warehouse stock movement guards', () => {
  const warehouse: Warehouse = {
    id: 'wh-1',
    code: 'WH-RTM',
    name: 'Rotterdam Hub',
    city: 'Rotterdam',
    countryCode: 'NL',
    address: 'Maasvlakte',
    lat: 51.9,
    lng: 4.1,
    totalCapacityCbm: 1000,
    occupiedCapacityCbm: 900,
    storageZones: ['A1'],
    managerName: 'Ops Lead',
    status: 'active',
    updatedAt: '2026-01-10T00:00:00.000Z',
  };

  it('prevents receiving cargo beyond total warehouse capacity', () => {
    expect(
      validateWarehouseMovement({
        warehouse,
        movementType: 'receive',
        currentCargoQuantity: 10,
        deltaQuantity: 5,
        deltaVolumeCbm: 150,
      }).valid
    ).toBe(false);
  });

  it('prevents dispatching more units than available stock', () => {
    expect(
      validateWarehouseMovement({
        warehouse,
        movementType: 'dispatch',
        currentCargoQuantity: 10,
        deltaQuantity: 12,
        deltaVolumeCbm: 20,
      }).valid
    ).toBe(false);
  });
});

describe('Payment validation & document security checks', () => {
  const invoice: Invoice = {
    id: 'inv-1',
    invoiceNumber: 'INV-2026-0001',
    customerId: 'cust-1',
    currency: 'USD',
    lineItems: [],
    freightChargeMinor: 100000,
    additionalFeesMinor: 0,
    taxRateBasisPoints: 0,
    discountMinor: 0,
    subtotalMinor: 100000,
    taxMinor: 0,
    totalMinor: 100000,
    paidMinor: 40000,
    status: 'partially_paid',
    issuedAt: '2026-01-10T00:00:00.000Z',
    dueAt: '2026-02-10T00:00:00.000Z',
    updatedAt: '2026-01-10T00:00:00.000Z',
  };

  it('rejects overpayments and non-positive or draft invoice payments', () => {
    expect(validatePaymentAmount(invoice, 60000).valid).toBe(true);
    expect(validatePaymentAmount(invoice, 60001).valid).toBe(false);
    expect(validatePaymentAmount(invoice, 0).valid).toBe(false);
    expect(validatePaymentAmount({ ...invoice, status: 'draft' }, 1000).valid).toBe(false);
  });

  it('sanitizes filenames and blocks disallowed executable extensions or oversized files', () => {
    expect(sanitizeFileName('../../evil/payload<script>.exe')).toBe('payload_script_.exe');
    const badFile = new File(['alert(1)'], 'script.js', { type: 'application/javascript' });
    expect(validateDocumentUpload(badFile).valid).toBe(false);

    const validPdf = new File(['%PDF-1.4 demo'], 'bill_of_lading.pdf', { type: 'application/pdf' });
    expect(validateDocumentUpload(validPdf).valid).toBe(true);
  });
});

describe('RBAC permissions, freight sample calculation, and operational alerts', () => {
  it('enforces granular role permissions correctly', () => {
    expect(hasPermission('finance_officer', 'invoices:record_payment')).toBe(true);
    expect(hasPermission('finance_officer', 'shipments:delete')).toBe(false);
    expect(hasPermission('fleet_manager', 'fleet:view_driver_pii')).toBe(true);
    expect(hasPermission('viewer', 'fleet:view_driver_pii')).toBe(false);
  });

  it('computes sample freight estimates and alerts deterministically', () => {
    expect(calculateSampleFreightCostMinor('air', 100, 1)).toBeGreaterThan(
      calculateSampleFreightCostMinor('ocean', 100, 1)
    );

    const alerts = computeOperationalAlerts({
      shipments: [],
      containers: [
        {
          id: 'cnt-alert',
          containerNumber: 'MRDU9999999',
          type: '20ft_standard',
          maxWeightKg: 28000,
          maxVolumeCbm: 33,
          currentWeightKg: 26000,
          currentVolumeCbm: 15,
          currentLocation: 'Singapore',
          availability: 'in_use',
          loadingStatus: 'full',
          inspectionStatus: 'passed',
          lastInspectedAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      warehouses: [],
      deliveries: [],
      invoices: [],
      documents: [],
      vehicles: [],
    });

    expect(alerts.some((a) => a.category === 'container')).toBe(true);
  });
});

describe('Dexie IndexedDB index coverage', () => {
  it('indexes every keyPath queried via orderBy or where across repositories and store', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();
    const dbSrc = fs.readFileSync(path.join(root, 'src/infrastructure/local/db.ts'), 'utf8');
    const repoSrc = fs.readFileSync(path.join(root, 'src/infrastructure/local/localRepositories.ts'), 'utf8');
    const storeSrc = fs.readFileSync(path.join(root, 'src/stores/appStore.ts'), 'utf8');

    // Collect merged indexes per store across version(1) and version(2)
    const indexes = new Map<string, Set<string>>();
    const storeLineRegex = /^\s*([a-zA-Z]+):\s*'([^']+)'/gm;
    let m: RegExpExecArray | null;
    while ((m = storeLineRegex.exec(dbSrc)) !== null) {
      const [, table, cols] = m;
      indexes.set(
        table,
        new Set(cols.split(',').map((c) => c.trim().replace(/^[&*+]+/, '')))
      );
    }

    const queryRegex = /localDb\.([a-zA-Z]+)\.(?:orderBy|where)\('([^']+)'\)/g;
    for (const src of [repoSrc, storeSrc]) {
      while ((m = queryRegex.exec(src)) !== null) {
        const [, table, keyPath] = m;
        const tableIndexes = indexes.get(table);
        expect(tableIndexes, `Missing store ${table} in db.ts`).toBeDefined();
        expect(
          tableIndexes?.has(keyPath),
          `KeyPath "${keyPath}" on object store "${table}" is not indexed in db.ts`
        ).toBe(true);
      }
    }
  });
});
