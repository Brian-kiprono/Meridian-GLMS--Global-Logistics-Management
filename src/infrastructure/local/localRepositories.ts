import { hasPermission } from '../../config/permissions';
import {
  ActorContext,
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
} from '../../services/interfaces';
import {
  buildNotificationFromEvent,
  calculateSampleFreightCostMinor,
  validateContainerCapacity,
  validateDocumentUpload,
  validatePaymentAmount,
  validateStatusTransition,
  validateWarehouseMovement,
} from '../../services/validation/businessRules';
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
  Permission,
  PublicTrackingResult,
  Shipment,
  ShipmentStatus,
  StockMovement,
  TrackingEvent,
  UserAccount,
  Vehicle,
  Warehouse,
} from '../../types/domain';
import { sanitizeFileName } from '../../utils/format';
import { calculateInvoiceTotals } from '../../utils/money';
import {
  generateBookingReference,
  generateCargoReference,
  generateCustomerReference,
  generateDeliveryReference,
  generateDocumentReference,
  generateId,
  generateInvoiceNumber,
  generatePaymentReference,
  generateQuotationReference,
  generateShipmentReference,
  generateTrackingNumber,
} from '../../utils/reference';
import { localDb } from './db';
import { ensureLocalDatabaseSeeded, resetLocalDatabaseToDemo } from './seedInitializer';

function assertPermission(actor: ActorContext, permission: Permission): void {
  if (!hasPermission(actor.role, permission)) {
    throw new Error(`Permission denied: role "${actor.role}" lacks "${permission}".`);
  }
}

async function appendAudit(
  actor: ActorContext,
  action: string,
  entityType: string,
  entityId: string,
  entityReference: string,
  summary: string
): Promise<void> {
  const entry: AuditLogEntry = {
    id: generateId(),
    action,
    entityType,
    entityId,
    entityReference,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    summary,
    timestamp: new Date().toISOString(),
  };
  await localDb.auditLogs.put(entry);
}

async function enqueueSync(collection: string, recordId: string, operation: 'upsert' | 'delete'): Promise<void> {
  await localDb.syncQueue.put({
    id: generateId(),
    collection,
    recordId,
    operation,
    createdAt: new Date().toISOString(),
    retryCount: 0,
    status: 'pending_local',
  });
}

async function pushNotification(partial: Omit<AppNotification, 'id' | 'read' | 'createdAt'>): Promise<void> {
  await localDb.notifications.put(buildNotificationFromEvent(partial));
}

