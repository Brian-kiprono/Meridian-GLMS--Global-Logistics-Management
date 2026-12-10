import {
  ALLOWED_SHIPMENT_TRANSITIONS,
  CONTAINER_ALERT_UTILIZATION_THRESHOLD,
  EXPIRY_ALERT_DAYS,
  FILE_UPLOAD_CONSTRAINTS,
  SAMPLE_FREIGHT_RATE_MINOR_PER_KG,
  WAREHOUSE_ALERT_UTILIZATION_THRESHOLD,
} from '../../config/logistics';
import {
  AppNotification,
  CargoItem,
  Container,
  Delivery,
  Invoice,
  LogisticsDocument,
  Shipment,
  ShipmentStatus,
  TransportMode,
  Vehicle,
  Warehouse,
} from '../../types/domain';
import { sanitizeFileName } from '../../utils/format';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateStatusTransition(from: ShipmentStatus, to: ShipmentStatus): ValidationResult {
  if (from === to) return { valid: true };
  const allowed = ALLOWED_SHIPMENT_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    return {
      valid: false,
      error: `Invalid workflow transition from "${from.replace(/_/g, ' ')}" to "${to.replace(/_/g, ' ')}".`,
    };
  }
  return { valid: true };
}

export function validateContainerCapacity(
  container: Container,
  additionalWeightKg: number,
  additionalVolumeCbm: number
): ValidationResult {
  if (container.availability === 'maintenance') {
    return { valid: false, error: `Container ${container.containerNumber} is currently under maintenance.` };
  }
  if (container.inspectionStatus === 'flagged') {
    return { valid: false, error: `Container ${container.containerNumber} has a flagged inspection and cannot be loaded.` };
  }
  const nextWeight = container.currentWeightKg + additionalWeightKg;
  const nextVolume = container.currentVolumeCbm + additionalVolumeCbm;

  if (nextWeight > container.maxWeightKg) {
    return {
      valid: false,
      error: `Weight capacity exceeded for ${container.containerNumber}: ${nextWeight.toLocaleString()} kg > max ${container.maxWeightKg.toLocaleString()} kg.`,
    };
  }
  if (nextVolume > container.maxVolumeCbm) {
    return {
      valid: false,
      error: `Volume capacity exceeded for ${container.containerNumber}: ${nextVolume.toFixed(2)} m³ > max ${container.maxVolumeCbm.toFixed(2)} m³.`,
    };
  }
  return { valid: true };
}

export function validateWarehouseMovement(params: {
  warehouse: Warehouse;
  movementType: 'receive' | 'dispatch';
  currentCargoQuantity: number;
  deltaQuantity: number;
  deltaVolumeCbm: number;
}): ValidationResult {
  if (params.deltaQuantity <= 0 || params.deltaVolumeCbm <= 0) {
    return { valid: false, error: 'Movement quantity and volume must be positive numbers.' };
  }

  if (params.movementType === 'receive') {
    const nextOccupied = params.warehouse.occupiedCapacityCbm + params.deltaVolumeCbm;
    if (nextOccupied > params.warehouse.totalCapacityCbm) {
      return {
        valid: false,
        error: `Warehouse ${params.warehouse.code} capacity exceeded (${nextOccupied.toFixed(1)} m³ > ${params.warehouse.totalCapacityCbm.toFixed(1)} m³).`,
      };
    }
  } else {
    if (params.deltaQuantity > params.currentCargoQuantity) {
      return {
        valid: false,
        error: `Cannot dispatch ${params.deltaQuantity} units; only ${params.currentCargoQuantity} units available in stock.`,
      };
    }
    if (params.warehouse.occupiedCapacityCbm - params.deltaVolumeCbm < -0.01) {
      return {
        valid: false,
        error: 'Warehouse dispatch would create negative occupied capacity.',
      };
    }
  }

  return { valid: true };
}

