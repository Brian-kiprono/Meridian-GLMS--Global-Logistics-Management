export type OperatingMode = 'local' | 'firebase';

export type TransportMode = 'ocean' | 'air' | 'road' | 'rail' | 'multimodal';

export type ShipmentStatus =
  | 'draft'
  | 'pending_confirmation'
  | 'booked'
  | 'received'
  | 'processing'
  | 'ready_for_dispatch'
  | 'dispatched'
  | 'in_transit'
  | 'at_port'
  | 'customs_clearance'
  | 'out_for_delivery'
  | 'delivered'
  | 'delayed'
  | 'on_hold'
  | 'cancelled';

export type PriorityLevel = 'standard' | 'express' | 'critical';

export type ShipmentType = 'import' | 'export' | 'domestic' | 'cross_trade';

export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'JPY'
  | 'SGD'
  | 'AED'
  | 'CNY'
  | 'CAD'
  | 'AUD'
  | 'CHF'
  | 'BRL'
  | 'INR';

export type MeasurementUnitSystem = 'metric' | 'imperial';

export type RoleId =
  | 'super_admin'
  | 'admin'
  | 'operations_manager'
  | 'logistics_officer'
  | 'warehouse_manager'
  | 'fleet_manager'
  | 'finance_officer'
  | 'customer_support'
  | 'customer'
  | 'viewer';

export type Permission =
  | 'dashboard:view'
  | 'shipments:view'
  | 'shipments:create'
  | 'shipments:edit'
  | 'shipments:delete'
  | 'tracking:view'
  | 'freight:view'
  | 'freight:manage'
  | 'cargo:manage'
  | 'containers:manage'
  | 'routes:view'
  | 'warehouses:view'
  | 'warehouses:manage'
  | 'fleet:view'
  | 'fleet:manage'
  | 'fleet:view_driver_pii'
  | 'carriers:manage'
  | 'deliveries:view'
  | 'deliveries:manage'
  | 'customers:view'
  | 'customers:manage'
  | 'documents:view'
  | 'documents:upload'
  | 'documents:download'
  | 'documents:archive'
  | 'invoices:view'
  | 'invoices:create'
  | 'invoices:record_payment'
  | 'reports:view'
  | 'reports:export'
  | 'notifications:view'
  | 'users:manage'
  | 'audit:view'
  | 'settings:manage';

export interface GeoLocation {
  name: string;
  city: string;
  countryCode: string;
  portOrHubCode?: string;
  lat: number;
  lng: number;
}