export const localShipmentRepository: ShipmentRepository = {
  async list(includeArchived = false) {
    await ensureLocalDatabaseSeeded();
    const all = await localDb.shipments.orderBy('createdAt').reverse().toArray();
    return includeArchived ? all : all.filter((s) => !s.archived);
  },

  async getById(id: string) {
    await ensureLocalDatabaseSeeded();
    return localDb.shipments.get(id);
  },

  async create(input, actor) {
    assertPermission(actor, 'shipments:create');
    await ensureLocalDatabaseSeeded();
    const settings = await localDb.settings.get('singleton');
    const now = new Date().toISOString();

    if (input.containerId) {
      const container = await localDb.containers.get(input.containerId);
      if (!container) throw new Error('Selected container does not exist.');
      const capCheck = validateContainerCapacity(container, input.cargoWeightKg, input.cargoVolumeCbm);
      if (!capCheck.valid) throw new Error(capCheck.error);
    }

    const shipment: Shipment = {
      ...input,
      id: generateId(),
      reference: generateShipmentReference(settings?.shipmentReferencePrefix ?? 'SHP'),
      trackingNumber: generateTrackingNumber(),
      status: 'booked',
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    await localDb.shipments.put(shipment);
    await localDb.trackingEvents.put({
      id: generateId(),
      shipmentId: shipment.id,
      trackingNumber: shipment.trackingNumber,
      eventType: 'Shipment created',
      status: 'booked',
      locationName: shipment.origin.name,
      countryCode: shipment.origin.countryCode,
      description: `Shipment ${shipment.reference} created and booked for ${shipment.transportMode} transit.`,
      occurredAt: now,
      isPublic: true,
      source: 'manual_entry',
    });

    if (shipment.containerId) {
      const container = await localDb.containers.get(shipment.containerId);
      if (container) {
        const nextWeight = container.currentWeightKg + shipment.cargoWeightKg;
        const nextVol = container.currentVolumeCbm + shipment.cargoVolumeCbm;
        await localDb.containers.update(container.id, {
          assignedShipmentId: shipment.id,
          currentWeightKg: nextWeight,
          currentVolumeCbm: nextVol,
          availability: 'in_use',
          loadingStatus: nextVol / container.maxVolumeCbm >= 0.85 ? 'full' : 'partial',
          originName: shipment.origin.city,
          destinationName: shipment.destination.city,
          updatedAt: now,
        });
      }
    }

    await appendAudit(actor, 'SHIPMENT_CREATED', 'shipment', shipment.id, shipment.reference, `Created shipment ${shipment.reference} (${shipment.origin.city} -> ${shipment.destination.city}).`);
    await pushNotification({
      category: 'shipment',
      severity: 'info',
      title: `New shipment ${shipment.reference}`,
      message: `${shipment.title} booked from ${shipment.origin.city} to ${shipment.destination.city}.`,
      entityType: 'shipment',
      entityId: shipment.id,
      linkPath: `/shipments/${shipment.id}`,
    });
    await enqueueSync('shipments', shipment.id, 'upsert');
    return shipment;
  },

  async update(id, patch, actor) {
    assertPermission(actor, 'shipments:edit');
    const existing = await localDb.shipments.get(id);
    if (!existing) throw new Error('Shipment not found.');

    const updated: Shipment = {
      ...existing,
      ...patch,
      id: existing.id,
      reference: existing.reference,
      trackingNumber: existing.trackingNumber,
      updatedAt: new Date().toISOString(),
    };
    await localDb.shipments.put(updated);
    await appendAudit(actor, 'SHIPMENT_UPDATED', 'shipment', id, existing.reference, `Updated operational details for ${existing.reference}.`);
    await enqueueSync('shipments', id, 'upsert');
    return updated;
  },

  async transitionStatus(id, nextStatus, locationName, countryCode, note, actor) {
    assertPermission(actor, 'shipments:edit');
    const existing = await localDb.shipments.get(id);
    if (!existing) throw new Error('Shipment not found.');

    const check = validateStatusTransition(existing.status, nextStatus);
    if (!check.valid) throw new Error(check.error);

    const now = new Date().toISOString();
    const patch: Partial<Shipment> = {
      status: nextStatus,
      updatedAt: now,
    };

    if (nextStatus === 'dispatched' && !existing.actualDeparture) {
      patch.actualDeparture = now;
    }
    if (nextStatus === 'delivered') {
      patch.actualArrival = now;
      patch.currentLocation = existing.destination;
    } else if (locationName) {
      patch.currentLocation = {
        name: locationName,
        city: locationName,
        countryCode: countryCode || existing.origin.countryCode,
        lat: existing.currentLocation?.lat ?? existing.origin.lat,
        lng: existing.currentLocation?.lng ?? existing.origin.lng,
      };
    }

    const updated: Shipment = { ...existing, ...patch };
    await localDb.shipments.put(updated);

    await localDb.trackingEvents.put({
      id: generateId(),
      shipmentId: existing.id,
      trackingNumber: existing.trackingNumber,
      eventType: `Status: ${nextStatus.replace(/_/g, ' ')}`,
      status: nextStatus,
      locationName: locationName || existing.currentLocation?.name || existing.origin.name,
      countryCode: countryCode || existing.origin.countryCode,
      description: note || `Shipment transitioned to ${nextStatus.replace(/_/g, ' ')}.`,
      occurredAt: now,
      isPublic: true,
      source: 'manual_entry',
    });

    await appendAudit(
      actor,
      nextStatus === 'cancelled' ? 'SHIPMENT_CANCELLED' : 'STATUS_UPDATED',
      'shipment',
      existing.id,
      existing.reference,
      `Transitioned ${existing.reference} from ${existing.status} to ${nextStatus}.`
    );

    if (nextStatus === 'delayed') {
      await pushNotification({
        category: 'shipment',
        severity: 'critical',
        title: `Shipment ${existing.reference} marked delayed`,
        message: note || `Operational delay reported at ${locationName || existing.origin.city}.`,
        entityType: 'shipment',
        entityId: existing.id,
        linkPath: `/shipments/${existing.id}`,
      });
    }

    await enqueueSync('shipments', id, 'upsert');
    return updated;
  },

  async archive(id, actor) {
    assertPermission(actor, 'shipments:delete');
    const existing = await localDb.shipments.get(id);
    if (!existing) throw new Error('Shipment not found.');
    await localDb.shipments.update(id, { archived: true, updatedAt: new Date().toISOString() });
    await appendAudit(actor, 'SHIPMENT_ARCHIVED', 'shipment', id, existing.reference, `Archived shipment ${existing.reference}.`);
  },

  async deletePermanent(id, actor) {
    assertPermission(actor, 'shipments:delete');
    const existing = await localDb.shipments.get(id);
    if (!existing) throw new Error('Shipment not found.');
    const linkedInvoices = await localDb.invoices.where('shipmentId').equals(id).count();
    if (linkedInvoices > 0) {
      throw new Error('Cannot permanently delete a shipment with linked financial invoices. Archive it instead.');
    }
    await localDb.shipments.delete(id);
    await localDb.trackingEvents.where('shipmentId').equals(id).delete();
    await appendAudit(actor, 'SHIPMENT_DELETED', 'shipment', id, existing.reference, `Permanently deleted shipment ${existing.reference}.`);
  },
};

export const localTrackingProvider: TrackingProvider = {
  async getEventsByShipmentId(shipmentId) {
    await ensureLocalDatabaseSeeded();
    const events = await localDb.trackingEvents.where('shipmentId').equals(shipmentId).toArray();
    return events.sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
  },

  async lookupPublicByTrackingNumber(trackingNumber): Promise<PublicTrackingResult | null> {
    await ensureLocalDatabaseSeeded();
    const normalized = trackingNumber.trim().toUpperCase();
    if (!normalized) return null;

    const shipment = await localDb.shipments
      .filter((s) => !s.archived && (s.trackingNumber.toUpperCase() === normalized || s.reference.toUpperCase() === normalized))
      .first();

    if (!shipment) return null;

    const events = await localDb.trackingEvents.where('shipmentId').equals(shipment.id).toArray();
    const carrier = shipment.carrierId ? await localDb.carriers.get(shipment.carrierId) : undefined;
    const delivery = await localDb.deliveries.where('shipmentId').equals(shipment.id).first();
    const route = shipment.routeId ? await localDb.routes.get(shipment.routeId) : undefined;

    // Strictly return only public-approved fields (never internalNotes, customer PII, shippingCostMinor, or confidential docs)
    const publicEvents = events
      .filter((e) => e.isPublic)
      .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime())
      .map((e) => ({
        id: e.id,
        eventType: e.eventType,
        locationName: e.locationName,
        countryCode: e.countryCode,
        description: e.description,
        occurredAt: e.occurredAt,
      }));

    const routePoints: Array<[number, number]> = route
      ? route.waypoints.map((w) => [w.lng, w.lat])
      : [
          [shipment.origin.lng, shipment.origin.lat],
          [shipment.destination.lng, shipment.destination.lat],
        ];

    return {
      trackingNumber: shipment.trackingNumber,
      shipmentReference: shipment.reference,
      status: shipment.status,
      originLabel: `${shipment.origin.city}, ${shipment.origin.countryCode}`,
      destinationLabel: `${shipment.destination.city}, ${shipment.destination.countryCode}`,
      currentLocationLabel: shipment.currentLocation
        ? `${shipment.currentLocation.city}, ${shipment.currentLocation.countryCode}`
        : undefined,
      transportMode: shipment.transportMode,
      estimatedArrival: shipment.expectedArrival,
      actualArrival: shipment.actualArrival,
      carrierName: carrier?.name,
      deliveryStatus: delivery?.status,
      events: publicEvents,
      routePoints,
      currentLocationCoords: shipment.currentLocation
        ? [shipment.currentLocation.lng, shipment.currentLocation.lat]
        : undefined,
      isDemoData: true,
    };
  },
};

