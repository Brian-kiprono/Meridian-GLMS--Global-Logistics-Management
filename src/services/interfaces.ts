import {
  AppNotification,
  AppSettings,
  AuditLogEntry,
  BookingStatus,
  CargoItem,
  Carrier,
  Container,
  Customer,
  Delivery,
  DeliveryStatus,
  Driver,
  FreightBooking,
  Invoice,
  LogisticsDocument,
  LogisticsRoute,
  PaymentRecord,
  PublicTrackingResult,
  Shipment,
  ShipmentStatus,
  StockMovement,
  TrackingEvent,
  UserAccount,
  Vehicle,
  Warehouse,
} from '../types/domain';

export interface ActorContext {
  id: string;
  name: string;
  role: UserAccount['role'];
  customerId?: string;
}

export interface ShipmentRepository {
  list(includeArchived?: boolean): Promise<Shipment[]>;
  getById(id: string): Promise<Shipment | undefined>;
  create(input: Omit<Shipment, 'id' | 'reference' | 'trackingNumber' | 'status' | 'archived' | 'createdAt' | 'updatedAt'>, actor: ActorContext): Promise<Shipment>;
  update(id: string, patch: Partial<Shipment>, actor: ActorContext): Promise<Shipment>;
  transitionStatus(id: string, nextStatus: ShipmentStatus, locationName: string, countryCode: string, note: string, actor: ActorContext): Promise<Shipment>;
  archive(id: string, actor: ActorContext): Promise<void>;
  deletePermanent(id: string, actor: ActorContext): Promise<void>;
}

export interface TrackingProvider {
  getEventsByShipmentId(shipmentId: string): Promise<TrackingEvent[]>;
  lookupPublicByTrackingNumber(trackingNumber: string): Promise<PublicTrackingResult | null>;
}

export interface FreightRepository {
  listBookings(): Promise<FreightBooking[]>;
  createBooking(input: Omit<FreightBooking, 'id' | 'bookingReference' | 'quotationReference' | 'status' | 'createdAt' | 'updatedAt'>, actor: ActorContext): Promise<FreightBooking>;
  updateBookingStatus(id: string, status: BookingStatus, actor: ActorContext): Promise<FreightBooking>;
  convertBookingToShipment(bookingId: string, actor: ActorContext): Promise<Shipment>;
}

export interface CargoRepository {
  list(): Promise<CargoItem[]>;
  create(input: Omit<CargoItem, 'id' | 'cargoReference' | 'createdAt' | 'updatedAt'>, actor: ActorContext): Promise<CargoItem>;
  update(id: string, patch: Partial<CargoItem>, actor: ActorContext): Promise<CargoItem>;
}

export interface ContainerRepository {
  list(): Promise<Container[]>;
  create(input: Omit<Container, 'id' | 'currentWeightKg' | 'currentVolumeCbm' | 'loadingStatus' | 'lastInspectedAt' | 'updatedAt'>, actor: ActorContext): Promise<Container>;
  update(id: string, patch: Partial<Container>, actor: ActorContext): Promise<Container>;
  assignCargo(containerId: string, cargoId: string, actor: ActorContext): Promise<void>;
  unassignCargo(cargoId: string, actor: ActorContext): Promise<void>;
}

export interface WarehouseRepository {
  list(): Promise<Warehouse[]>;
  listMovements(warehouseId?: string): Promise<StockMovement[]>;
  create(input: Omit<Warehouse, 'id' | 'occupiedCapacityCbm' | 'updatedAt'>, actor: ActorContext): Promise<Warehouse>;
  update(id: string, patch: Partial<Warehouse>, actor: ActorContext): Promise<Warehouse>;
  recordMovement(params: {
    warehouseId: string;
    cargoId: string;
    movementType: 'receive' | 'dispatch';
    quantity: number;
    volumeCbm: number;
    weightKg: number;
    notes?: string;
  }, actor: ActorContext): Promise<StockMovement>;
}

export interface FleetRepository {
  listVehicles(): Promise<Vehicle[]>;
  listDrivers(): Promise<Driver[]>;
  listCarriers(): Promise<Carrier[]>;
  createVehicle(input: Omit<Vehicle, 'id' | 'gpsTrackingConfigured'>, actor: ActorContext): Promise<Vehicle>;
  updateVehicle(id: string, patch: Partial<Vehicle>, actor: ActorContext): Promise<Vehicle>;
  createCarrier(input: Omit<Carrier, 'id'>, actor: ActorContext): Promise<Carrier>;
  updateCarrier(id: string, patch: Partial<Carrier>, actor: ActorContext): Promise<Carrier>;
}

export interface DeliveryRepository {
  list(): Promise<Delivery[]>;
  create(input: Omit<Delivery, 'id' | 'deliveryReference' | 'updatedAt'>, actor: ActorContext): Promise<Delivery>;
  updateStatus(id: string, status: DeliveryStatus, details: Partial<Delivery>, actor: ActorContext): Promise<Delivery>;
}

export interface CustomerRepository {
  list(): Promise<Customer[]>;
  getById(id: string): Promise<Customer | undefined>;
  create(input: Omit<Customer, 'id' | 'customerReference' | 'createdAt' | 'updatedAt'>, actor: ActorContext): Promise<Customer>;
  update(id: string, patch: Partial<Customer>, actor: ActorContext): Promise<Customer>;
  deleteIfUnlinked(id: string, actor: ActorContext): Promise<void>;
}

export interface DocumentStorage {
  list(includeArchived?: boolean): Promise<LogisticsDocument[]>;
  upload(params: {
    file: File;
    title: string;
    category: LogisticsDocument['category'];
    shipmentId?: string;
    customerId?: string;
    bookingId?: string;
    isConfidential: boolean;
  }, actor: ActorContext): Promise<LogisticsDocument>;
  download(documentId: string): Promise<{ blob: Blob; fileName: string }>;
  archive(documentId: string, actor: ActorContext): Promise<void>;
}

export interface InvoiceRepository {
  listInvoices(): Promise<Invoice[]>;
  getInvoiceById(id: string): Promise<Invoice | undefined>;
  listPayments(invoiceId?: string): Promise<PaymentRecord[]>;
  createInvoice(input: Omit<Invoice, 'id' | 'invoiceNumber' | 'subtotalMinor' | 'taxMinor' | 'totalMinor' | 'paidMinor' | 'updatedAt'>, actor: ActorContext): Promise<Invoice>;
  issueInvoice(id: string, actor: ActorContext): Promise<Invoice>;
  recordPayment(params: {
    invoiceId: string;
    amountMinor: number;
    method: PaymentRecord['method'];
    notes?: string;
  }, actor: ActorContext): Promise<PaymentRecord>;
}

export interface RoutingProvider {
  listRoutes(): Promise<LogisticsRoute[]>;
  getRouteById(id: string): Promise<LogisticsRoute | undefined>;
}

export interface NotificationRepository {
  list(): Promise<AppNotification[]>;
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<void>;
}

export interface AuditRepository {
  list(): Promise<AuditLogEntry[]>;
}

export interface UserRepository {
  list(): Promise<UserAccount[]>;
  updateRole(userId: string, role: UserAccount['role'], actor: ActorContext): Promise<UserAccount>;
  create(input: Omit<UserAccount, 'id' | 'lastActiveAt'>, actor: ActorContext): Promise<UserAccount>;
}

export interface SettingsRepository {
  get(): Promise<AppSettings>;
  update(patch: Partial<AppSettings>, actor: ActorContext): Promise<AppSettings>;
  resetDemoDatabase(): Promise<void>;
}
