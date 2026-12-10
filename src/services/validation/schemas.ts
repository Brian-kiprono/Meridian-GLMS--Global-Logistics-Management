import { z } from 'zod';

export const geoLocationSchema = z.object({
  name: z.string().min(2, 'Location name is required').max(120),
  city: z.string().min(2, 'City is required').max(80),
  countryCode: z.string().length(2, 'ISO 2-letter country code required').toUpperCase(),
  portOrHubCode: z.string().max(16).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const shipmentFormSchema = z
  .object({
    title: z.string().min(3, 'Shipment title must be at least 3 characters').max(160),
    customerId: z.string().min(1, 'Customer selection is required'),
    senderName: z.string().min(2, 'Sender name is required').max(120),
    senderAddress: z.string().min(4, 'Sender address is required').max(240),
    recipientName: z.string().min(2, 'Recipient name is required').max(120),
    recipientAddress: z.string().min(4, 'Recipient address is required').max(240),
    origin: geoLocationSchema,
    destination: geoLocationSchema,
    shipmentType: z.enum(['import', 'export', 'domestic', 'cross_trade']),
    transportMode: z.enum(['ocean', 'air', 'road', 'rail', 'multimodal']),
    cargoDescription: z.string().min(3, 'Cargo description is required').max(240),
    cargoWeightKg: z.number().positive('Weight must be positive').max(500000),
    cargoVolumeCbm: z.number().positive('Volume must be positive').max(5000),
    packageCount: z.number().int().positive('Package count must be at least 1').max(100000),
    containerId: z.string().optional(),
    carrierId: z.string().optional(),
    expectedDeparture: z.string().min(1, 'Expected departure is required'),
    expectedArrival: z.string().min(1, 'Expected arrival is required'),
    shippingCostMinor: z.number().int().nonnegative(),
    currency: z.enum(['USD', 'EUR', 'GBP', 'JPY', 'SGD', 'AED', 'CNY', 'CAD', 'AUD', 'CHF', 'BRL', 'INR']),
    priority: z.enum(['standard', 'express', 'critical']),
    specialInstructions: z.string().max(500).optional(),
    internalNotes: z.string().max(500).optional(),
  })
  .refine(
    (data) => new Date(data.expectedArrival).getTime() >= new Date(data.expectedDeparture).getTime(),
    {
      message: 'Expected arrival must be on or after expected departure',
      path: ['expectedArrival'],
    }
  );

export const freightBookingSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  carrierId: z.string().optional(),
  origin: geoLocationSchema,
  destination: geoLocationSchema,
  transportMode: z.enum(['ocean', 'air', 'road', 'rail', 'multimodal']),
  cargoDescription: z.string().min(3, 'Cargo description is required').max(240),
  weightKg: z.number().positive('Weight must be positive'),
  volumeCbm: z.number().positive('Volume must be positive'),
  incoterm: z.enum(['FOB', 'CIF', 'EXW', 'DDP', 'DAP']),
  currency: z.enum(['USD', 'EUR', 'GBP', 'JPY', 'SGD', 'AED', 'CNY', 'CAD', 'AUD', 'CHF', 'BRL', 'INR']),
  scheduledDeparture: z.string().min(1, 'Scheduled departure is required'),
  notes: z.string().max(400).optional(),
});

export const customerSchema = z.object({
  name: z.string().min(2, 'Customer or organization name is required').max(160),
  type: z.enum(['corporate', 'individual', 'importer', 'exporter', 'partner']),
  contactName: z.string().min(2, 'Primary contact name is required').max(120),
  email: z.string().email('Valid email address required'),
  phone: z.string().min(6, 'Valid phone number required').max(40),
  address: z.string().min(4, 'Business address is required').max(240),
  countryCode: z.string().length(2, 'ISO 2-letter country code required').toUpperCase(),
  taxId: z.string().max(50).optional(),
  accountStatus: z.enum(['active', 'on_hold', 'inactive']),
  notes: z.string().max(500).optional(),
});

export const containerSchema = z.object({
  containerNumber: z
    .string()
    .regex(/^[A-Z]{4}\d{7}$/, 'Container number must follow ISO 6346 format (e.g., MRDU4029184)'),
  type: z.enum([
    '20ft_standard',
    '40ft_standard',
    '40ft_high_cube',
    'refrigerated_40ft',
    'open_top_20ft',
    'flat_rack_40ft',
  ]),
  currentLocation: z.string().min(2).max(120),
  availability: z.enum(['available', 'reserved', 'in_use', 'maintenance']),
  inspectionStatus: z.enum(['passed', 'pending', 'flagged']),
});

export const warehouseSchema = z.object({
  code: z.string().min(2).max(20).toUpperCase(),
  name: z.string().min(3).max(140),
  city: z.string().min(2).max(80),
  countryCode: z.string().length(2).toUpperCase(),
  address: z.string().min(4).max(240),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  totalCapacityCbm: z.number().positive(),
  storageZones: z.array(z.string().min(1)).min(1),
  managerName: z.string().min(2).max(100),
});

export const csvShipmentImportRowSchema = z.object({
  title: z.string().min(3),
  customerName: z.string().min(2),
  originCity: z.string().min(2),
  destinationCity: z.string().min(2),
  transportMode: z.enum(['ocean', 'air', 'road', 'rail', 'multimodal']),
  cargoDescription: z.string().min(2),
  cargoWeightKg: z.number().positive(),
  cargoVolumeCbm: z.number().positive(),
  packageCount: z.number().int().positive(),
  currency: z.enum(['USD', 'EUR', 'GBP', 'JPY', 'SGD', 'AED', 'CNY', 'CAD', 'AUD', 'CHF', 'BRL', 'INR']),
  shippingCostMajor: z.number().nonnegative(),
});
