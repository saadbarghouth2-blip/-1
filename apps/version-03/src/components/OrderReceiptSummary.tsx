import { formatSarPrice } from '../lib/utils';
import type { InvoiceData } from '../lib/invoice';

/** Lightweight HTML receipt: exporting the full invoice stays an on-demand action. */
export default function OrderReceiptSummary({ invoice, isRTL, verifiedPayment = false }: { invoice: InvoiceData; isRTL: boolean; verifiedPayment?: boolean }) {
  const t = (ar: string, en: string) => isRTL ? ar : en;
  const issuedDate = new Date(invoice.issuedAt);
  const issuedLabel = Number.isNaN(issuedDate.getTime()) ? null : issuedDate.toLocaleString(isRTL ? 'ar-SA' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  const status = invoice.paymentStatus === 'paid' ? t('مدفوع', 'Paid') : invoice.paymentStatus === 'pending_verification' ? t('بانتظار مراجعة التحويل', 'Transfer under review') : t('غير مدفوع', 'Unpaid');
  return (
    <section aria-label={t('فاتورة الطلب', 'Order invoice')} className="mt-5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <h3 className="text-base font-black text-[#153b66]">{t('فاتورة طلبك', 'Your order invoice')}</h3>
        <span className={`rounded-md px-3 py-1.5 text-xs font-bold ${invoice.paymentStatus === 'paid' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>{status}</span>
      </div>
      <dl className="grid grid-cols-1 gap-3 py-4 text-sm sm:grid-cols-2">
        {issuedLabel && <div className="sm:col-span-2"><dt className="text-xs text-slate-500">{t('تاريخ إصدار الفاتورة', 'Invoice issued')}</dt><dd className="mt-1 text-slate-700"><time dateTime={issuedDate.toISOString()}>{issuedLabel}</time></dd></div>}
        <div><dt className="text-xs text-slate-500">{t('العميل', 'Customer')}</dt><dd className="mt-1 break-words font-bold text-slate-800">{invoice.customerName}</dd><dd dir="ltr" className="mt-1 text-start text-xs text-slate-600">{invoice.customerPhone}</dd></div>
        <div><dt className="text-xs text-slate-500">{t('طريقة الدفع', 'Payment method')}</dt><dd className="mt-1 font-bold text-slate-800">{invoice.paymentMethod}</dd></div>
        <div className="sm:col-span-2"><dt className="text-xs text-slate-500">{t('عنوان التوصيل', 'Delivery address')}</dt><dd className="mt-1 break-words leading-6 text-slate-700">{invoice.customerAddress}</dd></div>
        {invoice.customerEmail && <div className="min-w-0 sm:col-span-2"><dt className="text-xs text-slate-500">{t('البريد الإلكتروني', 'Email')}</dt><dd dir="ltr" className="mt-1 break-all text-start text-slate-700">{invoice.customerEmail}</dd></div>}
      </dl>
      <details open className="border-y border-slate-200">
        <summary className="cursor-pointer py-3 text-sm font-bold text-[#153b66] focus-visible:outline-sky-600">{t('تفاصيل المنتجات', 'Order items')} · {invoice.items.length}</summary>
        <ul className="divide-y divide-slate-100">
          {invoice.items.map((item, index) => <li key={`${index}-${item.name}`} className="flex justify-between gap-4 py-3 text-sm"><div className="min-w-0"><p className="break-words font-bold leading-6 text-slate-800">{item.name}</p><p className="mt-1 text-xs text-slate-500">{item.quantity} × {formatSarPrice(item.unitPrice, isRTL)}</p></div><span className="shrink-0 pt-1 text-xs font-bold text-[#153b66]">{formatSarPrice(item.lineTotal, isRTL)}</span></li>)}
        </ul>
      </details>
      <dl className="space-y-2 py-4 text-sm text-slate-600">
        <div className="flex justify-between gap-3"><dt>{t('المجموع الفرعي', 'Subtotal')}</dt><dd>{formatSarPrice(invoice.subtotal, isRTL)}</dd></div>
        <div className="flex justify-between gap-3"><dt>{t('رسوم التوصيل', 'Delivery')}</dt><dd>{formatSarPrice(invoice.deliveryFee, isRTL)}</dd></div>
        <div className="flex justify-between gap-3"><dt>{t('الخصم', 'Discount')}</dt><dd>{formatSarPrice(invoice.discount, isRTL)}</dd></div>
        <div className="flex justify-between gap-3"><dt>{t('الضريبة المشمولة 15٪', 'Included VAT 15%')}</dt><dd>{formatSarPrice(invoice.total * 15 / 115, isRTL)}</dd></div>
        <div className="flex justify-between gap-3 rounded-xl bg-[#153b66] px-4 py-4 text-base font-black text-white"><dt>{t('الإجمالي', 'Total')}</dt><dd>{formatSarPrice(invoice.total, isRTL)}</dd></div>
      </dl>
      <p className="text-xs leading-6 text-slate-500">{verifiedPayment ? t('تم التحقق من إتمام الدفع لدى شركة الدفع.', 'Payment completion has been verified with the payment provider.') : t('حالة الدفع الموضحة هي وقت تأكيد الطلب. تأكيد الطلب لا يعني إتمام الدفع.', 'Payment status is shown at confirmation. Order confirmation does not mean payment is complete.')}</p>
    </section>
  );
}