export const localFreightRepository: FreightRepository = {
  async listBookings() {
    await ensureLocalDatabaseSeeded();
    return localDb.freightBookings.orderBy('createdAt').reverse().toArray();
  },

  async createBooking(input, actor) {
    assertPermission(actor, 'freight:manage');
    const now = new Date().toISOString();
    const estimatedCostMinor =
      input.estimatedCostMinor > 0
        ? input.estimatedCostMinor
        : calculateSampleFreightCostMinor(input.transportMode, input.weightKg, input.volumeCbm);

    const booking: FreightBooking = {
      ...input,
      id: generateId(),
      bookingReference: generateBookingReference(),
      quotationReference: generateQuotationReference(),
      estimatedCostMinor,
      status: 'quoted',
      isSampleRate: true,
      createdAt: now,
      updatedAt: now,
    };
    await localDb.freightBookings.put(booking);
    await appendAudit(actor, 'FREIGHT_BOOKING_CREATED', 'freight_booking', booking.id, booking.bookingReference, `Created sample freight quote ${booking.quotationReference} / booking ${booking.bookingReference}.`);
    return booking;
  },

  async updateBookingStatus(id, status: BookingStatus, actor) {
    assertPermission(actor, 'freight:manage');
    const existing = await localDb.freightBookings.get(id);
    if (!existing) throw new Error('Freight booking not found.');
    const updated: FreightBooking = { ...existing, status, updatedAt: new Date().toISOString() };
    await localDb.freightBookings.put(updated);
    await appendAudit(actor, 'BOOKING_STATUS_UPDATED', 'freight_booking', id, existing.bookingReference, `Booking ${existing.bookingReference} updated to ${status}.`);
    if (status === 'confirmed') {
      await pushNotification({
        category: 'booking',
        severity: 'info',
        title: `Freight booking confirmed · ${existing.bookingReference}`,
        message: `${existing.origin.city} to ${existing.destination.city} ready for shipment dispatch.`,
        entityType: 'booking',
        entityId: existing.id,
        linkPath: '/freight',
      });
    }
    return updated;
  },

  async convertBookingToShipment(bookingId, actor) {
    assertPermission(actor, 'shipments:create');
    const booking = await localDb.freightBookings.get(bookingId);
    if (!booking) throw new Error('Booking not found.');
    if (booking.convertedShipmentId) {
      const existing = await localDb.shipments.get(booking.convertedShipmentId);
      if (existing) return existing;
    }

    const customer = await localDb.customers.get(booking.customerId);
    const depDate = new Date(booking.scheduledDeparture);
    const arrivalDate = new Date(depDate.getTime() + (booking.transportMode === 'air' ? 3 : 16) * 86400000);

    const shipment = await localShipmentRepository.create(
      {
        title: `${booking.cargoDescription.slice(0, 60)} (${booking.bookingReference})`,
        customerId: booking.customerId,
        senderName: customer?.name ?? 'Authorized Shipper',
        senderAddress: booking.origin.name,
        recipientName: customer?.name ?? 'Designated Consignee',
        recipientAddress: booking.destination.name,
        origin: booking.origin,
        destination: booking.destination,
        shipmentType: booking.origin.countryCode === booking.destination.countryCode ? 'domestic' : 'export',
        transportMode: booking.transportMode,
        cargoDescription: booking.cargoDescription,
        cargoWeightKg: booking.weightKg,
        cargoVolumeCbm: booking.volumeCbm,
        packageCount: Math.max(1, Math.round(booking.volumeCbm * 2)),
        carrierId: booking.carrierId,
        expectedDeparture: booking.scheduledDeparture,
        expectedArrival: arrivalDate.toISOString(),
        shippingCostMinor: booking.estimatedCostMinor,
        currency: booking.currency,
        priority: booking.transportMode === 'air' ? 'express' : 'standard',
        specialInstructions: `Converted from ${booking.bookingReference} (Incoterm: ${booking.incoterm})`,
      },
      actor
    );

    await localDb.freightBookings.update(bookingId, {
      status: 'assigned',
      convertedShipmentId: shipment.id,
      updatedAt: new Date().toISOString(),
    });

    return shipment;
  },
};

