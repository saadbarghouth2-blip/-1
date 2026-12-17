import { createWebCheckoutReference } from './webCheckoutDraft';

const KEY = 'riq.checkout-attempt.v1';
export type CheckoutAttempt = {
  cartKey: string;
  reference: string;
  confirmedChannel?: 'email' | 'whatsapp';
};

export function getCheckoutAttempt(cartKey: string): CheckoutAttempt {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as CheckoutAttempt | null;
    if (saved?.cartKey === cartKey && typeof saved.reference === 'string') return saved;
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
