import { createWebCheckoutReference } from './webCheckoutDraft';
import type { InvoiceData } from './invoice';

const KEY = 'riq.checkout-attempt.v1';
export type CheckoutAttempt = {
  cartKey: string;
  reference: string;
  confirmedChannel?: 'email' | 'whatsapp';
  invoiceSnapshot?: InvoiceData;
};

function isInvoiceSnapshot(value: unknown): value is InvoiceData {
  if (!value || typeof value !== 'object') return false;
  const invoice = value as InvoiceData;
  return ['invoiceNumber', 'orderNumber', 'customerName', 'customerPhone', 'customerAddress', 'paymentMethod'].every((key) => typeof invoice[key as keyof InvoiceData] === 'string')
    && ['paid', 'unpaid', 'pending_verification'].includes(invoice.paymentStatus)
    && typeof invoice.issuedAt === 'string'
    && ['subtotal', 'deliveryFee', 'discount', 'total'].every((key) => Number.isFinite(invoice[key as keyof InvoiceData]))
    && Array.isArray(invoice.items)
    && invoice.items.every((item) => item && typeof item.name === 'string' && Number.isFinite(item.quantity) && Number.isFinite(item.unitPrice) && Number.isFinite(item.lineTotal));
}

export function getCheckoutAttempt(cartKey: string): CheckoutAttempt {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as CheckoutAttempt | null;
    if (saved?.cartKey === cartKey && typeof saved.reference === 'string') {
      // Storage can be stale or edited locally. Keep the deduplication reference,
      // but do not let malformed receipt data break the completed-order screen.
      return { ...saved, invoiceSnapshot: isInvoiceSnapshot(saved.invoiceSnapshot) ? saved.invoiceSnapshot : undefined };
    }
  } catch { /* Storage restrictions must not prevent checkout. */ }
  const attempt = { cartKey, reference: createWebCheckoutReference() };
  saveCheckoutAttempt(attempt);
  return attempt;
}

export function saveCheckoutAttempt(attempt: CheckoutAttempt) {
  try { sessionStorage.setItem(KEY, JSON.stringify(attempt)); } catch { /* Keep the in-memory attempt. */ }
}

export function clearCheckoutAttempt() {
  try { sessionStorage.removeItem(KEY); } catch { /* Keep checkout usable. */ }
}
