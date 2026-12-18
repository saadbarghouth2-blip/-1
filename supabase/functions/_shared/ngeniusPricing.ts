/** Recheck persisted, browser-created drafts against the authoritative catalog before charging. */
type Product = {
  id: string; price: number | null; pricing_mode: string; is_purchasable: boolean;
  in_stock: boolean; is_published: boolean; category: string; image_type?: string | null;
  size: string; quantity: number; brand_id?: string; brand_en?: string; brand_ar?: string; name_en?: string; name_ar?: string;
};
type Rule = { product_id: string; city_id: string; is_available: boolean; delivery_mode: string; delivery_fee: number | null };
type Item = { product_id: string; quantity: number; unit_price: number; line_total: number };
type Totals = { subtotal: unknown; delivery_fee: unknown; discount: unknown; final_total: unknown; customer_notes: string | null };
const cents = (value: unknown) => typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Math.round(Number(value) * 100) : NaN;

export function validateCheckoutPricing(order: Totals, items: Item[], products: Product[], rules: Rule[]) {
  let notes: { deliveryCity?: string; floorLevel?: string };
  try { notes = JSON.parse(order.customer_notes || '{}'); } catch { throw new Error('Checkout delivery details are missing.'); }
  const city = notes.deliveryCity;
  const floorFees: Record<string, number> = { ground: 0, first: 10, second: 20, higher: 0 };
  if (!city || !['riyadh', 'dammam', 'al-ahsa', 'jeddah', 'makkah', 'madinah'].includes(city) || !Object.hasOwn(floorFees, notes.floorLevel ?? '')) throw new Error('Checkout delivery details are missing.');
  if (!items.length || new Set(items.map((item) => item.product_id)).size !== items.length) throw new Error('Invalid order items.');
  let subtotal = 0, cartons = 0, bundles = 0, glass = 0, hasOffer = false, custom = false, customFee = 0;
  for (const item of items) {
    const product = products.find((entry) => entry.id === item.product_id);
    if (!product || !product.is_published || !product.is_purchasable || !product.in_stock || product.pricing_mode !== 'fixed' || product.price === null || !Number.isFinite(product.price) || product.price < 0) throw new Error('Catalog item is no longer purchasable.');
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw new Error('Invalid quantity.');
    const unit = cents(product.price), line = unit * item.quantity;
    if (!Number.isSafeInteger(line) || cents(item.unit_price) !== unit || cents(item.line_total) !== line) throw new Error('The product price has changed or does not match the catalog.');
    subtotal += line;
    const productRules = rules.filter((entry) => entry.product_id === product.id);
    if (productRules.length) custom = true;
    const rule = productRules.length ? productRules.find((entry) => entry.city_id === city) : {
      is_available: ['riyadh', 'dammam', 'al-ahsa'].includes(city), delivery_mode: product.category === 'offer' ? 'free' : 'paid', delivery_fee: product.category === 'offer' ? 0 : 25,
    };
    if (!rule?.is_available) throw new Error('Product delivery is unavailable in this city.');
    const fee = rule.delivery_mode === 'free' ? 0 : (rule.delivery_fee ?? 25);
    if (!Number.isFinite(fee) || fee < 0) throw new Error('Invalid delivery fee.');
    customFee = Math.max(customFee, fee);
    const offer = product.category === 'offer' || product.image_type === 'offer' || product.id.toLowerCase().startsWith('offer-');
    const identity = [product.id, product.brand_id, product.brand_en, product.brand_ar, product.name_ar, product.name_en].join(' ').toLowerCase();
    const bundle = ['rafa-makkah', 'rafa makkah', 'رفا مكة', 'رفا مكه'].some((marker) => identity.includes(marker)) && ((product.size === '250ml' && product.quantity === 24) || (product.size === '330ml' && product.quantity === 20));
    if (offer) hasOffer = true;
    else if (bundle) bundles += item.quantity;
    else if (product.category === 'glass') glass += item.quantity;
    else cartons += item.quantity;
  }
  const groups = [[cartons, 15, 20], [bundles, 20, 35], [glass, 10, 15]].filter(([quantity]) => quantity > 0);
  if (!hasOffer && (!groups.length || groups.some(([quantity, minimum]) => quantity < minimum))) throw new Error('Delivery minimum is not met.');
  const free = hasOffer || groups.every(([quantity, , minimum]) => quantity >= minimum);
  const delivery = cents((custom ? customFee : free ? 0 : 25) + floorFees[notes.floorLevel!]);
  if (cents(order.subtotal) !== subtotal || cents(order.delivery_fee) !== delivery || cents(order.discount) !== 0 || cents(order.final_total) !== subtotal + delivery) throw new Error('Checkout totals do not match server pricing.');
  return { subtotal: subtotal / 100, deliveryFee: delivery / 100, total: (subtotal + delivery) / 100 };
}