export function validatePaymentAmount(invoice: Invoice, paymentMinor: number): ValidationResult {
  if (invoice.status === 'cancelled') {
    return { valid: false, error: 'Cannot record payment against a cancelled invoice.' };
  }
  if (invoice.status === 'draft') {
    return { valid: false, error: 'Issue the invoice before recording a payment.' };
  }
  if (!Number.isInteger(paymentMinor) || paymentMinor <= 0) {
    return { valid: false, error: 'Payment amount must be greater than zero.' };
  }
  const outstandingMinor = invoice.totalMinor - invoice.paidMinor;
  if (paymentMinor > outstandingMinor) {
    return {
      valid: false,
      error: `Payment exceeds outstanding invoice balance.`,
    };
  }
  return { valid: true };
}

export function validateDocumentUpload(file: File): ValidationResult {
  const safeName = sanitizeFileName(file.name);
  const dotIdx = safeName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? safeName.slice(dotIdx).toLowerCase() : '';

  if (!FILE_UPLOAD_CONSTRAINTS.allowedExtensions.includes(ext)) {
    return {
      valid: false,
      error: `File extension "${ext || 'unknown'}" is not allowed. Accepted: ${FILE_UPLOAD_CONSTRAINTS.allowedExtensions.join(', ')}.`,
    };
  }

  if (file.type && !FILE_UPLOAD_CONSTRAINTS.allowedMimeTypes.includes(file.type)) {
    return {
      valid: false,
      error: `File MIME type "${file.type}" is blocked for security.`,
    };
  }

  if (file.size <= 0 || file.size > FILE_UPLOAD_CONSTRAINTS.maxSizeBytes) {
    return {
      valid: false,
      error: `File size must be between 1 byte and ${Math.round(FILE_UPLOAD_CONSTRAINTS.maxSizeBytes / (1024 * 1024))} MB.`,
    };
  }

  return { valid: true };
}

export function calculateSampleFreightCostMinor(
  mode: TransportMode,
  weightKg: number,
  volumeCbm: number
): number {
  const tariff = SAMPLE_FREIGHT_RATE_MINOR_PER_KG[mode];
  return Math.round(tariff.baseMinor + weightKg * tariff.perKgMinor + volumeCbm * tariff.perCbmMinor);
}

export interface OperationalAlert {
  id: string;
  severity: 'warning' | 'critical';
  category: 'shipment' | 'documents' | 'container' | 'warehouse' | 'delivery' | 'finance' | 'fleet';
  title: string;
  detail: string;
  linkPath: string;
}

