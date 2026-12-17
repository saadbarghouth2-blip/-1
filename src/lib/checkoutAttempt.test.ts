import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCheckoutAttempt, getCheckoutAttempt, saveCheckoutAttempt } from './checkoutAttempt';
import type { InvoiceData } from './invoice';

describe('checkout attempt deduplication', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
  });

  it('reuses the reference and completed confirmation after a page reload', () => {
    const attempt = getCheckoutAttempt('cart-a');
    expect(getCheckoutAttempt('cart-a').reference).toBe(attempt.reference);
    saveCheckoutAttempt({ ...attempt, confirmedChannel: 'email' });
    expect(getCheckoutAttempt('cart-a')).toEqual({ ...attempt, confirmedChannel: 'email' });
  });

  it('allows a new order after acknowledgement or a change in cart', () => {
    const first = getCheckoutAttempt('cart-a');
    expect(getCheckoutAttempt('cart-b').reference).not.toBe(first.reference);
    clearCheckoutAttempt();
    expect(getCheckoutAttempt('cart-a').reference).not.toBe(first.reference);
  });

  it('retains the confirmed invoice snapshot independently of later form changes', () => {
    const attempt = getCheckoutAttempt('cart-a');
    const invoice: InvoiceData = { invoiceNumber: 'INV-123', orderNumber: attempt.reference, issuedAt: '2026-12-17T12:00:00Z', customerName: 'Original customer', customerPhone: '0500000000', customerAddress: 'Riyadh', paymentMethod: 'Cash', paymentStatus: 'unpaid', items: [{ name: 'Water', quantity: 2, unitPrice: 10, lineTotal: 20 }], subtotal: 20, deliveryFee: 5, discount: 0, total: 25 };
    saveCheckoutAttempt({ ...attempt, confirmedChannel: 'email', invoiceSnapshot: invoice });
    invoice.customerName = 'Changed after confirmation';
    expect(getCheckoutAttempt('cart-a').invoiceSnapshot?.customerName).toBe('Original customer');
    expect(getCheckoutAttempt('cart-a').invoiceSnapshot?.total).toBe(25);
  });

  it('recovers from invalid stored state', () => {
    sessionStorage.setItem('riq.checkout-attempt.v1', '{broken');
    expect(getCheckoutAttempt('cart-a').reference).toBeTruthy();
  });

  it('ignores malformed saved receipt data without losing the completed reference', () => {
    sessionStorage.setItem('riq.checkout-attempt.v1', JSON.stringify({ cartKey: 'cart-a', reference: 'existing-reference', confirmedChannel: 'email', invoiceSnapshot: { items: 'broken' } }));
    expect(getCheckoutAttempt('cart-a')).toMatchObject({ reference: 'existing-reference', confirmedChannel: 'email' });
    expect(getCheckoutAttempt('cart-a').invoiceSnapshot).toBeUndefined();
  });
});
