import { getSupabaseClient, getSupabaseConfigError, isSupabaseConfigured } from '../lib/supabase';
import { isTrustedNgeniusUrl } from '../../supabase/functions/_shared/ngenius';
import type { InvoiceData } from '../lib/invoice';

export const isNgeniusCheckoutEnabled = () => import.meta.env.VITE_NGENIUS_PAYMENTS_ENABLED === 'true';
export type NgeniusPaymentResult = {
  status: 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';
  environment: 'sandbox' | 'live';
  invoice: InvoiceData;
};

export async function getNgeniusPaymentStatus(paymentReference: string): Promise<NgeniusPaymentResult> {
  const { data, error } = await getSupabaseClient().functions.invoke('ngenius-payment-status', { body: { paymentReference } });
  if (error) throw new Error('Payment verification is unavailable.');
  if (!data || !['paid', 'pending', 'failed', 'cancelled', 'refunded'].includes(data.status) || !['sandbox', 'live'].includes(data.environment)
    || data.invoice?.orderNumber !== paymentReference || !Array.isArray(data.invoice.items)
    || (data.status === 'paid') !== (data.invoice.paymentStatus === 'paid')) throw new Error('Invalid payment verification response.');
  return data as NgeniusPaymentResult;
}

type NgeniusCreatePaymentResponse = {
  paymentUrl?: unknown;
  orderReference?: unknown;
};

/**
 * Starts a hosted N-Genius payment page. The browser never receives an API key;
 * the request is signed by the Supabase Edge Function using server secrets.
 */
export async function startNgeniusHostedPayment(paymentReference: string) {
  if (!isNgeniusCheckoutEnabled()) throw new Error('Online payment is not enabled yet.');
  if (!isSupabaseConfigured()) {
    throw new Error(getSupabaseConfigError());
  }

  const client = getSupabaseClient();
  const { data, error } = await client.functions.invoke('ngenius-create-payment', {
    body: { paymentReference },
  });

  if (error) {
    throw new Error(error.message || 'Unable to start the secure payment page.');
  }

  const response = (data ?? {}) as NgeniusCreatePaymentResponse;
  if (!isTrustedNgeniusUrl(response.paymentUrl)) {
    throw new Error('The payment provider did not return a secure payment URL.');
  }

  return {
    paymentUrl: response.paymentUrl,
    orderReference: typeof response.orderReference === 'string' ? response.orderReference : paymentReference,
  };
}