export interface Shipment {
  id: string;
  reference: string;
  trackingNumber: string;
  title: string;
  customerId: string;
  senderName: string;
  senderAddress: string;
  recipientName: string;
  recipientAddress: string;
  origin: GeoLocation;
  destination: GeoLocation;
  currentLocation?: GeoLocation;
  shipmentType: ShipmentType;
  transportMode: TransportMode;
  cargoDescription: string;
  cargoWeightKg: number;
  cargoVolumeCbm: number;
  packageCount: number;
  containerId?: string;
  carrierId?: string;
  routeId?: string;
  expectedDeparture: string; // ISO UTC
  actualDeparture?: string;
  expectedArrival: string;
  actualArrival?: string;
  shippingCostMinor: number; // Integer minor units (cents)
  currency: CurrencyCode;
  status: ShipmentStatus;
  priority: PriorityLevel;
  specialInstructions?: string;
  internalNotes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TrackingEvent {
  id: string;
  shipmentId: string;
  trackingNumber: string;
  eventType: string;
  status: ShipmentStatus;
  locationName: string;
  countryCode: string;
  description: string;
  occurredAt: string;
  isPublic: boolean;
  source: 'demo_stored' | 'carrier_webhook' | 'manual_entry';
}

export interface PublicTrackingResult {
  trackingNumber: string;
  shipmentReference: string;
  status: ShipmentStatus;
  originLabel: string;
  destinationLabel: string;
  currentLocationLabel?: string;
  transportMode: TransportMode;
  estimatedArrival: string;
  actualArrival?: string;
  carrierName?: string;
  deliveryStatus?: DeliveryStatus;
  events: Array<{
    id: string;
    eventType: string;
    locationName: string;
    countryCode: string;
    description: string;
    occurredAt: string;
  }>;
  routePoints: Array<[number, number]>;
  currentLocationCoords?: [number, number];
  isDemoData: boolean;
}

export type BookingStatus =
  | 'draft'
  | 'requested'
  | 'quoted'
  | 'confirmed'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface FreightBooking {
  id: string;
  bookingReference: string;
  quotationReference: string;
  customerId: string;
  carrierId?: string;
  origin: GeoLocation;
  destination: GeoLocation;
  transportMode: TransportMode;
  cargoDescription: string;
  weightKg: number;
  volumeCbm: number;
  incoterm: 'FOB' | 'CIF' | 'EXW' | 'DDP' | 'DAP';
  estimatedCostMinor: number;
  currency: CurrencyCode;
  scheduledDeparture: string;
  status: BookingStatus;
  convertedShipmentId?: string;
  isSampleRate: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CargoClassification =
  | 'general'
  | 'electronics'
  | 'perishable'
  | 'machinery'
  | 'pharmaceutical'
  | 'textiles'
  | 'automotive'
  | 'chemical';

export type HazardClass = 'none' | 'flammable' | 'corrosive' | 'oxidizer' | 'lithium_battery';

export type CargoStatus = 'registered' | 'in_warehouse' | 'loaded' | 'in_transit' | 'delivered' | 'held';

export interface CargoItem {
  id: string;
  cargoReference: string;
  shipmentId?: string;
  containerId?: string;
  warehouseId?: string;
  classification: CargoClassification;
  description: string;
  weightKg: number;
  volumeCbm: number;
  quantity: number;
  packagingType: 'pallet' | 'crate' | 'carton' | 'drum' | 'bulk';
  handlingRequirements?: string;
  hazardClass: HazardClass;
  storageZone?: string;
  status: CargoStatus;
  createdAt: string;
  updatedAt: string;
}

export type ContainerType =
  | '20ft_standard'
  | '40ft_standard'
  | '40ft_high_cube'
  | 'refrigerated_40ft'
  | 'open_top_20ft'
  | 'flat_rack_40ft';

export type ContainerAvailability = 'available' | 'reserved' | 'in_use' | 'maintenance';
export type LoadingStatus = 'empty' | 'partial' | 'full' | 'sealed';
export type InspectionStatus = 'passed' | 'pending' | 'flagged';

export interface Container {
  id: string;
  containerNumber: string; // ISO 6346 format e.g. MRDU4029184
  type: ContainerType;
  maxWeightKg: number;
  maxVolumeCbm: number;
  currentWeightKg: number;
  currentVolumeCbm: number;
  assignedShipmentId?: string;
  originName?: string;
  destinationName?: string;
  currentLocation: string;
  availability: ContainerAvailability;
  loadingStatus: LoadingStatus;
  inspectionStatus: InspectionStatus;
  lastInspectedAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  city: string;
  countryCode: string;
  address: string;
  lat: number;
  lng: number;
  totalCapacityCbm: number;
  occupiedCapacityCbm: number;
  storageZones: string[];
  managerName: string;
  status: 'active' | 'maintenance' | 'full';
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  warehouseId: string;
  cargoId: string;
  cargoReference: string;
  movementType: 'receive' | 'dispatch' | 'transfer';
  quantityDelta: number;
  volumeDeltaCbm: number;
  weightDeltaKg: number;
  performedBy: string;
  notes?: string;
  occurredAt: string;
}

export type VehicleType = 'semi_truck' | 'box_truck' | 'van' | 'reefer_truck' | 'flatbed';

export interface Vehicle {
  id: string;
  registrationNumber: string;
  type: VehicleType;
  maxWeightKg: number;
  maxVolumeCbm: number;
  availability: 'available' | 'assigned' | 'maintenance';
  currentHub: string;
  assignedDriverId?: string;
  insuranceExpiresAt: string;
  permitExpiresAt: string;
  lastMaintenanceAt: string;
  nextMaintenanceAt: string;
  gpsTrackingConfigured: boolean;
}

export interface Driver {
  id: string;
  employeeCode: string;
  fullName: string;
  licenseCategory: string;
  licenseExpiresAt: string;
  phonePrivate: string; // Masked unless fleet:view_driver_pii
  emergencyContactPrivate: string;
  homeHub: string;
  availability: 'available' | 'on_route' | 'off_duty';
}

export interface Carrier {
  id: string;
  carrierCode: string;
  name: string;
  contactEmail: string;
  contactPhone: string;
  supportedModes: TransportMode[];
  serviceRegions: string[];
  operationalStatus: 'active' | 'suspended' | 'onboarding';
  contractValidUntil: string;
}

export type DeliveryStatus =
  | 'pending'
  | 'assigned'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'rescheduled'
  | 'cancelled';

export interface Delivery {
  id: string;
  deliveryReference: string;
  shipmentId: string;
  driverId?: string;
  vehicleId?: string;
  scheduledAt: string;
  completedAt?: string;
  status: DeliveryStatus;
  destinationAddress: string;
  recipientName: string;
  instructions?: string;
  recipientAcknowledgment?: string;
  podDocumentId?: string;
  failureReason?: string;
  updatedAt: string;
}

export type CustomerType = 'corporate' | 'individual' | 'importer' | 'exporter' | 'partner';

export interface Customer {
  id: string;
  customerReference: string;
  name: string;
  type: CustomerType;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  countryCode: string;
  taxId?: string;
  accountStatus: 'active' | 'on_hold' | 'inactive';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type DocumentCategory =
  | 'bill_of_lading'
  | 'air_waybill'
  | 'commercial_invoice'
  | 'packing_list'
  | 'customs_declaration'
  | 'delivery_note'
  | 'proof_of_delivery'
  | 'insurance_certificate'
  | 'shipping_instructions'
  | 'other';

export interface LogisticsDocument {
  id: string;
  documentReference: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: DocumentCategory;
  shipmentId?: string;
  customerId?: string;
  bookingId?: string;
  uploadedBy: string;
  isConfidential: boolean;
  archived: boolean;
  storageBackend: 'indexeddb_local' | 'firebase_storage';
  uploadedAt: string;
}

export interface DocumentBlobRecord {
  documentId: string;
  blob: Blob;
}

export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  totalMinor: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  shipmentId?: string;
  currency: CurrencyCode;
  lineItems: InvoiceLineItem[];
  freightChargeMinor: number;
  additionalFeesMinor: number;
  taxRateBasisPoints: number; // e.g., 1000 = 10.00%
  discountMinor: number;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  status: InvoiceStatus;
  issuedAt: string;
  dueAt: string;
  notes?: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  paymentReference: string;
  invoiceId: string;
  amountMinor: number;
  currency: CurrencyCode;
  method: 'wire_transfer' | 'ach' | 'letter_of_credit' | 'manual_settlement';
  recordedBy: string;
  paidAt: string;
  notes?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: RoleId;
  department: string;
  status: 'active' | 'inactive';
  customerId?: string; // Scoped if role === 'customer'
  lastActiveAt: string;
}

export type NotificationCategory = 'shipment' | 'booking' | 'delivery' | 'finance' | 'warehouse' | 'compliance';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  entityType?: 'shipment' | 'booking' | 'delivery' | 'invoice' | 'warehouse' | 'container' | 'vehicle';
  entityId?: string;
  linkPath?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityReference: string;
  entityId: string;
  actorId: string;
  actorName: string;
  actorRole: RoleId;
  summary: string;
  timestamp: string;
}

export interface AppSettings {
  id: string; // 'singleton'
  companyName: string;
  companyLegalName: string;
  companyEmail: string;
  companyAddress: string;
  defaultCurrency: CurrencyCode;
  timezone: string;
  unitSystem: MeasurementUnitSystem;
  shipmentReferencePrefix: string;
  theme: 'light' | 'dark';
  notificationsEnabled: {
    delayedShipments: boolean;
    overdueInvoices: boolean;
    warehouseCapacityWarning: boolean;
    missingDocuments: boolean;
  };
  updatedAt: string;
}

export interface SyncQueueItem {
  id: string;
  collection: string;
  recordId: string;
  operation: 'upsert' | 'delete';
  createdAt: string;
  retryCount: number;
  status: 'pending_local' | 'synced' | 'conflict';
}

export interface LogisticsRoute {
  id: string;
  name: string;
  mode: TransportMode;
  originCode: string;
  destinationCode: string;
  waypoints: Array<{ name: string; countryCode: string; lat: number; lng: number }>;
  isDemonstrationRoute: boolean;
  estimatedTransitDays: number;
}
