export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function randomAlphaNum(length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  const array = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(array);
    for (let i = 0; i < length; i++) {
      result += chars[array[i] % chars.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      result += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return result;
}

export function generateShipmentReference(prefix = 'SHP'): string {
  const year = new Date().getUTCFullYear();
  return `${prefix.toUpperCase()}-${year}-${randomAlphaNum(6)}`;
}

export function generateTrackingNumber(): string {
  return `MRD-${randomAlphaNum(4)}-${randomAlphaNum(4)}-${randomAlphaNum(2)}`;
}

export function generateBookingReference(): string {
  const year = new Date().getUTCFullYear();
  return `BKG-${year}-${randomAlphaNum(5)}`;
}

export function generateQuotationReference(): string {
  const year = new Date().getUTCFullYear();
  return `QT-${year}-${randomAlphaNum(5)}`;
}

export function generateCargoReference(): string {
  return `CRG-${randomAlphaNum(6)}`;
}

export function generateDeliveryReference(): string {
  return `DEL-${randomAlphaNum(6)}`;
}

export function generateCustomerReference(): string {
  return `CUS-${randomAlphaNum(5)}`;
}

export function generateInvoiceNumber(): string {
  const year = new Date().getUTCFullYear();
  return `INV-${year}-${randomAlphaNum(5)}`;
}

export function generatePaymentReference(): string {
  return `PAY-${randomAlphaNum(7)}`;
}

export function generateDocumentReference(): string {
  return `DOC-${randomAlphaNum(6)}`;
}
