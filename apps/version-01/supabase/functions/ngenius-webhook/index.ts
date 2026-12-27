import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { jsonResponse } from '../_shared/cors.ts';
import { sendPaidInvoiceTemplate } from '../_shared/whatsapp.ts';
import { webhookOutcome, type GatewayOrder } from '../_shared/ngenius.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  const secret = Deno.env.get('NGENIUS_WEBHOOK_HEADER_VALUE');
  const outlet = Deno.env.get('NGENIUS_OUTLET_REFERENCE');
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const mode = Deno.env.get('NGENIUS_ENVIRONMENT');
  if (!secret || !outlet || !url || !key || !['sandbox', 'live'].includes(mode ?? '')) return jsonResponse({ error: 'Server configuration is incomplete.' }, 503);
  if (request.headers.get(Deno.env.get('NGENIUS_WEBHOOK_HEADER_NAME') || 'X-Riq-Webhook-Token') !== secret) return jsonResponse({ error: 'Invalid webhook token.' }, 401);
  try {
    const event = await request.json() as { eventId?: string; eventName?: string; outletId?: string; order?: GatewayOrder };
    if (event.outletId !== outlet) return jsonResponse({ error: 'Outlet mismatch.' }, 401);
    if (typeof event.eventId !== 'string' || !event.eventId || event.eventId.length > 200 || typeof event.eventName !== 'string' || !event.order?.reference) return jsonResponse({ error: 'Missing event identifiers.' }, 400);
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: started, error: startError } = await client.from('payment_events').select('order_id')
      .eq('provider', 'ngenius').eq('status', 'initiated').eq('provider_payment_id', event.order.reference)
      .eq('is_live', mode === 'live').limit(1).maybeSingle();
    if (startError || !started) return jsonResponse({ error: 'Payment session was not found.' }, 404);
    const { data: order, error: orderError } = await client.from('orders')
      .select('id, payment_reference, customer_name, customer_phone, customer_address, customer_notes, subtotal, delivery_fee, discount, final_total, locale, created_at')
      .eq('id', started.order_id).maybeSingle();
    if (orderError || !order) return jsonResponse({ error: 'Order was not found.' }, 404);
    const validated = { ...event.order, outletId: event.outletId };
    const status = webhookOutcome(event.eventName, validated, order.final_total, outlet);
    // Unknown, authorisation-only and inconsistent events cannot downgrade a completed payment.
    if (status === 'pending') return jsonResponse({ received: true, verified: false });
    const { data: history, error: historyError } = await client.from('payment_events').select('status')
      .eq('order_id', order.id).eq('provider', 'ngenius').eq('provider_payment_id', event.order.reference)
      .eq('is_live', mode === 'live');
    if (historyError) return jsonResponse({ error: 'Payment history is unavailable.' }, 503);
    // A late authorisation/failure/success notification must not undo collection or a refund.
    if ((history ?? []).some((row) => row.status === 'refunded') && status !== 'refunded') return jsonResponse({ received: true });
    if ((history ?? []).some((row) => row.status === 'paid') && (status === 'failed' || status === 'cancelled')) return jsonResponse({ received: true });
    const { data: saved, error } = await client.from('payment_events').upsert({
      order_id: order.id, provider: 'ngenius', provider_event_id: `ngenius:${mode}:${event.eventId}`,
      // Keep the gateway ORDER reference in every event; never substitute a payment ID.
      provider_payment_id: event.order.reference, status, amount: Number(order.final_total), currency: 'SAR', is_live: mode === 'live',
    }, { onConflict: 'provider_event_id', ignoreDuplicates: true }).select('id').maybeSingle();
    if (error) return jsonResponse({ error: 'Unable to record payment event.' }, 500);
    if (status === 'paid' && saved && mode === 'live') {
      const notify = async () => {
        try {
          const sent = await sendPaidInvoiceTemplate(order);
          await client.from('invoice_events').insert({ order_id: order.id, payment_event_id: saved.id, provider_message_id: sent.messageId ?? null, template_name: sent.templateName, status: 'sent' });
        } catch {
          await client.from('invoice_events').insert({ order_id: order.id, payment_event_id: saved.id, template_name: 'ngenius-paid-invoice', status: 'failed', error_code: 'delivery_failed' });
        }
      };
      const runtime = (globalThis as unknown as { EdgeRuntime?: { waitUntil: (task: Promise<unknown>) => void } }).EdgeRuntime;
      if (runtime) runtime.waitUntil(notify());
      else await notify();
    }
    return jsonResponse({ received: true });
  } catch {
    return jsonResponse({ error: 'Invalid or unavailable payment notification.' }, 400);
  }
});
