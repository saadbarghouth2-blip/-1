import { afterEach, describe, expect, it, vi } from 'vitest';
import { creationAttemptId, createGatewayOrder, gatewayToken, getNgeniusConfig, isTrustedNgeniusUrl, minorSar, verifiedOutcome, webhookOutcome, type GatewayOrder } from '../../supabase/functions/_shared/ngenius';

const order: GatewayOrder = { reference: 'gateway-123', outletId: 'outlet', action: 'PURCHASE', amount: { value: 2500, currencyCode: 'SAR' }, _embedded: { payment: [{ state: 'PURCHASED', amount: { value: 2500, currencyCode: 'SAR' } }] } };
const config = getNgeniusConfig((key) => ({ NGENIUS_ENVIRONMENT: 'sandbox', NGENIUS_API_KEY: 'fake-test-key', NGENIUS_OUTLET_REFERENCE: 'outlet', NGENIUS_SITE_URL: 'https://example.com' })[key]);
afterEach(() => vi.unstubAllGlobals());

describe('N-Genius financial verification (offline, no database)', () => {
  it('uses Deno HTTP/1.1 for provider reads and closes only after reading the response', async () => {
    const close = vi.fn();
    const createHttpClient = vi.fn(() => ({ close }));
    vi.stubGlobal('Deno', { createHttpClient });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => { expect(close).not.toHaveBeenCalled(); return order; } });
    vi.stubGlobal('fetch', fetchMock);
    const { gatewayOrder } = await import('../../supabase/functions/_shared/ngenius');
    await expect(gatewayOrder(config, 'gateway-123', 'fake-token')).resolves.toEqual(order);
    expect(createHttpClient).toHaveBeenCalledWith({ http2: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers['Content-Length']).toBe('0');
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('closes the Deno client on transport failure and never retries creation', async () => {
    const close = vi.fn();
    vi.stubGlobal('Deno', { createHttpClient: () => ({ close }) });
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('transport failed'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(createGatewayOrder(config, 'fake-token', { id: 'id', payment_reference: 'ref', final_total: 25 })).rejects.toThrow('transport failed');
    expect(close).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('uses the same unique guard for concurrent/retried creation and a distinct guard for a confirmed failed session retry', () => {
    expect(creationAttemptId('live', 'order')).toBe(creationAttemptId('live', 'order'));
    expect(creationAttemptId('live', 'order', 'failed-gateway')).not.toBe(creationAttemptId('live', 'order'));
    expect(creationAttemptId('sandbox', 'order')).not.toBe(creationAttemptId('live', 'order'));
  });
  it('accepts exact full SAR collection; authorisation is not payment', () => {
    expect(verifiedOutcome(order, 25, 'outlet')).toBe('paid');
    expect(webhookOutcome('PURCHASED', order, 25, 'outlet')).toBe('paid');
    expect(webhookOutcome('AUTHORISED', order, 25, 'outlet')).toBe('pending');
    expect(verifiedOutcome({ ...order, action: 'AUTH' }, 25, 'outlet')).toBe('pending');
    expect(webhookOutcome('CAPTURED', order, 25, 'outlet')).toBe('pending');
  });
  it('rejects wrong currency, amount, outlet, action and multi-payment payloads', () => {
    expect(verifiedOutcome(order, 26, 'outlet')).toBe('pending');
    expect(verifiedOutcome(order, 25, 'another-outlet')).toBe('pending');
    expect(verifiedOutcome({ ...order, amount: { value: 2500, currencyCode: 'AED' } }, 25, 'outlet')).toBe('pending');
    expect(verifiedOutcome({ ...order, _embedded: { payment: [{ state: 'PURCHASED', amount: { value: 2400, currencyCode: 'SAR' } }] } }, 25, 'outlet')).toBe('pending');
    expect(verifiedOutcome({ ...order, _embedded: { payment: [...order._embedded!.payment!, ...order._embedded!.payment!] } }, 25, 'outlet')).toBe('pending');
  });
  it('does not misclassify failed refund attempts or unknown events as refunded', () => {
    expect(webhookOutcome('REFUND_FAILED', order, 25, 'outlet')).toBe('pending');
    expect(webhookOutcome('NEW_PROVIDER_EVENT', order, 25, 'outlet')).toBe('pending');
  });
  it('requires explicit environment and rejects unsafe redirect destinations', () => {
    expect(() => getNgeniusConfig(() => undefined)).toThrow();
    expect(isTrustedNgeniusUrl('https://attacker.example')).toBe(false);
    expect(isTrustedNgeniusUrl('https://paypage.ksa.ngenius-payments.com.evil.test/')).toBe(false);
    expect(isTrustedNgeniusUrl('https://paypage.ksa.ngenius-payments.com/', 'sandbox')).toBe(false);
    expect(isTrustedNgeniusUrl('https://paypage.sandbox.ksa.ngenius-payments.com/?code=test', 'sandbox')).toBe(true);
  });
  it('validates minor units and never trusts malformed or non-positive totals', () => {
    expect(minorSar('25.01')).toBe(2501);
    for (const value of [null, undefined, '', 0, -1, Infinity, NaN, {}, 'bad']) expect(minorSar(value)).toBeNull();
  });
  it('builds the purchase from server amounts and keeps our redirect reference distinct from provider ref', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => order });
    vi.stubGlobal('fetch', fetchMock);
    await createGatewayOrder(config, 'fake-bearer', { id: 'id', payment_reference: 'riq-123', final_total: 25, locale: 'ar' });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.amount).toEqual({ currencyCode: 'SAR', value: 2500 });
    expect(body.action).toBe('PURCHASE');
    const callback = new URL(body.merchantAttributes.redirectUrl);
    expect(callback.searchParams.get('riq_ref')).toBe('riq-123');
    expect(callback.searchParams.has('ref')).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('fails closed on provider errors and does not automatically retry a payment creation', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    vi.stubGlobal('fetch', fetchMock);
    await expect(createGatewayOrder(config, 'fake-bearer', { id: 'id', payment_reference: 'ref', final_total: 25 })).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('rejects a malformed token response without returning credentials', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    await expect(gatewayToken(config)).rejects.toThrow('authentication failed');
  });
});
