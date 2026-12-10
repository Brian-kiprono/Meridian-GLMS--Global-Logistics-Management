import {
  ContainerType,
  CurrencyCode,
  DocumentCategory,
  GeoLocation,
  ShipmentStatus,
  TransportMode,
} from '../types/domain';

export interface CountrySpec {
  code: string;
  name: string;
  dialCode: string;
  region: 'Europe' | 'North America' | 'Asia Pacific' | 'Middle East' | 'Latin America' | 'Africa';
}

export const COUNTRIES: CountrySpec[] = [
  { code: 'NL', name: 'Netherlands', dialCode: '+31', region: 'Europe' },
  { code: 'DE', name: 'Germany', dialCode: '+49', region: 'Europe' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', region: 'Europe' },
  { code: 'BE', name: 'Belgium', dialCode: '+32', region: 'Europe' },
  { code: 'US', name: 'United States', dialCode: '+1', region: 'North America' },
  { code: 'CA', name: 'Canada', dialCode: '+1', region: 'North America' },
  { code: 'MX', name: 'Mexico', dialCode: '+52', region: 'North America' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', region: 'Asia Pacific' },
  { code: 'CN', name: 'China', dialCode: '+86', region: 'Asia Pacific' },
  { code: 'JP', name: 'Japan', dialCode: '+81', region: 'Asia Pacific' },
  { code: 'KR', name: 'South Korea', dialCode: '+82', region: 'Asia Pacific' },
  { code: 'AU', name: 'Australia', dialCode: '+61', region: 'Asia Pacific' },
  { code: 'IN', name: 'India', dialCode: '+91', region: 'Asia Pacific' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', region: 'Middle East' },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966', region: 'Middle East' },
  { code: 'BR', name: 'Brazil', dialCode: '+55', region: 'Latin America' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', region: 'Africa' },
  { code: 'EG', name: 'Egypt', dialCode: '+20', region: 'Africa' },
  { code: 'CH', name: 'Switzerland', dialCode: '+41', region: 'Europe' },
];

export const CURRENCIES: Array<{ code: CurrencyCode; symbol: string; name: string; decimals: number }> = [
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', decimals: 2 },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', decimals: 2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc', decimals: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
];

export const TIMEZONES: string[] = [
  'UTC',
  'Europe/Amsterdam',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Dubai',
  'Australia/Sydney',
];

export const GLOBAL_HUBS: GeoLocation[] = [
  { name: 'Port of Rotterdam (Maasvlakte II)', city: 'Rotterdam', countryCode: 'NL', portOrHubCode: 'NLRTM', lat: 51.9489, lng: 4.1422 },
  { name: 'Port of Singapore (Tuas Mega Port)', city: 'Singapore', countryCode: 'SG', portOrHubCode: 'SGSIN', lat: 1.2644, lng: 103.621 },
  { name: 'Port of Shanghai (Yangshan)', city: 'Shanghai', countryCode: 'CN', portOrHubCode: 'CNSHA', lat: 30.6267, lng: 122.0631 },
  { name: 'Port of Hamburg (Eurogate)', city: 'Hamburg', countryCode: 'DE', portOrHubCode: 'DEHAM', lat: 53.5236, lng: 9.9355 },
  { name: 'Port of Los Angeles (APM Pier 400)', city: 'Los Angeles', countryCode: 'US', portOrHubCode: 'USLAX', lat: 33.7288, lng: -118.262 },
  { name: 'Port of New York & New Jersey', city: 'Newark', countryCode: 'US', portOrHubCode: 'USNYC', lat: 40.6681, lng: -74.1489 },
  { name: 'Jebel Ali Port Terminal 3', city: 'Dubai', countryCode: 'AE', portOrHubCode: 'AEJEA', lat: 24.9857, lng: 55.0273 },
  { name: 'Port of Yokohama', city: 'Yokohama', countryCode: 'JP', portOrHubCode: 'JPYOK', lat: 35.4437, lng: 139.65 },
  { name: 'Frankfurt CargoCity South (FRA)', city: 'Frankfurt', countryCode: 'DE', portOrHubCode: 'DEFRA', lat: 50.0379, lng: 8.5622 },
  { name: 'Singapore Changi Airfreight Centre', city: 'Singapore', countryCode: 'SG', portOrHubCode: 'SGSIN-AIR', lat: 1.3644, lng: 103.9915 },
  { name: 'Chicago O’Hare Logistics Hub', city: 'Chicago', countryCode: 'US', portOrHubCode: 'USORD', lat: 41.9742, lng: -87.9073 },
  { name: 'Port of Santos Container Terminal', city: 'Santos', countryCode: 'BR', portOrHubCode: 'BRSSZ', lat: -23.9608, lng: -46.3106 },
  { name: 'Port of Antwerp-Bruges', city: 'Antwerp', countryCode: 'BE', portOrHubCode: 'BEANR', lat: 51.2602, lng: 4.3711 },
  { name: 'Port of Busan New Port', city: 'Busan', countryCode: 'KR', portOrHubCode: 'KRPUS', lat: 35.0753, lng: 128.8358 },
];

export const CONTAINER_SPECS: Record<
  ContainerType,
  { label: string; shortLabel: string; maxWeightKg: number; maxVolumeCbm: number }
> = {
  '20ft_standard': { label: '20ft Standard Dry', shortLabel: "20' DC", maxWeightKg: 28200, maxVolumeCbm: 33.2 },
  '40ft_standard': { label: '40ft Standard Dry', shortLabel: "40' DC", maxWeightKg: 28750, maxVolumeCbm: 67.7 },
  '40ft_high_cube': { label: '40ft High Cube', shortLabel: "40' HC", maxWeightKg: 28560, maxVolumeCbm: 76.3 },
  refrigerated_40ft: { label: '40ft Refrigerated (Reefer)', shortLabel: "40' RF", maxWeightKg: 29520, maxVolumeCbm: 67.5 },
  open_top_20ft: { label: '20ft Open Top', shortLabel: "20' OT", maxWeightKg: 28130, maxVolumeCbm: 32.5 },
  flat_rack_40ft: { label: '40ft Flat Rack', shortLabel: "40' FR", maxWeightKg: 40000, maxVolumeCbm: 62.0 },
};

export const TRANSPORT_MODE_LABELS: Record<TransportMode, string> = {
  ocean: 'Ocean Freight',
  air: 'Air Freight',
  road: 'Road Freight',
  rail: 'Rail Freight',
  multimodal: 'Multimodal',
};

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  draft: 'Draft',
  pending_confirmation: 'Pending Confirmation',
  booked: 'Booked',
  received: 'Received',
  processing: 'Processing',
  ready_for_dispatch: 'Ready for Dispatch',
  dispatched: 'Dispatched',
  in_transit: 'In Transit',
  at_port: 'At Port',
  customs_clearance: 'Customs Clearance',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  delayed: 'Delayed',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

export const ALLOWED_SHIPMENT_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  draft: ['pending_confirmation', 'booked', 'cancelled'],
  pending_confirmation: ['booked', 'on_hold', 'cancelled'],
  booked: ['received', 'on_hold', 'cancelled'],
  received: ['processing', 'ready_for_dispatch', 'on_hold', 'cancelled'],
  processing: ['ready_for_dispatch', 'on_hold', 'cancelled'],
  ready_for_dispatch: ['dispatched', 'on_hold', 'cancelled'],
  dispatched: ['in_transit', 'at_port', 'delayed', 'on_hold'],
  in_transit: ['at_port', 'customs_clearance', 'out_for_delivery', 'delayed', 'on_hold'],
  at_port: ['customs_clearance', 'in_transit', 'delayed', 'on_hold'],
  customs_clearance: ['out_for_delivery', 'in_transit', 'delayed', 'on_hold'],
  out_for_delivery: ['delivered', 'delayed', 'on_hold'],
  delivered: [],
  delayed: ['in_transit', 'at_port', 'customs_clearance', 'out_for_delivery', 'delivered', 'on_hold'],
  on_hold: ['pending_confirmation', 'booked', 'processing', 'ready_for_dispatch', 'in_transit', 'customs_clearance', 'cancelled'],
  cancelled: [],
};

export const SAMPLE_FREIGHT_RATE_MINOR_PER_KG: Record<TransportMode, { baseMinor: number; perKgMinor: number; perCbmMinor: number }> = {
  ocean: { baseMinor: 45000, perKgMinor: 35, perCbmMinor: 8500 },
  air: { baseMinor: 95000, perKgMinor: 420, perCbmMinor: 24000 },
  road: { baseMinor: 28000, perKgMinor: 55, perCbmMinor: 6000 },
  rail: { baseMinor: 38000, perKgMinor: 45, perCbmMinor: 7200 },
  multimodal: { baseMinor: 65000, perKgMinor: 110, perCbmMinor: 11500 },
};

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  bill_of_lading: 'Bill of Lading',
  air_waybill: 'Air Waybill',
  commercial_invoice: 'Commercial Invoice',
  packing_list: 'Packing List',
  customs_declaration: 'Customs Declaration',
  delivery_note: 'Delivery Note',
  proof_of_delivery: 'Proof of Delivery',
  insurance_certificate: 'Insurance Certificate',
  shipping_instructions: 'Shipping Instructions',
  other: 'Supporting Document',
};

export const FILE_UPLOAD_CONSTRAINTS = {
  maxSizeBytes: 10 * 1024 * 1024, // 10 MB
  allowedMimeTypes: [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'text/csv',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  allowedExtensions: ['.pdf', '.png', '.jpg', '.jpeg', '.csv', '.txt', '.docx', '.xlsx'],
};

export const CONTAINER_ALERT_UTILIZATION_THRESHOLD = 0.85;
export const WAREHOUSE_ALERT_UTILIZATION_THRESHOLD = 0.85;
export const EXPIRY_ALERT_DAYS = 30;
export const DEFAULT_PAGE_SIZE = 10;
