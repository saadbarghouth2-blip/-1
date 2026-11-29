type InvoiceOrder = {
  payment_reference: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string | null;
  customer_notes: string | null;
  subtotal: number | string;
  delivery_fee: number | string;
  discount: number | string;
  final_total: number | string;
  locale: 'ar' | 'en';
  created_at: string;
};

function normalizeSaudiPhone(value: string) {
  const digits = value.replace(/\D/g, '');
  if (digits.startsWith('966')) return digits;
  if (digits.startsWith('05')) return `966${digits.slice(1)}`;
  if (digits.startsWith('5')) return `966${digits}`;
  return digits;
}

function formatSar(value: number | string, locale: 'ar' | 'en') {
  const amount = Number(value);
  const formatted = Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  return locale === 'en' ? `SAR ${formatted}` : `${formatted} ر.س`;
}

function formatOrderDate(value: string, locale: 'ar' | 'en') {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-SA' : 'ar-SA', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Riyadh',
  }).format(date);
}

function getPaymentMethod(value: string | null, locale: 'ar' | 'en') {
  let method = '';
  try {
    const notes = value ? JSON.parse(value) as { paymentMethod?: unknown } : null;
    method = typeof notes?.paymentMethod === 'string' ? notes.paymentMethod : '';
  } catch {
    method = '';
  }

  const labels: Record<string, { ar: string; en: string }> = {
    online: { ar: 'دفع إلكتروني', en: 'Online payment' },
    credit_card: { ar: 'بطاقة بنكية', en: 'Bank card' },
    bank_transfer: { ar: 'تحويل بنكي', en: 'Bank transfer' },
    cash_on_delivery: { ar: 'الدفع عند الاستلام', en: 'Cash on delivery' },
    pos_on_delivery: { ar: 'شبكة عند الاستلام', en: 'Card on delivery' },
  };
  return labels[method]?.[locale] ?? (locale === 'en' ? 'Online payment' : 'دفع إلكتروني');
}

function safeAddress(value: string | null, locale: 'ar' | 'en') {
  const address = value?.replace(/\s+/g, ' ').trim();
  if (!address) return locale === 'en' ? 'Confirmed with customer' : 'يتم تأكيد العنوان مع العميل';
  return address.slice(0, 500);
}

export async function sendPaidInvoiceTemplate(order: InvoiceOrder) {
  const token = Deno.env.get('META_WHATSAPP_TOKEN');
  const phoneNumberId = Deno.env.get('META_PHONE_NUMBER_ID');
  const graphVersion = Deno.env.get('META_GRAPH_API_VERSION');
  const templateName = order.locale === 'en'
    ? Deno.env.get('META_INVOICE_TEMPLATE_EN')
    : Deno.env.get('META_INVOICE_TEMPLATE_AR');

  if (!token || !phoneNumberId || !graphVersion || !templateName) {
    throw new Error('WhatsApp server secrets or approved template name are missing.');
  }

  const response = await fetch(
    `https://graph.facebook.com/${encodeURIComponent(graphVersion)}/${encodeURIComponent(phoneNumberId)}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalizeSaudiPhone(order.customer_phone),
        type: 'template',
        template: {
          name: templateName,
          language: { code: order.locale === 'en' ? 'en_US' : 'ar' },
          components: [{
            type: 'body',
            parameters: [
              { type: 'text', text: order.customer_name },
              { type: 'text', text: order.payment_reference },
              { type: 'text', text: formatOrderDate(order.created_at, order.locale) },
              { type: 'text', text: getPaymentMethod(order.customer_notes, order.locale) },
              { type: 'text', text: formatSar(order.subtotal, order.locale) },
              { type: 'text', text: formatSar(order.delivery_fee, order.locale) },
              { type: 'text', text: formatSar(order.discount, order.locale) },
              { type: 'text', text: formatSar(order.final_total, order.locale) },
              { type: 'text', text: safeAddress(order.customer_address, order.locale) },
            ],
          }],
        },
      }),
    },
  );

  const payload = await response.json();
  if (!response.ok) {
    const message = payload?.error?.message ?? 'WhatsApp Cloud API rejected the message.';
    throw new Error(message);
  }

  return {
    messageId: payload?.messages?.[0]?.id as string | undefined,
    templateName,
  };
}
