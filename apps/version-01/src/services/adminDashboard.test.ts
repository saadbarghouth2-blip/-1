import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ notes: '{}' }));
vi.mock('./productAdmin', () => ({ isCurrentUserProductAdmin: async () => true }));
vi.mock('./orderFulfillment', () => ({ loadOrderFulfillment: async () => ({ configured: true, statuses: new Map() }) }));
vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabaseConfigError: () => '',
  getSupabaseClient: () => ({ from: (table: string) => {
    const data = table === 'orders' ? [{
      id: 'qa-order', payment_reference: 'qa-reference', source: 'website',
      customer_name: 'Test', customer_phone: '0500000000', customer_email: null,
      customer_address: 'الرياض', customer_lat: null, customer_lng: null,
      customer_notes: state.notes, total_items: 20, subtotal: 215,
      delivery_fee: 25, discount: 0, final_total: 240, created_at: '2026-12-27T08:00:00Z',
    }] : [];
    const query = {
      select: () => query, order: () => query, eq: () => query,
      range: async () => ({ data, error: null }),
      then: (resolve: (value: { data: typeof data; error: null }) => unknown) => Promise.resolve({ data, error: null }).then(resolve),
    };
    return query;
  } }),
}));

import { loadAdminSalesDashboard } from './adminDashboard';

describe('admin floor charge metadata', () => {
  beforeEach(() => { state.notes = JSON.stringify({ paymentMethod: 'pos_on_delivery', paymentStatus: 'unpaid', floorDeliveryFee: 25 }); });
  it('loads the saved floor charge and preserves the 240 total and unpaid state', async () => {
    const result = await loadAdminSalesDashboard('admin@example.com');
    expect(result.orders[0]).toMatchObject({ subtotal: 215, deliveryFee: 25, floorDeliveryFee: 25, finalTotal: 240, paymentStatus: 'unpaid' });
  });
  it.each(['{}', '{"floorDeliveryFee":50}', '{"floorDeliveryFee":"25"}', '{"floorDeliveryFee":-1}'])('keeps historical totals without guessing floor charges (%s)', async (notes) => {
    state.notes = notes;
    const result = await loadAdminSalesDashboard('admin@example.com');
    expect(result.orders[0]).toMatchObject({ deliveryFee: 25, finalTotal: 240 });
    expect(result.orders[0].floorDeliveryFee).toBeUndefined();
  });
});