export const localCargoRepository: CargoRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.cargoItems.orderBy('createdAt').reverse().toArray();
  },

  async create(input, actor) {
    assertPermission(actor, 'cargo:manage');
    const now = new Date().toISOString();
    const item: CargoItem = {
      ...input,
      id: generateId(),
      cargoReference: generateCargoReference(),
      createdAt: now,
      updatedAt: now,
    };
    await localDb.cargoItems.put(item);
    await appendAudit(actor, 'CARGO_REGISTERED', 'cargo', item.id, item.cargoReference, `Registered cargo ${item.cargoReference}: ${item.description}.`);
    return item;
  },

  async update(id, patch, actor) {
    assertPermission(actor, 'cargo:manage');
    const existing = await localDb.cargoItems.get(id);
    if (!existing) throw new Error('Cargo item not found.');
    const updated: CargoItem = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await localDb.cargoItems.put(updated);
    return updated;
  },
};

export const localContainerRepository: ContainerRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.containers.toArray();
  },

  async create(input, actor) {
    assertPermission(actor, 'containers:manage');
    const existingDup = await localDb.containers.where('containerNumber').equals(input.containerNumber).first();
    if (existingDup) throw new Error(`Container ${input.containerNumber} already exists.`);
    const now = new Date().toISOString();
    const container: Container = {
      ...input,
      id: generateId(),
      currentWeightKg: 0,
      currentVolumeCbm: 0,
      loadingStatus: 'empty',
      lastInspectedAt: now,
      updatedAt: now,
    };
    await localDb.containers.put(container);
    await appendAudit(actor, 'CONTAINER_CREATED', 'container', container.id, container.containerNumber, `Registered container ${container.containerNumber}.`);
    return container;
  },

  async update(id, patch, actor) {
    assertPermission(actor, 'containers:manage');
    const existing = await localDb.containers.get(id);
    if (!existing) throw new Error('Container not found.');
    const updated: Container = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await localDb.containers.put(updated);
    return updated;
  },

  async assignCargo(containerId, cargoId, actor) {
    assertPermission(actor, 'containers:manage');
    const container = await localDb.containers.get(containerId);
    const cargo = await localDb.cargoItems.get(cargoId);
    if (!container || !cargo) throw new Error('Container or cargo record not found.');
    if (cargo.containerId === containerId) return;

    const check = validateContainerCapacity(container, cargo.weightKg, cargo.volumeCbm);
    if (!check.valid) throw new Error(check.error);

    const now = new Date().toISOString();
    const nextWeight = container.currentWeightKg + cargo.weightKg;
    const nextVolume = container.currentVolumeCbm + cargo.volumeCbm;

    await localDb.containers.update(container.id, {
      currentWeightKg: nextWeight,
      currentVolumeCbm: nextVolume,
      availability: 'in_use',
      loadingStatus: nextVolume / container.maxVolumeCbm >= 0.85 ? 'full' : 'partial',
      updatedAt: now,
    });
    await localDb.cargoItems.update(cargo.id, {
      containerId: container.id,
      status: 'loaded',
      updatedAt: now,
    });

    await appendAudit(
      actor,
      'CONTAINER_CARGO_ASSIGNED',
      'container',
      container.id,
      container.containerNumber,
      `Loaded cargo ${cargo.cargoReference} (${cargo.weightKg} kg, ${cargo.volumeCbm} m³) into ${container.containerNumber}.`
    );
  },

  async unassignCargo(cargoId, actor) {
    assertPermission(actor, 'containers:manage');
    const cargo = await localDb.cargoItems.get(cargoId);
    if (!cargo || !cargo.containerId) return;
    const container = await localDb.containers.get(cargo.containerId);
    const now = new Date().toISOString();

    if (container) {
      const nextWeight = Math.max(0, container.currentWeightKg - cargo.weightKg);
      const nextVolume = Math.max(0, container.currentVolumeCbm - cargo.volumeCbm);
      await localDb.containers.update(container.id, {
        currentWeightKg: nextWeight,
        currentVolumeCbm: nextVolume,
        loadingStatus: nextVolume === 0 ? 'empty' : 'partial',
        availability: nextVolume === 0 ? 'available' : container.availability,
        updatedAt: now,
      });
    }
    await localDb.cargoItems.update(cargo.id, {
      containerId: undefined,
      status: cargo.warehouseId ? 'in_warehouse' : 'registered',
      updatedAt: now,
    });
  },
};

