import { getRuntimeConfig } from '../config/environment';
import {
  AuditRepository,
  CargoRepository,
  ContainerRepository,
  CustomerRepository,
  DeliveryRepository,
  DocumentStorage,
  FleetRepository,
  FreightRepository,
  InvoiceRepository,
  NotificationRepository,
  RoutingProvider,
  SettingsRepository,
  ShipmentRepository,
  TrackingProvider,
  UserRepository,
  WarehouseRepository,
} from '../services/interfaces';
import {
  localAuditRepository,
  localCargoRepository,
  localContainerRepository,
  localCustomerRepository,
  localDeliveryRepository,
  localDocumentStorage,
  localFleetRepository,
  localFreightRepository,
  localInvoiceRepository,
  localNotificationRepository,
  localRoutingProvider,
  localSettingsRepository,
  localShipmentRepository,
  localTrackingProvider,
  localUserRepository,
  localWarehouseRepository,
} from './local/localRepositories';

export interface PlatformServices {
  mode: 'local' | 'firebase';
  shipments: ShipmentRepository;
  tracking: TrackingProvider;
  freight: FreightRepository;
  cargo: CargoRepository;
  containers: ContainerRepository;
  warehouses: WarehouseRepository;
  fleet: FleetRepository;
  deliveries: DeliveryRepository;
  customers: CustomerRepository;
  documents: DocumentStorage;
  invoices: InvoiceRepository;
  routing: RoutingProvider;
  notifications: NotificationRepository;
  audit: AuditRepository;
  users: UserRepository;
  settings: SettingsRepository;
}

/**
 * Resolves repository implementations for the active runtime mode.
 * Currently binds local IndexedDB repositories by default so the platform runs
 * immediately without credentials. When Firebase SDK dependencies and project
 * credentials are installed, swap in the adapters under `src/infrastructure/firebase/`.
 */
export function getServices(): PlatformServices {
  const cfg = getRuntimeConfig();

  return {
    mode: cfg.appMode,
    shipments: localShipmentRepository,
    tracking: localTrackingProvider,
    freight: localFreightRepository,
    cargo: localCargoRepository,
    containers: localContainerRepository,
    warehouses: localWarehouseRepository,
    fleet: localFleetRepository,
    deliveries: localDeliveryRepository,
    customers: localCustomerRepository,
    documents: localDocumentStorage,
    invoices: localInvoiceRepository,
    routing: localRoutingProvider,
    notifications: localNotificationRepository,
    audit: localAuditRepository,
    users: localUserRepository,
    settings: localSettingsRepository,
  };
}

export const services = getServices();
