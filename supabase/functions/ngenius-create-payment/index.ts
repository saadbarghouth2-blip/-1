import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

type CreatePaymentInput = { paymentReference?: unknown };

type NgeniusTokenResponse = { access_token?: unknown };
type NgeniusOrderResponse = {
  reference?: unknown;
  _links?: { payment?: { href?: unknown } };
};

function environmentBaseUrl(environment: string) {
  return environment === 'live'
    ? 'https://api-gateway.ksa.ngenius-payments.com'
    : 'https://api-gateway.sandbox.ksa.ngenius-payments.com';
}

function minorSar(value: unknown) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('NGENIUS_API_KEY');
  const outletReference = Deno.env.get('NGENIUS_OUTLET_REFERENCE');
  const siteUrl = Deno.env.get('NGENIUS_SITE_URL');
  const environment = Deno.env.get('NGENIUS_ENVIRONMENT') === 'live' ? 'live' : 'sandbox';
  const realm = Deno.env.get('NGENIUS_REALM') ?? 'NIARABIA';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !apiKey || !outletReference || !siteUrl) {
    return jsonResponse({ error: 'N-Genius payment configuration is incomplete.' }, 503);
  }

  const bearer = request.headers.get('authorization') ?? '';
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: bearer } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return jsonResponse({ error: 'Unauthenticated checkout session.' }, 401);

  let body: CreatePaymentInput;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }
  const paymentReference = typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
  if (!paymentReference || paymentReference.length > 120) {
    return jsonResponse({ error: 'A valid payment reference is required.' }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: order, error: orderError } = await adminClient
    .from('orders')
    .select('id, payment_reference, customer_email, final_total, locale')
    .eq('payment_reference', paymentReference)
    .eq('user_id', userData.user.id)
    .maybeSingle();
  if (orderError || !order) return jsonResponse({ error: 'The checkout order was not found.' }, 404);

  const amount = minorSar(order.final_total);
  if (!amount) return jsonResponse({ error: 'The order amount is invalid.' }, 422);

  const baseUrl = environmentBaseUrl(environment);
  const tokenResponse = await fetch(`${baseUrl}/identity/auth/access-token`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.ni-identity.v1+json',
      'Content-Type': 'application/vnd.ni-identity.v1+json',
      Authorization: `Basic ${apiKey}`,
    },
    body: JSON.stringify({ grant_type: 'client_credentials', realm }),
  });
  const tokenPayload = await tokenResponse.json().catch(() => ({})) as NgeniusTokenResponse;
  if (!tokenResponse.ok || typeof tokenPayload.access_token !== 'string') {
    console.error('N-Genius authentication failed', tokenResponse.status);
    return jsonResponse({ error: 'The payment provider could not authenticate this merchant.' }, 502);
  }

  const callbackUrl = new URL('/checkout', siteUrl);
  callbackUrl.searchParams.set('payment', 'ngenius');
  callbackUrl.searchParams.set('ref', order.payment_reference);
  const orderResponse = await fetch(`${baseUrl}/transactions/outlets/${encodeURIComponent(outletReference)}/orders`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.ni-payment.v2+json',
      'Content-Type': 'application/vnd.ni-payment.v2+json',
      Authorization: `Bearer ${tokenPayload.access_token}`,
    },
    body: JSON.stringify({
      action: 'PURCHASE',
      amount: { currencyCode: 'SAR', value: amount },
      emailAddress: order.customer_email ?? '',
      language: order.locale === 'ar' ? 'ar' : 'en',
      merchantAttributes: {
        redirectUrl: callbackUrl.toString(),
        cancelUrl: callbackUrl.toString(),
      },
      merchantDefinedData: {
        riqOrderId: order.id,
        riqPaymentReference: order.payment_reference,
      },
    }),
  });
  const orderPayload = await orderResponse.json().catch(() => ({})) as NgeniusOrderResponse;
  const paymentUrl = orderPayload._links?.payment?.href;
  if (!orderResponse.ok || typeof paymentUrl !== 'string') {
    console.error('N-Genius order creation failed', orderResponse.status);
    return jsonResponse({ error: 'The payment provider could not create a payment session.' }, 502);
  }

  // Keep an append-only link between our order and the gateway reference before
  // returning the hosted URL. The webhook needs this link to resolve an order.
  const { error: paymentEventError } = await adminClient.from('payment_events').upsert({
    order_id: order.id,
    provider: 'ngenius',
    provider_event_id: `ngenius:created:${orderPayload.reference ?? order.payment_reference}`,
    provider_payment_id: typeof orderPayload.reference === 'string' ? orderPayload.reference : null,
    status: 'initiated',
    amount: Number(order.final_total),
    currency: 'SAR',
    is_live: environment === 'live',
  }, { onConflict: 'provider_event_id', ignoreDuplicates: true });

  if (paymentEventError) {
    console.error('Could not store N-Genius payment creation event', paymentEventError);
    return jsonResponse({ error: 'تعذر تجهيز جلسة الدفع الآمنة. حاول مرة أخرى.' }, 503);
  }

  return jsonResponse({ paymentUrl, orderReference: orderPayload.reference ?? order.payment_reference });
});
