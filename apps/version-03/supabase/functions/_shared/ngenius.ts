/** Provider validation shared by server functions and offline tests. No secrets at module scope. */
export type GatewayOrder = {
  reference?: string;
  outletId?: string;
  action?: string;
  amount?: { currencyCode?: string; value?: number };
  _links?: { payment?: { href?: string } };
  _embedded?: { payment?: Array<{
    _id?: string; state?: string;
    amount?: { currencyCode?: string; value?: number };
  }> };
};
export type PaymentOutcome = 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';
export type NgeniusConfig = {
  apiKey: string; outlet: string; environment: 'live' | 'sandbox';
  realm: string; siteUrl: string; baseUrl: string;
};

export function creationAttemptId(environment: 'sandbox' | 'live', orderId: string, previousGatewayReference?: string | null) {
  return `ngenius:attempt:${environment}:${orderId}:${previousGatewayReference || 'initial'}`;
}

export function minorSar(value: unknown) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '') return null;
  const amount = Number(value);
  const minor = Math.round(amount * 100);
  return Number.isFinite(amount) && amount > 0 && Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

export function getNgeniusConfig(get: (name: string) => string | undefined): NgeniusConfig {
  const environment = get('NGENIUS_ENVIRONMENT')?.trim();
  const apiKey = get('NGENIUS_API_KEY')?.trim();
  const outlet = get('NGENIUS_OUTLET_REFERENCE')?.trim();
  const siteUrl = get('NGENIUS_SITE_URL')?.trim();
  if (!apiKey || !outlet || !siteUrl || !['sandbox', 'live'].includes(environment ?? '')) throw new Error('N-Genius configuration is incomplete.');
  const site = new URL(siteUrl);
  if (site.protocol !== 'https:' || site.username || site.password || site.search || site.hash) throw new Error('A secure store URL is required.');
  const testReturn = get('NGENIUS_UAT_RETURN_URL')?.trim();
  if (testReturn && (environment !== 'sandbox' || testReturn !== 'https://your-project.supabase.co/functions/v1/uat-return')) throw new Error('Invalid isolated UAT callback.');
  return {
    apiKey, outlet, siteUrl: testReturn || site.origin, environment: environment as 'sandbox' | 'live',
    realm: get('NGENIUS_REALM')?.trim() || 'NIARABIA',
    baseUrl: environment === 'live' ? 'https://api-gateway.ksa.ngenius-payments.com' : 'https://api-gateway.sandbox.ksa.ngenius-payments.com',
  };
}

export function isTrustedNgeniusUrl(value: unknown, environment?: 'live' | 'sandbox'): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    const sandbox = ['paypage.sandbox.ksa.ngenius-payments.com', 'paypage.sandbox.ksa.platform.network.global'];
    const live = ['paypage.ksa.ngenius-payments.com', 'paypage.ksa.platform.network.global'];
    const hosts = environment === 'sandbox' ? sandbox : environment === 'live' ? live : [...sandbox, ...live];
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && hosts.includes(url.hostname);
  } catch { return false; }
}

/** A full, exact SAR amount is required on both the order and its payment. */
export function verifiedOutcome(order: GatewayOrder, expectedTotal: unknown, outlet: string): PaymentOutcome {
  if (order.outletId !== outlet) return 'pending';
  const expected = minorSar(expectedTotal);
  if (expected === null || order.amount?.currencyCode !== 'SAR' || order.amount.value !== expected) return 'pending';
  const payments = order._embedded?.payment;
  // Fail closed for split/multi-payment orders until this merchant flow is certified.
  if (!Array.isArray(payments) || payments.length !== 1) return 'pending';
  const payment = payments[0];
  if (payment.amount?.currencyCode !== 'SAR' || payment.amount.value !== expected) return 'pending';
  const state = payment.state?.toUpperCase();
  if ((order.action === 'PURCHASE' && state === 'PURCHASED') || (order.action === 'SALE' && state === 'CAPTURED')) return 'paid';
  if (state === 'REFUNDED' || state === 'PARTIALLY_REFUNDED') return 'refunded';
  if (state === 'CANCELLED') return 'cancelled';
  if (['DECLINED', 'FAILED', 'PURCHASE_FAILED', 'PURCHASE_DECLINED', 'AUTHORISATION_FAILED', 'REVERSED', 'PURCHASE_REVERSED'].includes(state ?? '')) return 'failed';
  return 'pending';
}

