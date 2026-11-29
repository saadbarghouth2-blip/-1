import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { jsonResponse } from '../_shared/cors.ts';
import { sendPaidInvoiceTemplate } from '../_shared/whatsapp.ts';

type NgeniusWebhook = {
  eventId?: unknown;
  eventName?: unknown;
  outletId?: unknown;
  order?: {
    reference?: unknown;
    action?: unknown;
    amount?: { currencyCode?: unknown; value?: unknown };
    _embedded?: { payment?: Array<{ _id?: unknown; state?: unknown; amount?: { currencyCode?: unknown; value?: unknown } }> };
  };
};

function normalizeStatus(eventName: string) {
  const event = eventName.toUpperCase();
  // The store creates PURCHASE orders. Only a completed purchase or capture
  // confirms money collected; an authorisation merely reserves funds.
  if (event === 'PURCHASED' || event === 'CAPTURED') return 'paid';
  if (event.includes('REFUND')) return 'refunded';
  if (event.includes('DECLINED') || event.includes('FAILED') || event.includes('REVERSED') || event === 'CANCELLED') return 'failed';
  return 'pending';
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const expectedHeaderName = Deno.env.get('NGENIUS_WEBHOOK_HEADER_NAME') ?? 'X-Riq-Webhook-Token';
  const expectedHeaderValue = Deno.env.get('NGENIUS_WEBHOOK_HEADER_VALUE');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const environment = Deno.env.get('NGENIUS_ENVIRONMENT') === 'live' ? 'live' : 'sandbox';
  if (!expectedHeaderValue || !supabaseUrl || !serviceRoleKey) return jsonResponse({ error: 'Server configuration is incomplete' }, 503);
  if (request.headers.get(expectedHeaderName) !== expectedHeaderValue) return jsonResponse({ error: 'Invalid webhook token' }, 401);

  let event: NgeniusWebhook;
  try { event = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }
  const eventId = typeof event.eventId === 'string' ? event.eventId : '';
  const eventName = typeof event.eventName === 'string' ? event.eventName : '';
  const orderReference = typeof event.order?.reference === 'string' ? event.order.reference : '';
  const payment = event.order?._embedded?.payment?.[0];
  const paymentState = typeof payment?.state === 'string' ? payment.state : '';
  if (!eventId || !eventName || !orderReference) return jsonResponse({ error: 'Webhook is missing required identifiers' }, 400);

  const client = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // N-Genius creates its own gateway order reference. Resolve it through the
  // append-only creation event written when the hosted session was opened.
  const { data: startedPayment, error: startedPaymentError } = await client
    .from('payment_events')
    .select('order_id')
    .eq('provider', 'ngenius')
    .eq('provider_payment_id', orderReference)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (startedPaymentError || !startedPayment) return jsonResponse({ error: 'Referenced payment session was not found' }, 404);

  const { data: order, error: orderError } = await client
    .from('orders')
    .select('id, payment_reference, customer_name, customer_phone, customer_address, customer_notes, subtotal, delivery_fee, discount, final_total, locale, created_at')
    .eq('id', startedPayment.order_id)
    .maybeSingle();
  if (orderError || !order) return jsonResponse({ error: 'Referenced order was not found' }, 404);

  const amountMinor = Number(payment?.amount?.value ?? event.order?.amount?.value);
  const amount = Number.isFinite(amountMinor) ? amountMinor / 100 : null;
  const currency = String(payment?.amount?.currencyCode ?? event.order?.amount?.currencyCode ?? '').toUpperCase();
  const amountMatches = amount !== null && Math.abs(amount - Number(order.final_total)) < 0.005;
  const requestedStatus = normalizeStatus(eventName);
  const status = requestedStatus === 'paid' && (!amountMatches || currency !== 'SAR') ? 'pending' : requestedStatus;
  const { data: paymentEvent, error: paymentError } = await client.from('payment_events').upsert({
    order_id: order.id,
    provider: 'ngenius',
    provider_event_id: eventId,
    provider_payment_id: typeof payment?._id === 'string' ? payment._id : null,
    status,
    amount,
    currency: currency || 'SAR',
    is_live: environment === 'live',
  }, { onConflict: 'provider_event_id', ignoreDuplicates: true }).select('id').maybeSingle();
  if (paymentError) return jsonResponse({ error: 'Unable to record payment event' }, 500);
  if (status !== 'paid' || !paymentEvent) return jsonResponse({ received: true });

  try {
    const sent = await sendPaidInvoiceTemplate(order);
    await client.from('invoice_events').insert({
      order_id: order.id, payment_event_id: paymentEvent.id, provider_message_id: sent.messageId ?? null,
      template_name: sent.templateName, status: 'sent',
    });
  } catch (error) {
    const templateName = order.locale === 'en' ? Deno.env.get('META_INVOICE_TEMPLATE_EN') : Deno.env.get('META_INVOICE_TEMPLATE_AR');
    await client.from('invoice_events').upsert({
      order_id: order.id, payment_event_id: paymentEvent.id, template_name: templateName ?? 'not_configured', status: 'failed',
      error_code: error instanceof Error ? error.message.slice(0, 500) : 'unknown_error',
    }, { onConflict: 'order_id,payment_event_id,template_name', ignoreDuplicates: true });
  }
  return jsonResponse({ received: true });
});
