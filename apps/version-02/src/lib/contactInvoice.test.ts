import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrderEmailPayload } from './contact';

const payload: OrderEmailPayload = {
  orderReference: '2343f2ed-4671-4054-8fa3-9aff8278498c',
  customerName: 'عميل اختبار', phone: '0500000000', email: 'receipt@example.com',
  address: 'الرياض', isRTL: true, paymentMethod: 'bank_transfer',
  paymentStatus: 'pending_verification', items: [{ name: 'مياه', quantity: 2, unitPrice: 10, lineTotal: 20 }],
  totalItems: 2, subtotal: 20, deliveryFee: 5, discount: 0, finalTotal: 25,
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-17T10:00:00Z'));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('order email invoice', () => {
  it('includes the reference, full items, totals, address and actual payment state', async () => {
    const { buildOrderInvoiceSummary } = await import('./contact');
    const summary = buildOrderInvoiceSummary(payload);
    for (const text of ['#2343F2ED', 'الرياض', 'مياه', 'الكمية: 2', 'رسوم التوصيل', 'الإجمالي', 'بانتظار التحقق']) expect(summary).toContain(text);
    const english = buildOrderInvoiceSummary({ ...payload, isRTL: false, paymentStatus: 'paid' });
    expect(english).toContain('Payment status: Paid');
    expect(english).toContain('Subtotal');
  });

  it('spaces admin and customer requests and delivers the invoice through the existing template', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const { sendOrderEmail } = await import('./contact');
    const sending = sendOrderEmail(payload);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1099);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(sending).resolves.toEqual({ customerConfirmationSent: true });
    const customer = JSON.parse(fetchMock.mock.calls[1][1].body).template_params;
    expect(customer.to_email).toBe(payload.email);
    expect(customer.message).toContain('#2343F2ED');
    expect(customer.message).toContain('الإجمالي');
  });

  it('does not turn a delivered admin order into a failure if the optional invoice email fails', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, text: async () => 'Quota exceeded' });
    vi.stubGlobal('fetch', fetchMock);
    const { sendOrderEmail } = await import('./contact');
    const sending = sendOrderEmail(payload);
    await vi.advanceTimersByTimeAsync(1100);
    await expect(sending).resolves.toEqual({ customerConfirmationSent: false });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends only to the admin when no customer email was supplied', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const { sendOrderEmail } = await import('./contact');
    await expect(sendOrderEmail({ ...payload, email: undefined })).resolves.toEqual({ customerConfirmationSent: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not send a customer invoice when admin delivery failed, and lets later requests proceed', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, text: async () => 'Service unavailable' }).mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const { sendOrderEmail, sendOrderConfirmationEmail } = await import('./contact');
    await expect(sendOrderEmail(payload)).rejects.toThrow('Service unavailable');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const next = sendOrderConfirmationEmail(payload);
    await vi.advanceTimersByTimeAsync(1100);
    await expect(next).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});


describe('WhatsApp floor charge', () => {
  it.each([false, true])('keeps the 215 subtotal and 25 floor fee in the 240 total (RTL %s)', async (isRTL) => {
    const { buildOrderWhatsAppLink } = await import('./contact');
    const url = new URL(buildOrderWhatsAppLink({ ...payload, isRTL, subtotal: 215,
      deliveryFee: 25, floorDeliveryFee: 25, finalTotal: 240, totalItems: 20,
      items: [{ name: 'Water', quantity: 20, unitPrice: 10.75, lineTotal: 215 }],
    }));
    const message = url.searchParams.get('text') ?? '';
    expect(message).toContain(isRTL ? 'رسوم طلوع للدور' : 'Floor delivery fee');
    expect(message).toContain('240.00');
    expect(message).toContain('25.00');
    expect(message).toContain(payload.orderReference);
    expect(message).toMatch(isRTL ? /رسوم التوصيل: .*0\.00/ : /Delivery fee: .*0\.00/);
  });
});
