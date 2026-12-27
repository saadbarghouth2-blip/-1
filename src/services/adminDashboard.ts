import { isCurrentUserProductAdmin } from './productAdmin';
import { loadOrderFulfillment, type FulfillmentStatus } from './orderFulfillment';
import { isSaudiAnalyticsOrder } from '../lib/orderMarketEligibility';
import { getDeliveryFeeBreakdown } from '../lib/deliveryFeeBreakdown';
import { getSupabaseClient, getSupabaseConfigError, isSupabaseConfigured } from '../lib/supabase';

export type AdminOrder = {
  fulfillmentStatus?: FulfillmentStatus;
  financialDataIssues?: string[];
  paymentEventStatus?: 'initiated' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  id: string;
  paymentReference: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerAddress: string | null;
  customerLat: number | null;
  customerLng: number | null;
  source: string;
  channel: string | null;
  paymentMethod: string | null;
  paymentStatus: 'paid' | 'unpaid' | 'pending_verification';
  totalItems: number;
  subtotal: number;
  deliveryFee: number;
  floorDeliveryFee?: number;
  discount: number;
  finalTotal: number;
  createdAt: string;
};

export type AdminOrderItem = {
  financialDataIssues?: string[];
  orderId: string;
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  image: string | null;
};

export type AdminSalesDashboard = {
  fulfillmentConfigured?: boolean;
  totalOrders: number;
  totalRevenue: number;
  totalItems: number;
  averageOrderValue: number;
  orders: AdminOrder[];
  items: AdminOrderItem[];
  recentOrders: AdminOrder[];
  topProducts: Array<{
    productId: string;
    name: string;
    quantity: number;
    revenue: number;
  }>;
};

export type AdminPaymentStatus = AdminOrder['paymentStatus'];

function getClient() {
  if (!isSupabaseConfigured()) {
    throw new Error(getSupabaseConfigError());
  }

  return getSupabaseClient();
}

function parseOrderNotes(
  value: unknown,
  fallbackSource: unknown,
): Pick<AdminOrder, 'source' | 'channel' | 'paymentMethod' | 'paymentStatus' | 'floorDeliveryFee'> {
  const source = typeof fallbackSource === 'string' && fallbackSource ? fallbackSource : 'unknown';
  if (typeof value !== 'string' || !value.trim()) {
    return { source, channel: null, paymentMethod: null, paymentStatus: 'paid' as const };
  }

  try {
    const notes = JSON.parse(value) as {
      source?: unknown;
      channel?: unknown;
      paymentMethod?: unknown;
      paymentStatus?: unknown;
      floorDeliveryFee?: unknown;
    };
    const paymentStatus = notes.paymentStatus === 'unpaid' || notes.paymentStatus === 'pending_verification'
      ? notes.paymentStatus
      : 'paid';
    return {
      source: typeof notes.source === 'string' ? notes.source : source,
      channel: typeof notes.channel === 'string' ? notes.channel : null,
      paymentMethod: typeof notes.paymentMethod === 'string' ? notes.paymentMethod : null,
      paymentStatus,
      floorDeliveryFee: typeof notes.floorDeliveryFee === 'number' ? notes.floorDeliveryFee : undefined,
    };
  } catch {
    return { source, channel: null, paymentMethod: null, paymentStatus: 'paid' as const };
  }
}

const SALES_PAGE_SIZE = 1000;

type AdminOrderRow = {
  id: string;
  payment_reference: string;
  source: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  customer_address: string | null;
  customer_lat: number | string | null;
  customer_lng: number | string | null;
  customer_notes: string | null;
  total_items: number | string | null;
  subtotal: number | string | null;
  delivery_fee: number | string | null;
  discount: number | string | null;
  final_total: number | string | null;
  created_at: string;
};

type AdminOrderItemRow = {
  order_id: string;
  product_id: string;
  name: string;
  quantity: number | string | null;
  unit_price: number | string | null;
  line_total: number | string | null;
  image: string | null;
  created_at: string;
};

type PaymentEventRow = {
  order_id: string;
  status: 'initiated' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  created_at: string;
};

async function loadAllOrderRows(client: ReturnType<typeof getClient>) {
  const rows: AdminOrderRow[] = [];
  for (let start = 0; ; start += SALES_PAGE_SIZE) {
    const { data, error } = await client
      .from('orders')
      .select('id, payment_reference, source, customer_name, customer_phone, customer_email, customer_address, customer_lat, customer_lng, customer_notes, total_items, subtotal, delivery_fee, discount, final_total, created_at')
      .order('created_at', { ascending: false })
      .range(start, start + SALES_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data ?? []) as AdminOrderRow[];
    rows.push(...page);
    if (page.length < SALES_PAGE_SIZE) return rows;
  }
}

async function loadAllOrderItemRows(client: ReturnType<typeof getClient>) {
  const rows: AdminOrderItemRow[] = [];
  for (let start = 0; ; start += SALES_PAGE_SIZE) {
    const { data, error } = await client
      .from('order_items')
      .select('order_id, product_id, name, quantity, unit_price, line_total, image, created_at')
      .order('created_at', { ascending: false })
      .range(start, start + SALES_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data ?? []) as AdminOrderItemRow[];
    rows.push(...page);
    if (page.length < SALES_PAGE_SIZE) return rows;
  }
}

async function loadLatestPaymentEvents(client: ReturnType<typeof getClient>) {
  const { data, error } = await client
    .from('payment_events')
    .select('order_id, status, created_at')
    .eq('is_live', true)
    .order('created_at', { ascending: false });

  // The site remains compatible before the optional payment-events SQL is installed.
  if (error) return new Map<string, PaymentEventRow['status']>();

  const latest = new Map<string, PaymentEventRow['status']>();
  ((data ?? []) as PaymentEventRow[]).forEach((event) => {
    if (!latest.has(event.order_id)) latest.set(event.order_id, event.status);
  });
  return latest;
}

