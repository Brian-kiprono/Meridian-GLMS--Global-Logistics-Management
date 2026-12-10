import Dexie, { Table } from 'dexie';
import {
  AppNotification,
  AppSettings,
  AuditLogEntry,
  CargoItem,
  Carrier,
  Container,
  Customer,
  Delivery,
  DocumentBlobRecord,
  Driver,
  FreightBooking,
  Invoice,
  LogisticsDocument,
  LogisticsRoute,
  PaymentRecord,
  Shipment,
  StockMovement,
  SyncQueueItem,
  TrackingEvent,
  UserAccount,
  Vehicle,
  Warehouse,
} from '../../types/domain';

export class MeridianLogisticsDB extends Dexie {
  shipments!: Table<Shipment, string>;
  trackingEvents!: Table<TrackingEvent, string>;
  freightBookings!: Table<FreightBooking, string>;
  cargoItems!: Table<CargoItem, string>;
  containers!: Table<Container, string>;
  warehouses!: Table<Warehouse, string>;
  stockMovements!: Table<StockMovement, string>;
  vehicles!: Table<Vehicle, string>;
  drivers!: Table<Driver, string>;
  carriers!: Table<Carrier, string>;
  deliveries!: Table<Delivery, string>;
  customers!: Table<Customer, string>;
  documents!: Table<LogisticsDocument, string>;
  documentBlobs!: Table<DocumentBlobRecord, string>;
  invoices!: Table<Invoice, string>;
  payments!: Table<PaymentRecord, string>;
  users!: Table<UserAccount, string>;
  notifications!: Table<AppNotification, string>;
  auditLogs!: Table<AuditLogEntry, string>;
  settings!: Table<AppSettings, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  routes!: Table<LogisticsRoute, string>;

  constructor() {
    super('MeridianLogisticsDB');
    this.version(1).stores({
      shipments: 'id, reference, trackingNumber, customerId, status, transportMode, carrierId, containerId, archived, createdAt',
      trackingEvents: 'id, shipmentId, trackingNumber, occurredAt, isPublic',
      freightBookings: 'id, bookingReference, quotationReference, customerId, status, transportMode, createdAt',
      cargoItems: 'id, cargoReference, shipmentId, containerId, warehouseId, status',
      containers: 'id, containerNumber, type, availability, assignedShipmentId',
      warehouses: 'id, code, countryCode, status',
      stockMovements: 'id, warehouseId, cargoId, movementType, occurredAt',
      vehicles: 'id, registrationNumber, availability, assignedDriverId',
      drivers: 'id, employeeCode, availability',
      carriers: 'id, carrierCode, operationalStatus',
      deliveries: 'id, deliveryReference, shipmentId, driverId, vehicleId, status, scheduledAt',
      customers: 'id, customerReference, name, type, accountStatus, countryCode',
      documents: 'id, documentReference, category, shipmentId, customerId, bookingId, archived, uploadedAt',
      documentBlobs: 'documentId',
      invoices: 'id, invoiceNumber, customerId, shipmentId, status, dueAt',
      payments: 'id, paymentReference, invoiceId, paidAt',
      users: 'id, email, role, status',
      notifications: 'id, category, severity, read, createdAt',
      auditLogs: 'id, entityType, entityId, actorId, timestamp',
      settings: 'id',
      syncQueue: 'id, collection, recordId, status, createdAt',
      routes: 'id, mode, originCode, destinationCode',
    });
    this.version(2).stores({
      cargoItems: 'id, cargoReference, shipmentId, containerId, warehouseId, status, createdAt',
      invoices: 'id, invoiceNumber, customerId, shipmentId, status, issuedAt, dueAt',
    });
  }
}

export const localDb = new MeridianLogisticsDB();
