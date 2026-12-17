import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCheckoutAttempt, getCheckoutAttempt, saveCheckoutAttempt } from './checkoutAttempt';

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

  it('recovers from invalid stored state', () => {
    sessionStorage.setItem('riq.checkout-attempt.v1', '{broken');
    expect(getCheckoutAttempt('cart-a').reference).toBeTruthy();
  });
});
