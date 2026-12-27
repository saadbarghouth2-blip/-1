import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { gatewayOrder, gatewayToken, getNgeniusConfig, verifiedOutcome } from '../_shared/ngenius.ts';

// Only the owner can retrieve a result. Never accepts a status/amount from the browser.
Deno.serve(async (request) => {
  let stage = 'configuration';
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  try {
    const config = getNgeniusConfig(Deno.env.get);
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    if (!url || !anon || !service) throw new Error('Server configuration is incomplete.');
    const auth = createClient(url, anon, { global: { headers: { Authorization: request.headers.get('authorization') ?? '' } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: user, error: authError } = await auth.auth.getUser();
    if (authError || !user.user) return jsonResponse({ error: 'Sign in to the checkout session to view this payment.' }, 401);
    const body = await request.json().catch(() => null);
    const reference = typeof body?.paymentReference === 'string' ? body.paymentReference.trim() : '';
    if (!reference || reference.length > 120) return jsonResponse({ error: 'Invalid reference.' }, 400);
    const client = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: order, error } = await client.from('orders')
      .select('id, payment_reference, customer_name, customer_phone, customer_email, customer_address, final_total, subtotal, discount, delivery_fee, created_at')
      .eq('payment_reference', reference).eq('user_id', user.user.id).maybeSingle();
    if (error || !order) return jsonResponse({ error: 'Checkout order was not found.' }, 404);
    const { data: started, error: startError } = await client.from('payment_events').select('provider_payment_id')
      .eq('order_id', order.id).eq('provider', 'ngenius').eq('status', 'initiated')
      .eq('is_live', config.environment === 'live').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (startError || !started?.provider_payment_id) return jsonResponse({ error: 'Payment session is not available. Contact support before paying again.' }, 409);
    stage = 'provider-token';
    const token = await gatewayToken(config);
    stage = 'provider-order';
    const gateway = await gatewayOrder(config, started.provider_payment_id, token);
    stage = 'validate-result';
    if (gateway.reference !== started.provider_payment_id) throw new Error('Reference mismatch.');
    const status = verifiedOutcome(gateway, order.final_total, config.outlet);
    // Recovery when a webhook is missed: append a verified terminal event, never edit the order.
    if (status !== 'pending') {
      stage = 'record-result';
      const { error: eventError } = await client.from('payment_events').upsert({
        order_id: order.id, provider: 'ngenius', provider_event_id: `ngenius:verified:${config.environment}:${gateway.reference}:${status}`,
        provider_payment_id: gateway.reference, status, amount: Number(order.final_total), currency: 'SAR', is_live: config.environment === 'live',
      }, { onConflict: 'provider_event_id', ignoreDuplicates: true });
      if (eventError) throw new Error('Unable to record verified payment.');
    }
    stage = 'invoice-items';
    const { data: items, error: itemError } = await client.from('order_items').select('name, quantity, unit_price, line_total').eq('order_id', order.id);
    if (itemError) throw new Error('Invoice details are unavailable.');
    return jsonResponse({ status, environment: config.environment, invoice: {
      invoiceNumber: `INV-${reference}`, orderNumber: reference, issuedAt: order.created_at,
      customerName: order.customer_name, customerPhone: order.customer_phone, customerEmail: order.customer_email,
      customerAddress: order.customer_address || '', paymentMethod: 'N-Genius Online',
      paymentStatus: status === 'paid' ? 'paid' : status === 'pending' ? 'pending_verification' : 'unpaid',
      items: (items ?? []).map((item) => ({ name: item.name, quantity: Number(item.quantity), unitPrice: Number(item.unit_price), lineTotal: Number(item.line_total) })),
      subtotal: Number(order.subtotal), deliveryFee: Number(order.delivery_fee), discount: Number(order.discount), total: Number(order.final_total),
    } });
  } catch {
    console.error('Payment verification stage failed:', stage);
    return jsonResponse({ error: 'The payment result cannot be verified right now. Do not pay again until the status is checked.' }, 503);
  }
});