export const localWarehouseRepository: WarehouseRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.warehouses.toArray();
  },

  async listMovements(warehouseId) {
    await ensureLocalDatabaseSeeded();
    const all = await localDb.stockMovements.orderBy('occurredAt').reverse().toArray();
    return warehouseId ? all.filter((m) => m.warehouseId === warehouseId) : all;
  },

  async create(input, actor) {
    assertPermission(actor, 'warehouses:manage');
    const wh: Warehouse = {
      ...input,
      id: generateId(),
      occupiedCapacityCbm: 0,
      updatedAt: new Date().toISOString(),
    };
    await localDb.warehouses.put(wh);
    await appendAudit(actor, 'WAREHOUSE_CREATED', 'warehouse', wh.id, wh.code, `Registered warehouse ${wh.name} (${wh.code}).`);
    return wh;
  },

  async update(id, patch, actor) {
    assertPermission(actor, 'warehouses:manage');
    const existing = await localDb.warehouses.get(id);
    if (!existing) throw new Error('Warehouse not found.');
    const updated: Warehouse = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await localDb.warehouses.put(updated);
    return updated;
  },

  async recordMovement(params, actor) {
    assertPermission(actor, 'warehouses:manage');
    const warehouse = await localDb.warehouses.get(params.warehouseId);
    const cargo = await localDb.cargoItems.get(params.cargoId);
    if (!warehouse || !cargo) throw new Error('Warehouse or cargo item not found.');

    const check = validateWarehouseMovement({
      warehouse,
      movementType: params.movementType,
      currentCargoQuantity: cargo.quantity,
      deltaQuantity: params.quantity,
      deltaVolumeCbm: params.volumeCbm,
    });
    if (!check.valid) throw new Error(check.error);

    const now = new Date().toISOString();
    const nextOccupied =
      params.movementType === 'receive'
        ? warehouse.occupiedCapacityCbm + params.volumeCbm
        : Math.max(0, warehouse.occupiedCapacityCbm - params.volumeCbm);

    await localDb.warehouses.update(warehouse.id, {
      occupiedCapacityCbm: nextOccupied,
      status: nextOccupied / warehouse.totalCapacityCbm >= 0.98 ? 'full' : 'active',
      updatedAt: now,
    });

    await localDb.cargoItems.update(cargo.id, {
      warehouseId: params.movementType === 'receive' ? warehouse.id : undefined,
      status: params.movementType === 'receive' ? 'in_warehouse' : 'registered',
      updatedAt: now,
    });

    const movement: StockMovement = {
      id: generateId(),
      warehouseId: warehouse.id,
      cargoId: cargo.id,
      cargoReference: cargo.cargoReference,
      movementType: params.movementType,
      quantityDelta: params.movementType === 'receive' ? params.quantity : -params.quantity,
      volumeDeltaCbm: params.movementType === 'receive' ? params.volumeCbm : -params.volumeCbm,
      weightDeltaKg: params.movementType === 'receive' ? params.weightKg : -params.weightKg,
      performedBy: actor.name,
      notes: params.notes,
      occurredAt: now,
    };
    await localDb.stockMovements.put(movement);

    if (nextOccupied / warehouse.totalCapacityCbm >= 0.85) {
      await pushNotification({
        category: 'warehouse',
        severity: 'warning',
        title: `Warehouse capacity warning · ${warehouse.code}`,
        message: `${warehouse.name} reached ${Math.round((nextOccupied / warehouse.totalCapacityCbm) * 100)}% storage utilization.`,
        entityType: 'warehouse',
        entityId: warehouse.id,
        linkPath: '/warehouses',
      });
    }

    await appendAudit(
      actor,
      params.movementType === 'receive' ? 'WAREHOUSE_RECEIVE' : 'WAREHOUSE_DISPATCH',
      'warehouse',
      warehouse.id,
      warehouse.code,
      `${params.movementType === 'receive' ? 'Received' : 'Dispatched'} ${params.quantity} units (${params.volumeCbm} m³) of ${cargo.cargoReference}.`
    );

    return movement;
  },
};

