import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { creationAttemptId, createGatewayOrder, gatewayOrder, gatewayToken, getNgeniusConfig, isTrustedNgeniusUrl, minorSar, verifiedOutcome } from '../_shared/ngenius.ts';
import { validateCheckoutPricing } from '../_shared/ngeniusPricing.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  // Kill switch only affects new sessions. Webhooks/status remain available for money already collected.
  if (Deno.env.get('NGENIUS_PAYMENTS_ENABLED') !== 'true') return jsonResponse({ error: 'Online payment is not available yet.' }, 503);
  try {
    const config = getNgeniusConfig(Deno.env.get);
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    if (!supabaseUrl || !anon || !service) return jsonResponse({ error: 'Server configuration is incomplete.' }, 503);
    const auth = createClient(supabaseUrl, anon, { global: { headers: { Authorization: request.headers.get('authorization') ?? '' } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: user, error: authError } = await auth.auth.getUser();
    if (authError || !user.user) return jsonResponse({ error: 'Unauthenticated checkout session.' }, 401);
    if (config.environment === 'sandbox') {
      const testers = (Deno.env.get('NGENIUS_TEST_USER_IDS') ?? '').split(',').map((id) => id.trim()).filter(Boolean);
      if (!testers.includes(user.user.id)) return jsonResponse({ error: 'Sandbox access is restricted to approved testers.' }, 403);
    }
    const body = await request.json().catch(() => null);
    const reference = typeof body?.paymentReference === 'string' ? body.paymentReference.trim() : '';
    if (!reference || reference.length > 120) return jsonResponse({ error: 'Invalid checkout reference.' }, 400);
    const client = createClient(supabaseUrl, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: order, error: orderError } = await client.from('orders')
      .select('id, payment_reference, customer_email, final_total, subtotal, delivery_fee, discount, customer_notes, locale')
      .eq('payment_reference', reference).eq('user_id', user.user.id).maybeSingle();
    if (orderError || !order) return jsonResponse({ error: 'Checkout order was not found.' }, 404);
    if (minorSar(order.final_total) === null) return jsonResponse({ error: 'Invalid order amount.' }, 422);

    // No totals from the browser/draft alone are sufficient to charge an order.
    const { data: items, error: itemError } = await client.from('order_items').select('product_id, quantity, unit_price, line_total').eq('order_id', order.id);
    if (itemError || !items?.length) return jsonResponse({ error: 'Order items are unavailable.' }, 422);
    const ids = items.map((item) => item.product_id);
    const [{ data: products, error: productError }, { data: rules, error: rulesError }] = await Promise.all([
      client.from('products').select('*').in('id', ids),
      client.from('product_city_delivery_rules').select('product_id, city_id, is_available, delivery_mode, delivery_fee').in('product_id', ids),
    ]);
    if (productError || rulesError) return jsonResponse({ error: 'Catalog verification is unavailable.' }, 503);
    try { validateCheckoutPricing(order, items, products ?? [], rules ?? []); }
    catch { return jsonResponse({ error: 'The order no longer matches catalog pricing or delivery. Review your cart before paying.' }, 422); }

    const { data: paid, error: paidError } = await client.from('payment_events').select('id')
      .eq('order_id', order.id).eq('status', 'paid').eq('is_live', config.environment === 'live').limit(1);
    if (paidError) return jsonResponse({ error: 'Payment history is unavailable.' }, 503);
    if (paid?.length) return jsonResponse({ error: 'This order already has a successful payment. Check its status instead.' }, 409);
    const { data: previous, error: previousError } = await client.from('payment_events').select('provider_payment_id')
      .eq('order_id', order.id).eq('provider', 'ngenius').eq('status', 'initiated')
      .eq('is_live', config.environment === 'live').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (previousError) return jsonResponse({ error: 'Payment history is unavailable.' }, 503);
    const token = await gatewayToken(config);
    if (previous?.provider_payment_id) {
      const existing = await gatewayOrder(config, previous.provider_payment_id, token);
      if (existing.reference !== previous.provider_payment_id) throw new Error('Gateway reference mismatch.');
      const outcome = verifiedOutcome(existing, order.final_total, config.outlet);
      if (outcome === 'paid' || outcome === 'refunded') return jsonResponse({ error: 'Check the existing payment before making another attempt.' }, 409);
      if (outcome === 'pending') {
        if (isTrustedNgeniusUrl(existing._links?.payment?.href, config.environment)) {
          return jsonResponse({ paymentUrl: existing._links!.payment!.href, orderReference: existing.reference, reused: true });
        }
        return jsonResponse({ error: 'The existing payment is still being verified. Do not pay again.' }, 409);
      }
      // A new attempt is allowed only after the provider confirms failure/cancellation.
    }
    // The existing unique provider_event_id is an append-only creation guard.
    // Only one concurrent caller can insert the same attempt. A timeout keeps
    // the guard in place until support reconciles it; we never retry a charge blindly.
    const { data: intent, error: intentError } = await client.from('payment_events').upsert({
      order_id: order.id, provider: 'ngenius', provider_event_id: creationAttemptId(config.environment, order.id, previous?.provider_payment_id),
      status: 'pending', amount: Number(order.final_total), currency: 'SAR', is_live: config.environment === 'live',
    }, { onConflict: 'provider_event_id', ignoreDuplicates: true }).select('id').maybeSingle();
    if (intentError || !intent) return jsonResponse({ error: 'A payment attempt is already being prepared or requires reconciliation. Contact support before retrying.' }, 409);
    const payment = await createGatewayOrder(config, token, order);
    if (typeof payment.reference !== 'string' || !payment.reference || payment.reference.length > 120 || !isTrustedNgeniusUrl(payment._links?.payment?.href, config.environment)) throw new Error('Invalid gateway session response.');
    const { error } = await client.from('payment_events').upsert({
      order_id: order.id, provider: 'ngenius', provider_event_id: `ngenius:created:${payment.reference}`,
      provider_payment_id: payment.reference, status: 'initiated', amount: Number(order.final_total),
      currency: 'SAR', is_live: config.environment === 'live',
    }, { onConflict: 'provider_event_id', ignoreDuplicates: true });
    if (error) return jsonResponse({ error: 'Unable to save the payment session. Contact support before retrying.' }, 503);
    return jsonResponse({ paymentUrl: payment._links!.payment!.href, orderReference: payment.reference });
  } catch {
    // Never expose tokens, provider payloads, card information or server configuration.
    return jsonResponse({ error: 'Payment could not be prepared. Check the order status before trying again.' }, 503);
  }
});