export function computeOperationalAlerts(input: {
  shipments: Shipment[];
  containers: Container[];
  warehouses: Warehouse[];
  deliveries: Delivery[];
  invoices: Invoice[];
  documents: LogisticsDocument[];
  vehicles: Vehicle[];
  cargoItems?: CargoItem[];
}): OperationalAlert[] {
  const alerts: OperationalAlert[] = [];
  const nowMs = Date.now();
  const expiryHorizonMs = EXPIRY_ALERT_DAYS * 24 * 60 * 60 * 1000;

  for (const s of input.shipments) {
    if (s.archived || s.status === 'cancelled' || s.status === 'delivered') continue;

    if (s.status === 'delayed') {
      alerts.push({
        id: `alert-delayed-${s.id}`,
        severity: 'critical',
        category: 'shipment',
        title: `Delayed shipment ${s.reference}`,
        detail: `${s.origin.city} to ${s.destination.city} · ${s.title}`,
        linkPath: `/shipments/${s.id}`,
      });
    } else if (s.status === 'customs_clearance') {
      alerts.push({
        id: `alert-customs-${s.id}`,
        severity: 'warning',
        category: 'shipment',
        title: `Pending customs clearance · ${s.reference}`,
        detail: `Awaiting customs release at ${s.currentLocation?.city ?? s.destination.city}`,
        linkPath: `/shipments/${s.id}`,
      });
    }

    const etaMs = new Date(s.expectedArrival).getTime();
    if (!Number.isNaN(etaMs) && etaMs - nowMs <= 48 * 3600 * 1000 && etaMs > nowMs) {
      alerts.push({
        id: `alert-eta-${s.id}`,
        severity: 'warning',
        category: 'shipment',
        title: `Approaching arrival deadline · ${s.reference}`,
        detail: `Scheduled arrival at ${s.destination.city} within 48 hours`,
        linkPath: `/shipments/${s.id}`,
      });
    }

    const hasTransportDoc = input.documents.some(
      (d) =>
        !d.archived &&
        d.shipmentId === s.id &&
        (d.category === 'bill_of_lading' || d.category === 'air_waybill' || d.category === 'customs_declaration')
    );
    if (!hasTransportDoc && s.status !== 'draft' && s.status !== 'pending_confirmation') {
      alerts.push({
        id: `alert-doc-${s.id}`,
        severity: 'warning',
        category: 'documents',
        title: `Missing transport document · ${s.reference}`,
        detail: `No Bill of Lading, Air Waybill, or Customs Declaration attached`,
        linkPath: `/shipments/${s.id}`,
      });
    }
  }

  for (const c of input.containers) {
    const weightRatio = c.currentWeightKg / c.maxWeightKg;
    const volumeRatio = c.currentVolumeCbm / c.maxVolumeCbm;
    if (Math.max(weightRatio, volumeRatio) >= CONTAINER_ALERT_UTILIZATION_THRESHOLD) {
      alerts.push({
        id: `alert-cnt-${c.id}`,
        severity: 'warning',
        category: 'container',
        title: `High container utilization · ${c.containerNumber}`,
        detail: `${Math.round(Math.max(weightRatio, volumeRatio) * 100)}% of configured capacity utilized`,
        linkPath: '/containers',
      });
    }
  }

  for (const w of input.warehouses) {
    const ratio = w.occupiedCapacityCbm / w.totalCapacityCbm;
    if (ratio >= WAREHOUSE_ALERT_UTILIZATION_THRESHOLD) {
      alerts.push({
        id: `alert-wh-${w.id}`,
        severity: ratio >= 0.95 ? 'critical' : 'warning',
        category: 'warehouse',
        title: `Warehouse capacity alert · ${w.code}`,
        detail: `${w.name} at ${Math.round(ratio * 100)}% storage capacity`,
        linkPath: '/warehouses',
      });
    }
  }

  for (const d of input.deliveries) {
    if (d.status === 'pending' && (!d.driverId || !d.vehicleId)) {
      alerts.push({
        id: `alert-del-${d.id}`,
        severity: 'warning',
        category: 'delivery',
        title: `Unassigned delivery · ${d.deliveryReference}`,
        detail: `Pending driver/vehicle assignment for ${d.recipientName}`,
        linkPath: '/deliveries',
      });
    }
  }

  for (const inv of input.invoices) {
    if (inv.status === 'overdue') {
      alerts.push({
        id: `alert-inv-${inv.id}`,
        severity: 'critical',
        category: 'finance',
        title: `Overdue invoice · ${inv.invoiceNumber}`,
        detail: `Payment past due date`,
        linkPath: `/invoices/${inv.id}`,
      });
    }
  }

  for (const v of input.vehicles) {
    const insMs = new Date(v.insuranceExpiresAt).getTime();
    const permMs = new Date(v.permitExpiresAt).getTime();
    if ((!Number.isNaN(insMs) && insMs - nowMs <= expiryHorizonMs) || (!Number.isNaN(permMs) && permMs - nowMs <= expiryHorizonMs)) {
      alerts.push({
        id: `alert-veh-${v.id}`,
        severity: 'warning',
        category: 'fleet',
        title: `Expiring compliance · ${v.registrationNumber}`,
        detail: `Insurance or operating permit renewal due within ${EXPIRY_ALERT_DAYS} days`,
        linkPath: '/fleet',
      });
    }
  }

  return alerts;
}

export function buildNotificationFromEvent(
  partial: Omit<AppNotification, 'id' | 'read' | 'createdAt'>
): AppNotification {
  return {
    ...partial,
    id: crypto.randomUUID(),
    read: false,
    createdAt: new Date().toISOString(),
  };
}