function getDisplayedPaymentStatus(
  eventStatus: PaymentEventRow['status'] | undefined,
  fallback: AdminOrder['paymentStatus'],
): AdminOrder['paymentStatus'] {
  if (!eventStatus) return fallback;
  if (eventStatus === 'paid') return 'paid';
  if (eventStatus === 'initiated' || eventStatus === 'pending') return 'pending_verification';
  return 'unpaid';
}

function toPaymentEventStatus(status: AdminPaymentStatus): PaymentEventRow['status'] {
  if (status === 'paid') return 'paid';
  if (status === 'pending_verification') return 'pending';
  return 'failed';
}

export async function recordAdminPaymentStatus(
  email: string | null | undefined,
  orderId: string,
  status: AdminPaymentStatus,
  amount: number,
) {
  const allowed = await isCurrentUserProductAdmin(email);
  if (!allowed) {
    throw new Error('This account is not allowed to change payment status.');
  }

  const client = getClient();
  const uniquePart = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const { error } = await client.from('payment_events').insert({
    order_id: orderId,
    provider: 'admin',
    provider_event_id: `admin:${orderId}:${uniquePart}`,
    status: toPaymentEventStatus(status),
    amount: Math.max(0, Number(amount) || 0),
    currency: 'SAR',
    is_live: true,
  });

  if (error) throw error;
}

export async function loadAdminSalesDashboard(email: string | null | undefined): Promise<AdminSalesDashboard> {
  const allowed = await isCurrentUserProductAdmin(email);
  if (!allowed) {
    throw new Error('This account is not allowed to view admin dashboard data.');
  }

  const client = getClient();
  const [orderRows, itemRows, latestPaymentEvents, fulfillment] = await Promise.all([
    loadAllOrderRows(client),
    loadAllOrderItemRows(client),
    loadLatestPaymentEvents(client),
    loadOrderFulfillment(),
  ]);

  const rawMoneyIssues = (fields: Record<string, unknown>) => Object.entries(fields).filter(([, value]) => value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0).map(([name]) => `قيمة مالية ناقصة أو غير صالحة: ${name}`);
  const orders = orderRows.map((order) => {
    const orderMetadata = parseOrderNotes(order.customer_notes, order.source);
    return {
      id: order.id,
      fulfillmentStatus: fulfillment.statuses.get(order.id) ?? 'unknown',
      financialDataIssues: rawMoneyIssues({ subtotal: order.subtotal, finalTotal: order.final_total, deliveryFee: order.delivery_fee, discount: order.discount }),
      paymentEventStatus: latestPaymentEvents.get(order.id),
      paymentReference: order.payment_reference,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      customerEmail: order.customer_email,
      customerAddress: order.customer_address,
      customerLat: order.customer_lat == null ? null : Number(order.customer_lat),
      customerLng: order.customer_lng == null ? null : Number(order.customer_lng),
      source: orderMetadata.source,
      channel: orderMetadata.channel,
      paymentMethod: orderMetadata.paymentMethod,
      paymentStatus: getDisplayedPaymentStatus(latestPaymentEvents.get(order.id), orderMetadata.paymentStatus),
      totalItems: Number(order.total_items ?? 0),
      subtotal: Number(order.subtotal ?? 0),
      deliveryFee: Number(order.delivery_fee ?? 0),
      floorDeliveryFee: getDeliveryFeeBreakdown(Number(order.delivery_fee ?? 0), orderMetadata.floorDeliveryFee).hasFloorBreakdown
        ? orderMetadata.floorDeliveryFee : undefined,
      discount: Number(order.discount ?? 0),
      finalTotal: Number(order.final_total ?? 0),
      createdAt: order.created_at,
    };
  }) satisfies AdminOrder[];

  const items = itemRows.map((item) => ({
    financialDataIssues: rawMoneyIssues({ quantity: item.quantity, unitPrice: item.unit_price, lineTotal: item.line_total }),
    orderId: item.order_id,
    productId: item.product_id,
    name: item.name,
    quantity: Number(item.quantity ?? 0),
    unitPrice: Number(item.unit_price ?? 0),
    lineTotal: Number(item.line_total ?? 0),
    image: item.image,
  })) satisfies AdminOrderItem[];

  const analyticsOrders=orders.filter(isSaudiAnalyticsOrder);
  const analyticsIds=new Set(analyticsOrders.map(order=>order.id));
  const totalRevenue = analyticsOrders.reduce((sum, order) => sum + order.finalTotal, 0);
  const totalItems = analyticsOrders.reduce((sum, order) => sum + order.totalItems, 0);
  const products = new Map<string, { productId: string; name: string; quantity: number; revenue: number }>();

  items.forEach((item) => {
    if(!analyticsIds.has(item.orderId))return;
    const current = products.get(item.productId) ?? {
      productId: item.productId,
      name: item.name,
      quantity: 0,
      revenue: 0,
    };

    current.quantity += item.quantity;
    current.revenue += item.lineTotal;
    products.set(item.productId, current);
  });

  return {
    fulfillmentConfigured: fulfillment.configured,
    totalOrders: analyticsOrders.length,
    totalRevenue,
    totalItems,
    averageOrderValue: analyticsOrders.length > 0 ? totalRevenue / analyticsOrders.length : 0,
    orders,
    items,
    recentOrders: orders.slice(0, 12),
    topProducts: Array.from(products.values())
      .sort((left, right) => right.revenue - left.revenue)
      .slice(0, 8),
  };
}
