import { CURRENCIES } from '../config/logistics';
import { CurrencyCode, InvoiceLineItem } from '../types/domain';

export function getCurrencyMeta(code: CurrencyCode) {
  return CURRENCIES.find((c) => c.code === code) ?? { code: 'USD' as CurrencyCode, symbol: '$', name: 'US Dollar', decimals: 2 };
}

export function toMinorUnits(majorAmount: number, currency: CurrencyCode): number {
  const { decimals } = getCurrencyMeta(currency);
  const factor = Math.pow(10, decimals);
  return Math.round((Number.isFinite(majorAmount) ? majorAmount : 0) * factor);
}

export function fromMinorUnits(minorAmount: number, currency: CurrencyCode): number {
  const { decimals } = getCurrencyMeta(currency);
  const factor = Math.pow(10, decimals);
  return minorAmount / factor;
}

export function formatMoney(minorAmount: number, currency: CurrencyCode): string {
  const { decimals } = getCurrencyMeta(currency);
  const major = fromMinorUnits(minorAmount, currency);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(decimals)}`;
  }
}

export function calculateInvoiceTotals(params: {
  lineItems: Array<Pick<InvoiceLineItem, 'quantity' | 'unitPriceMinor'>>;
  freightChargeMinor: number;
  additionalFeesMinor: number;
  taxRateBasisPoints: number;
  discountMinor: number;
}): {
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
} {
  const itemsTotal = params.lineItems.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.unitPriceMinor),
    0
  );
  const grossSubtotal = itemsTotal + params.freightChargeMinor + params.additionalFeesMinor;
  const clampedDiscount = Math.min(Math.max(0, params.discountMinor), grossSubtotal);
  const taxableBase = Math.max(0, grossSubtotal - clampedDiscount);
  const taxMinor = Math.round((taxableBase * Math.max(0, params.taxRateBasisPoints)) / 10000);
  const totalMinor = taxableBase + taxMinor;

  return {
    subtotalMinor: grossSubtotal,
    taxMinor,
    totalMinor,
  };
}
