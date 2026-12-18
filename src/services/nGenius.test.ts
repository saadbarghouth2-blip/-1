import { beforeEach, describe, expect, it, vi } from 'vitest';
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => ({ functions: { invoke } }),
  getSupabaseConfigError: () => 'Not configured', isSupabaseConfigured: () => true,
}));
import { getNgeniusPaymentStatus, startNgeniusHostedPayment } from './nGenius';
beforeEach(() => { invoke.mockReset(); vi.stubEnv('VITE_NGENIUS_PAYMENTS_ENABLED', 'false'); });

describe('N-Genius client safety', () => {
  it('is closed by default and makes no request when disabled', async () => {
    await expect(startNgeniusHostedPayment('our-order')).rejects.toThrow('not enabled');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('submits only the reference, never client totals or card credentials', async () => {
    vi.stubEnv('VITE_NGENIUS_PAYMENTS_ENABLED', 'true');
    invoke.mockResolvedValue({ data: { paymentUrl: 'https://paypage.sandbox.ksa.ngenius-payments.com/?code=fake', orderReference: 'gateway-ref' }, error: null });
    await startNgeniusHostedPayment('our-order');
    expect(invoke).toHaveBeenCalledWith('ngenius-create-payment', { body: { paymentReference: 'our-order' } });
  });
  it('rejects a hosted payment link outside provider domains', async () => {
    vi.stubEnv('VITE_NGENIUS_PAYMENTS_ENABLED', 'true');
    invoke.mockResolvedValue({ data: { paymentUrl: 'https://attacker.example' }, error: null });
    await expect(startNgeniusHostedPayment('our-order')).rejects.toThrow('secure payment URL');
  });
  it('never treats a returned query/reference alone as paid', async () => {
    invoke.mockResolvedValue({ data: { status: 'paid' }, error: null });
    await expect(getNgeniusPaymentStatus('our-order')).rejects.toThrow('Invalid payment');
    invoke.mockResolvedValue({ data: { status: 'paid', environment: 'live', invoice: { orderNumber: 'different-order', items: [], paymentStatus: 'paid' } }, error: null });
    await expect(getNgeniusPaymentStatus('our-order')).rejects.toThrow('Invalid payment');
  });
  it('requires invoice status consistent with the server payment result', async () => {
    invoke.mockResolvedValue({ data: { status: 'pending', environment: 'live', invoice: { orderNumber: 'our-order', items: [], paymentStatus: 'paid' } }, error: null });
    await expect(getNgeniusPaymentStatus('our-order')).rejects.toThrow();
    const result = { status: 'paid', environment: 'live', invoice: { orderNumber: 'our-order', items: [], paymentStatus: 'paid' } };
    invoke.mockResolvedValue({ data: result, error: null });
    await expect(getNgeniusPaymentStatus('our-order')).resolves.toEqual(result);
  });
  it('propagates a failed verification without offering a fake success', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('Unauthorized') });
    await expect(getNgeniusPaymentStatus('our-order')).rejects.toThrow('verification is unavailable');
  });
});