export const localFleetRepository: FleetRepository = {
  async listVehicles() {
    await ensureLocalDatabaseSeeded();
    return localDb.vehicles.toArray();
  },

  async listDrivers() {
    await ensureLocalDatabaseSeeded();
    return localDb.drivers.toArray();
  },

  async listCarriers() {
    await ensureLocalDatabaseSeeded();
    return localDb.carriers.toArray();
  },

  async createVehicle(input, actor) {
    assertPermission(actor, 'fleet:manage');
    const vehicle: Vehicle = { ...input, id: generateId(), gpsTrackingConfigured: false };
    await localDb.vehicles.put(vehicle);
    await appendAudit(actor, 'VEHICLE_CREATED', 'vehicle', vehicle.id, vehicle.registrationNumber, `Registered fleet vehicle ${vehicle.registrationNumber}.`);
    return vehicle;
  },

  async updateVehicle(id, patch, actor) {
    assertPermission(actor, 'fleet:manage');
    const existing = await localDb.vehicles.get(id);
    if (!existing) throw new Error('Vehicle not found.');
    const updated = { ...existing, ...patch };
    await localDb.vehicles.put(updated);
    return updated;
  },

  async createCarrier(input, actor) {
    assertPermission(actor, 'carriers:manage');
    const carrier: Carrier = { ...input, id: generateId() };
    await localDb.carriers.put(carrier);
    await appendAudit(actor, 'CARRIER_CREATED', 'carrier', carrier.id, carrier.carrierCode, `Onboarded carrier ${carrier.name}.`);
    return carrier;
  },

  async updateCarrier(id, patch, actor) {
    assertPermission(actor, 'carriers:manage');
    const existing = await localDb.carriers.get(id);
    if (!existing) throw new Error('Carrier not found.');
    const updated = { ...existing, ...patch };
    await localDb.carriers.put(updated);
    return updated;
  },
};

export const localDeliveryRepository: DeliveryRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.deliveries.orderBy('scheduledAt').reverse().toArray();
  },

  async create(input, actor) {
    assertPermission(actor, 'deliveries:manage');
    const shipment = await localDb.shipments.get(input.shipmentId);
    if (!shipment) throw new Error('Referenced shipment does not exist.');
    const delivery: Delivery = {
      ...input,
      id: generateId(),
      deliveryReference: generateDeliveryReference(),
      updatedAt: new Date().toISOString(),
    };
    await localDb.deliveries.put(delivery);
    await appendAudit(actor, 'DELIVERY_CREATED', 'delivery', delivery.id, delivery.deliveryReference, `Created delivery ${delivery.deliveryReference} for shipment ${shipment.reference}.`);
    if (delivery.driverId) {
      await pushNotification({
        category: 'delivery',
        severity: 'info',
        title: `Delivery assigned · ${delivery.deliveryReference}`,
        message: `Assigned final-mile delivery for shipment ${shipment.reference}.`,
        entityType: 'delivery',
        entityId: delivery.id,
        linkPath: '/deliveries',
      });
    }
    return delivery;
  },

  async updateStatus(id, status: DeliveryStatus, details, actor) {
    assertPermission(actor, 'deliveries:manage');
    const existing = await localDb.deliveries.get(id);
    if (!existing) throw new Error('Delivery record not found.');
    const now = new Date().toISOString();
    const updated: Delivery = {
      ...existing,
      ...details,
      status,
      completedAt: status === 'completed' ? now : existing.completedAt,
      updatedAt: now,
    };
    await localDb.deliveries.put(updated);

    if (status === 'completed') {
      const shipment = await localDb.shipments.get(existing.shipmentId);
      if (shipment && shipment.status !== 'delivered' && shipment.status !== 'cancelled') {
        await localDb.shipments.update(shipment.id, {
          status: 'delivered',
          actualArrival: now,
          currentLocation: shipment.destination,
          updatedAt: now,
        });
        await localDb.trackingEvents.put({
          id: generateId(),
          shipmentId: shipment.id,
          trackingNumber: shipment.trackingNumber,
          eventType: 'Delivered',
          status: 'delivered',
          locationName: shipment.destination.name,
          countryCode: shipment.destination.countryCode,
          description: updated.recipientAcknowledgment || `Delivered to ${updated.recipientName}.`,
          occurredAt: now,
          isPublic: true,
          source: 'manual_entry',
        });
      }
      await pushNotification({
        category: 'delivery',
        severity: 'info',
        title: `Delivery completed · ${existing.deliveryReference}`,
        message: `Signed acknowledgment recorded for ${existing.recipientName}.`,
        entityType: 'delivery',
        entityId: existing.id,
        linkPath: '/deliveries',
      });
    }

    await appendAudit(actor, 'DELIVERY_UPDATED', 'delivery', id, existing.deliveryReference, `Updated delivery ${existing.deliveryReference} to ${status}.`);
    return updated;
  },
};