export function webhookOutcome(eventName: string, order: GatewayOrder, expectedTotal: unknown, outlet: string): PaymentOutcome {
  const outcome = verifiedOutcome(order, expectedTotal, outlet);
  const matching: Partial<Record<PaymentOutcome, string[]>> = {
    paid: order.action === 'PURCHASE' ? ['PURCHASED'] : ['CAPTURED'],
    refunded: ['REFUNDED', 'PARTIALLY_REFUNDED'],
    cancelled: ['CANCELLED'],
    failed: ['DECLINED', 'PURCHASE_DECLINED', 'PURCHASE_FAILED', 'AUTHORISATION_FAILED', 'PURCHASE_REVERSED'],
  };
  return matching[outcome]?.includes(eventName) ? outcome : 'pending';
}

async function gatewayJson(url: string, init: RequestInit, timeout = 8000) {
  // The KSA sandbox edge can reset Deno HTTP/2 GET streams. Use HTTP/1.1
  // with normal HTTPS certificate validation; never retry a purchase blindly.
  const runtime = (globalThis as unknown as { Deno?: { createHttpClient?: (options: { http2: boolean }) => { close(): void } } }).Deno;
  const client = runtime?.createHttpClient?.({ http2: false });
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout), ...(client ? { client } : {}) });
    if (!response.ok) throw new Error(`Payment provider request failed (${response.status}).`);
    return await response.json();
  } finally { client?.close(); }
}

export async function gatewayToken(config: NgeniusConfig) {
  const body = await gatewayJson(`${config.baseUrl}/identity/auth/access-token`, {
    method: 'POST',
    headers: { Accept: 'application/vnd.ni-identity.v1+json', 'Content-Type': 'application/vnd.ni-identity.v1+json', Authorization: `Basic ${config.apiKey}` },
    body: JSON.stringify({ grant_type: 'client_credentials', realm: config.realm }),
  });
  if (typeof body.access_token !== 'string' || !body.access_token) throw new Error('Payment provider authentication failed.');
  return body.access_token as string;
}

export async function gatewayOrder(config: NgeniusConfig, reference: string, token: string) {
  // Explicit empty-body framing avoids the provider edge stalling a Deno GET.
  return await gatewayJson(`${config.baseUrl}/transactions/outlets/${encodeURIComponent(config.outlet)}/orders/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.ni-payment.v2+json', 'Content-Type': 'application/vnd.ni-payment.v2+json', 'Content-Length': '0' },
  }) as GatewayOrder;
}

export async function createGatewayOrder(config: NgeniusConfig, token: string, order: { payment_reference: string; final_total: unknown; customer_email?: string | null; locale?: string; id: string }) {
  const amount = minorSar(order.final_total);
  if (amount === null) throw new Error('Invalid order amount.');
  const callback = config.environment === 'sandbox' && config.siteUrl === 'https://your-project.supabase.co/functions/v1/uat-return'
    ? new URL(config.siteUrl) : new URL('/checkout', config.siteUrl);
  callback.searchParams.set('payment', 'ngenius');
  // Provider adds its own `ref` query parameter. Keep our reference separate.
  callback.searchParams.set('riq_ref', order.payment_reference);
  return await gatewayJson(`${config.baseUrl}/transactions/outlets/${encodeURIComponent(config.outlet)}/orders`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.ni-payment.v2+json', 'Content-Type': 'application/vnd.ni-payment.v2+json' },
    body: JSON.stringify({ action: 'PURCHASE', amount: { currencyCode: 'SAR', value: amount },
      emailAddress: order.customer_email || undefined, language: order.locale === 'ar' ? 'ar' : 'en',
      merchantAttributes: { redirectUrl: callback.toString(), cancelUrl: callback.toString() },
      merchantDefinedData: { riqOrderId: order.id, riqPaymentReference: order.payment_reference },
    }),
  }) as GatewayOrder;
}
