import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const orderMaybeSingle = vi.fn();
  const orderSelect = vi.fn(() => ({ maybeSingle: orderMaybeSingle }));
  const orderUpsert = vi.fn(() => ({ select: orderSelect }));
  const existingMaybeSingle = vi.fn();
  const existingUserEq = vi.fn(() => ({ maybeSingle: existingMaybeSingle }));
  const existingReferenceEq = vi.fn(() => ({ eq: existingUserEq }));
  const existingSelect = vi.fn(() => ({ eq: existingReferenceEq }));
  const itemUpsert = vi.fn();
  const getSession = vi.fn();
  const signInAnonymously = vi.fn();
  const from = vi.fn((table: string) => table === 'orders'
    ? { upsert: orderUpsert, select: existingSelect }
    : { upsert: itemUpsert });

  return {
    client: { auth: { getSession, signInAnonymously }, from },
    from,
    getSession,
    signInAnonymously,
    orderMaybeSingle,
    existingMaybeSingle,
    orderUpsert,
    itemUpsert,
  };
});

vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => mocks.client,
  getSupabaseConfigError: () => '',
  isSupabaseConfigured: () => true,
}));

import { persistSubmittedWebOrder } from './webAccount';

describe('persistSubmittedWebOrder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mocks.signInAnonymously.mockResolvedValue({
      data: { session: { user: { id: 'guest-user', email: null } } },
      error: null,
    });
    mocks.orderMaybeSingle.mockResolvedValue({ data: { id: 'order-1' }, error: null });
    mocks.existingMaybeSingle.mockResolvedValue({ data: { id: 'order-1' }, error: null });
    mocks.itemUpsert.mockResolvedValue({ error: null });
  });

  it('creates an anonymous checkout session and stores the order without changing the schema', async () => {
    const orderId = await persistSubmittedWebOrder(null, {
      reference: 'web-order-1',
      customerName: 'Test Customer',
      customerPhone: '0500000000',
      customerAddress: 'Riyadh - Test address',
      subtotal: 200,
      deliveryFee: 25,
      discount: 0,
      finalTotal: 225,
      locale: 'ar',
      items: [{
        productId: 'water-1',
        name: 'Water carton',
        quantity: 20,
        cartonQuantity: 20,
        unitPrice: 10,
        lineTotal: 200,
        image: '/water.jpg',
      }],
    }, {
      channel: 'whatsapp',
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'unpaid',
    });

    expect(orderId).toBe('order-1');
    expect(mocks.signInAnonymously).toHaveBeenCalledOnce();
    expect(mocks.orderUpsert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: 'guest-user',
      payment_reference: 'web-order-1',
      customer_notes: JSON.stringify({
        source: 'website',
        channel: 'whatsapp',
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
      }),
    }), { onConflict: 'payment_reference', ignoreDuplicates: true });
    expect(mocks.itemUpsert).toHaveBeenCalledWith([
      expect.objectContaining({ order_id: 'order-1', product_id: 'water-1' }),
    ], { onConflict: 'order_id,product_id', ignoreDuplicates: true });
  });

  const draft = {
    reference: 'web-order-1', customerName: 'Customer', customerPhone: '0500000000',
    customerAddress: 'Riyadh', subtotal: 215, deliveryFee: 25, discount: 0,
    finalTotal: 240, locale: 'ar' as const,
    items: [{ productId: 'water-1', name: 'Water', quantity: 20, unitPrice: 10.75, lineTotal: 215, image: '' }],
  };
  const metadata = { channel: 'whatsapp' as const, paymentMethod: 'pos_on_delivery', paymentStatus: 'unpaid' as const };
  function existing() {
    mocks.orderMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
    mocks.existingMaybeSingle.mockResolvedValueOnce({ data: {
      id: 'order-1', customer_name: draft.customerName, customer_phone: draft.customerPhone,
      customer_email: null, customer_address: draft.customerAddress, total_items: 20, subtotal: 215,
      delivery_fee: 25, discount: 0, final_total: 240,
      customer_notes: JSON.stringify(metadata),
      order_items: [{ product_id: 'water-1', name: 'Water', quantity: 20, unit_price: 10.75, line_total: 215 }],
    }, error: null });
  }
  it('allows an identical retry of a saved order', async () => {
    existing();
    await expect(persistSubmittedWebOrder(null, draft, metadata)).resolves.toBe('order-1');
  });
  it.each([
    { deliveryFee: 0, finalTotal: 215 },
    { customerAddress: 'Another address' },
    { items: [{ ...draft.items[0], quantity: 10, lineTotal: 107.5 }] },
  ])('rejects changed saved details before writing any items: %j', async (change) => {
    existing();
    await expect(persistSubmittedWebOrder(null, { ...draft, ...change }, metadata)).rejects.toThrow('Saved order details differ');
    expect(mocks.itemUpsert).not.toHaveBeenCalled();
  });
  it('rejects changing the payment method of an existing order', async () => {
    existing();
    await expect(persistSubmittedWebOrder(null, draft, { ...metadata, paymentMethod: 'bank_transfer' })).rejects.toThrow('Saved order details differ');
    expect(mocks.itemUpsert).not.toHaveBeenCalled();
  });
});
