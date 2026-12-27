import { describe, expect, it } from 'vitest';
import { validateCheckoutPricing } from '../../supabase/functions/_shared/ngeniusPricing';
import { getCartDeliveryRuleState } from './deliveryRules';
import type { Product } from '../data/products';

const product = { id: 'water', price: 10, pricing_mode: 'fixed', is_purchasable: true, in_stock: true, is_published: true, category: 'small', size: '200ml', quantity: 48 };
const item = { product_id: 'water', quantity: 15, unit_price: 10, line_total: 150 };
const order = { subtotal: 150, delivery_fee: 25, discount: 0, final_total: 175, customer_notes: JSON.stringify({ deliveryCity: 'riyadh', floorLevel: 'ground' }) };
describe('server checkout pricing', () => {
  it('accepts catalog prices and matches existing ordinary-cart delivery policy', () => {
    expect(validateCheckoutPricing(order, [item], [product], [])).toEqual({ subtotal: 150, deliveryFee: 25, total: 175 });
    const frontend = { id: 'water', brandId: 'water', brand: 'Water', name: { ar: 'مياه', en: 'Water' }, category: 'small', size: '200ml', quantity: 48 } as Product;
    for (const quantity of [15, 19, 20, 35]) {
      const fee = getCartDeliveryRuleState([{ product: frontend, quantity }]).deliveryFee;
      expect(validateCheckoutPricing({ ...order, subtotal: quantity * 10, final_total: quantity * 10 + fee, delivery_fee: fee }, [{ ...item, quantity, line_total: quantity * 10 }], [product], []).deliveryFee).toBe(fee);
    }
  });
  it('rejects forged unit price, missing delivery fee, discounts and negative quantities', () => {
    expect(() => validateCheckoutPricing({ ...order, subtotal: 15, final_total: 40 }, [{ ...item, unit_price: 1, line_total: 15 }], [product], [])).toThrow();
    expect(() => validateCheckoutPricing({ ...order, delivery_fee: 0, final_total: 150 }, [item], [product], [])).toThrow();
    expect(() => validateCheckoutPricing({ ...order, discount: 1, final_total: 174 }, [item], [product], [])).toThrow();
    expect(() => validateCheckoutPricing(order, [{ ...item, quantity: -1 }], [product], [])).toThrow();
  });
  it('uses admin city rules, floor charges and explicit availability', () => {
    const rule = { product_id: 'water', city_id: 'riyadh', is_available: true, delivery_mode: 'paid', delivery_fee: 12 };
    expect(validateCheckoutPricing({ ...order, delivery_fee: 22, final_total: 172, customer_notes: JSON.stringify({ deliveryCity: 'riyadh', floorLevel: 'first' }) }, [item], [product], [rule]).deliveryFee).toBe(22);
    expect(() => validateCheckoutPricing(order, [item], [product], [{ ...rule, city_id: 'dammam' }])).toThrow('unavailable');
    expect(() => validateCheckoutPricing(order, [item], [product], [{ ...rule, is_available: false }])).toThrow('unavailable');
  });
  it('blocks unpublished/out-of-stock items and old orders missing delivery metadata without rewriting them', () => {
    for (const patch of [{ in_stock: false }, { is_published: false }, { is_purchasable: false }]) expect(() => validateCheckoutPricing(order, [item], [{ ...product, ...patch }], [])).toThrow();
    expect(() => validateCheckoutPricing({ ...order, customer_notes: '{}' }, [item], [product], [])).toThrow('missing');
  });
  it('accepts an offer with free delivery and rejects orders below the minimum', () => {
    const offer = { ...product, id: 'offer-water', category: 'offer', price: 200 };
    expect(validateCheckoutPricing({ ...order, subtotal: 200, delivery_fee: 0, final_total: 200 }, [{ ...item, product_id: offer.id, quantity: 1, unit_price: 200, line_total: 200 }], [offer], []).total).toBe(200);
    expect(() => validateCheckoutPricing({ ...order, subtotal: 10, final_total: 35 }, [{ ...item, quantity: 1, line_total: 10 }], [product], [])).toThrow('minimum');
  });
});
