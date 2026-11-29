import { getSupabaseClient, getSupabaseConfigError, isSupabaseConfigured } from '../lib/supabase';

type NgeniusCreatePaymentResponse = {
  paymentUrl?: unknown;
  orderReference?: unknown;
};

/**
 * Starts a hosted N-Genius payment page. The browser never receives an API key;
 * the request is signed by the Supabase Edge Function using server secrets.
 */
export async function startNgeniusHostedPayment(paymentReference: string) {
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
  if (typeof response.paymentUrl !== 'string' || !/^https:\/\//i.test(response.paymentUrl)) {
    throw new Error('The payment provider did not return a secure payment URL.');
  }

  return {
    paymentUrl: response.paymentUrl,
    orderReference: typeof response.orderReference === 'string' ? response.orderReference : paymentReference,
  };
}