export const localCustomerRepository: CustomerRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.customers.toArray();
  },

  async getById(id) {
    await ensureLocalDatabaseSeeded();
    return localDb.customers.get(id);
  },

  async create(input, actor) {
    assertPermission(actor, 'customers:manage');
    const now = new Date().toISOString();
    const customer: Customer = {
      ...input,
      id: generateId(),
      customerReference: generateCustomerReference(),
      createdAt: now,
      updatedAt: now,
    };
    await localDb.customers.put(customer);
    await appendAudit(actor, 'CUSTOMER_CREATED', 'customer', customer.id, customer.customerReference, `Created customer account ${customer.name}.`);
    return customer;
  },

  async update(id, patch, actor) {
    assertPermission(actor, 'customers:manage');
    const existing = await localDb.customers.get(id);
    if (!existing) throw new Error('Customer not found.');
    const updated: Customer = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await localDb.customers.put(updated);
    await appendAudit(actor, 'CUSTOMER_UPDATED', 'customer', id, existing.customerReference, `Updated customer ${existing.name}.`);
    return updated;
  },

  async deleteIfUnlinked(id, actor) {
    assertPermission(actor, 'customers:manage');
    const existing = await localDb.customers.get(id);
    if (!existing) throw new Error('Customer not found.');
    const shipmentCount = await localDb.shipments.where('customerId').equals(id).count();
    const invoiceCount = await localDb.invoices.where('customerId').equals(id).count();
    if (shipmentCount > 0 || invoiceCount > 0) {
      throw new Error('Cannot delete customer with linked shipments or invoices. Set account status to Inactive instead.');
    }
    await localDb.customers.delete(id);
    await appendAudit(actor, 'CUSTOMER_DELETED', 'customer', id, existing.customerReference, `Deleted unlinked customer ${existing.name}.`);
  },
};

export const localDocumentStorage: DocumentStorage = {
  async list(includeArchived = false) {
    await ensureLocalDatabaseSeeded();
    const docs = await localDb.documents.orderBy('uploadedAt').reverse().toArray();
    return includeArchived ? docs : docs.filter((d) => !d.archived);
  },

  async upload(params, actor) {
    assertPermission(actor, 'documents:upload');
    const check = validateDocumentUpload(params.file);
    if (!check.valid) throw new Error(check.error);

    const safeFileName = sanitizeFileName(params.file.name);
    const id = generateId();
    const doc: LogisticsDocument = {
      id,
      documentReference: generateDocumentReference(),
      title: params.title.trim() || safeFileName,
      fileName: safeFileName,
      mimeType: params.file.type || 'application/octet-stream',
      sizeBytes: params.file.size,
      category: params.category,
      shipmentId: params.shipmentId || undefined,
      customerId: params.customerId || undefined,
      bookingId: params.bookingId || undefined,
      uploadedBy: actor.name,
      isConfidential: params.isConfidential,
      archived: false,
      storageBackend: 'indexeddb_local',
      uploadedAt: new Date().toISOString(),
    };

    await localDb.documents.put(doc);
    await localDb.documentBlobs.put({ documentId: id, blob: params.file });
    await appendAudit(actor, 'DOCUMENT_UPLOADED', 'document', id, doc.documentReference, `Uploaded ${doc.category} "${safeFileName}" (${doc.sizeBytes} bytes).`);
    return doc;
  },

  async download(documentId) {
    await ensureLocalDatabaseSeeded();
    const doc = await localDb.documents.get(documentId);
    if (!doc) throw new Error('Document metadata not found.');
    const blobRec = await localDb.documentBlobs.get(documentId);
    if (!blobRec) throw new Error('Document file payload not available in local storage.');
    return { blob: blobRec.blob, fileName: sanitizeFileName(doc.fileName) };
  },

  async archive(documentId, actor) {
    assertPermission(actor, 'documents:archive');
    const doc = await localDb.documents.get(documentId);
    if (!doc) throw new Error('Document not found.');
    await localDb.documents.update(documentId, { archived: true });
    await appendAudit(actor, 'DOCUMENT_ARCHIVED', 'document', documentId, doc.documentReference, `Archived document ${doc.documentReference}.`);
  },
};

