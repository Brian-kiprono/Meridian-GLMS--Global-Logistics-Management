import { buildDemoSeedData } from '../../data/seed/demoData';
import { localDb } from './db';

let initPromise: Promise<void> | null = null;

export async function ensureLocalDatabaseSeeded(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const existingSettings = await localDb.settings.get('singleton');
    if (existingSettings) {
      return;
    }
    await seedAllDemoTables();
  })();

  return initPromise;
}

export async function resetLocalDatabaseToDemo(): Promise<void> {
  await localDb.transaction(
    'rw',
    [
      localDb.shipments,
      localDb.trackingEvents,
      localDb.freightBookings,
      localDb.cargoItems,
      localDb.containers,
      localDb.warehouses,
      localDb.stockMovements,
      localDb.vehicles,
      localDb.drivers,
      localDb.carriers,
      localDb.deliveries,
      localDb.customers,
      localDb.documents,
      localDb.documentBlobs,
      localDb.invoices,
      localDb.payments,
      localDb.users,
      localDb.notifications,
      localDb.auditLogs,
      localDb.settings,
      localDb.syncQueue,
      localDb.routes,
    ],
    async () => {
      await Promise.all([
        localDb.shipments.clear(),
        localDb.trackingEvents.clear(),
        localDb.freightBookings.clear(),
        localDb.cargoItems.clear(),
        localDb.containers.clear(),
        localDb.warehouses.clear(),
        localDb.stockMovements.clear(),
        localDb.vehicles.clear(),
        localDb.drivers.clear(),
        localDb.carriers.clear(),
        localDb.deliveries.clear(),
        localDb.customers.clear(),
        localDb.documents.clear(),
        localDb.documentBlobs.clear(),
        localDb.invoices.clear(),
        localDb.payments.clear(),
        localDb.users.clear(),
        localDb.notifications.clear(),
        localDb.auditLogs.clear(),
        localDb.settings.clear(),
        localDb.syncQueue.clear(),
        localDb.routes.clear(),
      ]);
      await seedAllDemoTables();
    }
  );
  initPromise = Promise.resolve();
}

async function seedAllDemoTables(): Promise<void> {
  const seed = buildDemoSeedData();

  await localDb.settings.put(seed.settings);
  await localDb.users.bulkPut(seed.users);
  await localDb.customers.bulkPut(seed.customers);
  await localDb.carriers.bulkPut(seed.carriers);
  await localDb.warehouses.bulkPut(seed.warehouses);
  await localDb.containers.bulkPut(seed.containers);
  await localDb.routes.bulkPut(seed.routes);
  await localDb.shipments.bulkPut(seed.shipments);
  await localDb.trackingEvents.bulkPut(seed.trackingEvents);
  await localDb.freightBookings.bulkPut(seed.freightBookings);
  await localDb.cargoItems.bulkPut(seed.cargoItems);
  await localDb.stockMovements.bulkPut(seed.stockMovements);
  await localDb.drivers.bulkPut(seed.drivers);
  await localDb.vehicles.bulkPut(seed.vehicles);
  await localDb.deliveries.bulkPut(seed.deliveries);
  await localDb.documents.bulkPut(seed.documents);
  await localDb.invoices.bulkPut(seed.invoices);
  await localDb.payments.bulkPut(seed.payments);
  await localDb.notifications.bulkPut(seed.notifications);
  await localDb.auditLogs.bulkPut(seed.auditLogs);

  // Seed realistic text blobs for sample documents so downloads work immediately
  const docBlobs = seed.documents.map((doc) => ({
    documentId: doc.id,
    blob: new Blob(
      [
        `MERIDIAN GLMS — DEMONSTRATION LOGISTICS DOCUMENT\n` +
          `==================================================\n` +
          `Document Ref : ${doc.documentReference}\n` +
          `Title        : ${doc.title}\n` +
          `Category     : ${doc.category}\n` +
          `Uploaded By  : ${doc.uploadedBy}\n` +
          `Uploaded At  : ${doc.uploadedAt}\n` +
          `Confidential : ${doc.isConfidential ? 'YES' : 'NO'}\n` +
          `\n[Local Demo Mode Artifact — Not a live customs filing]\n`,
      ],
      { type: 'text/plain;charset=utf-8' }
    ),
  }));
  await localDb.documentBlobs.bulkPut(docBlobs);
}