export const localInvoiceRepository: InvoiceRepository = {
  async listInvoices() {
    await ensureLocalDatabaseSeeded();
    return localDb.invoices.orderBy('issuedAt').reverse().toArray();
  },

  async getInvoiceById(id) {
    await ensureLocalDatabaseSeeded();
    return localDb.invoices.get(id);
  },

  async listPayments(invoiceId) {
    await ensureLocalDatabaseSeeded();
    const all = await localDb.payments.orderBy('paidAt').reverse().toArray();
    return invoiceId ? all.filter((p) => p.invoiceId === invoiceId) : all;
  },

  async createInvoice(input, actor) {
    assertPermission(actor, 'invoices:create');
    const totals = calculateInvoiceTotals({
      lineItems: input.lineItems,
      freightChargeMinor: input.freightChargeMinor,
      additionalFeesMinor: input.additionalFeesMinor,
      taxRateBasisPoints: input.taxRateBasisPoints,
      discountMinor: input.discountMinor,
    });

    const invoice: Invoice = {
      ...input,
      id: generateId(),
      invoiceNumber: generateInvoiceNumber(),
      subtotalMinor: totals.subtotalMinor,
      taxMinor: totals.taxMinor,
      totalMinor: totals.totalMinor,
      paidMinor: 0,
      updatedAt: new Date().toISOString(),
    };
    await localDb.invoices.put(invoice);
    await appendAudit(actor, 'INVOICE_CREATED', 'invoice', invoice.id, invoice.invoiceNumber, `Created invoice ${invoice.invoiceNumber} (${invoice.status}).`);
    return invoice;
  },

  async issueInvoice(id, actor) {
    assertPermission(actor, 'invoices:create');
    const inv = await localDb.invoices.get(id);
    if (!inv) throw new Error('Invoice not found.');
    if (inv.status !== 'draft') throw new Error('Only draft invoices can be issued.');
    const updated: Invoice = { ...inv, status: 'issued', updatedAt: new Date().toISOString() };
    await localDb.invoices.put(updated);
    await appendAudit(actor, 'INVOICE_ISSUED', 'invoice', id, inv.invoiceNumber, `Issued invoice ${inv.invoiceNumber}.`);
    return updated;
  },

  async recordPayment(params, actor) {
    assertPermission(actor, 'invoices:record_payment');
    const inv = await localDb.invoices.get(params.invoiceId);
    if (!inv) throw new Error('Invoice not found.');
    const check = validatePaymentAmount(inv, params.amountMinor);
    if (!check.valid) throw new Error(check.error);

    const now = new Date().toISOString();
    const payment: PaymentRecord = {
      id: generateId(),
      paymentReference: generatePaymentReference(),
      invoiceId: inv.id,
      amountMinor: params.amountMinor,
      currency: inv.currency,
      method: params.method,
      recordedBy: actor.name,
      paidAt: now,
      notes: params.notes,
    };
    const nextPaid = inv.paidMinor + params.amountMinor;
    const nextStatus = nextPaid >= inv.totalMinor ? 'paid' : 'partially_paid';

    await localDb.payments.put(payment);
    await localDb.invoices.update(inv.id, {
      paidMinor: nextPaid,
      status: nextStatus,
      updatedAt: now,
    });

    await appendAudit(
      actor,
      'PAYMENT_RECORDED',
      'invoice',
      inv.id,
      inv.invoiceNumber,
      `Recorded payment ${payment.paymentReference} against ${inv.invoiceNumber}.`
    );

    return payment;
  },
};

export const localRoutingProvider: RoutingProvider = {
  async listRoutes(): Promise<LogisticsRoute[]> {
    await ensureLocalDatabaseSeeded();
    return localDb.routes.toArray();
  },
  async getRouteById(id: string) {
    await ensureLocalDatabaseSeeded();
    return localDb.routes.get(id);
  },
};

export const localNotificationRepository: NotificationRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.notifications.orderBy('createdAt').reverse().toArray();
  },
  async markRead(id) {
    await localDb.notifications.update(id, { read: true });
  },
  async markAllRead() {
    const all = await localDb.notifications.toArray();
    await Promise.all(all.filter((n) => !n.read).map((n) => localDb.notifications.update(n.id, { read: true })));
  },
};

export const localAuditRepository: AuditRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.auditLogs.orderBy('timestamp').reverse().toArray();
  },
};

export const localUserRepository: UserRepository = {
  async list() {
    await ensureLocalDatabaseSeeded();
    return localDb.users.toArray();
  },
  async updateRole(userId, role, actor) {
    assertPermission(actor, 'users:manage');
    const existing = await localDb.users.get(userId);
    if (!existing) throw new Error('User account not found.');
    const updated = { ...existing, role };
    await localDb.users.put(updated);
    await appendAudit(actor, 'USER_ROLE_CHANGED', 'user', userId, existing.email, `Changed role for ${existing.name} from ${existing.role} to ${role}.`);
    return updated;
  },
  async create(input, actor) {
    assertPermission(actor, 'users:manage');
    const user: UserAccount = {
      ...input,
      id: generateId(),
      lastActiveAt: new Date().toISOString(),
    };
    await localDb.users.put(user);
    await appendAudit(actor, 'USER_CREATED', 'user', user.id, user.email, `Provisioned user ${user.name} (${user.role}).`);
    return user;
  },
};

export const localSettingsRepository: SettingsRepository = {
  async get() {
    await ensureLocalDatabaseSeeded();
    const s = await localDb.settings.get('singleton');
    if (!s) throw new Error('Settings missing from local database.');
    return s;
  },
  async update(patch, actor) {
    assertPermission(actor, 'settings:manage');
    const current = await this.get();
    const updated: AppSettings = { ...current, ...patch, id: 'singleton', updatedAt: new Date().toISOString() };
    await localDb.settings.put(updated);
    await appendAudit(actor, 'SETTINGS_UPDATED', 'settings', 'singleton', 'SYSTEM_SETTINGS', `Updated global platform configuration.`);
    return updated;
  },
  async resetDemoDatabase() {
    await resetLocalDatabaseToDemo();
  },
};
