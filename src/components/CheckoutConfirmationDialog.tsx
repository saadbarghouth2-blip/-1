import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { FileText, Image, Printer } from 'lucide-react';
import { formatShortOrderReference, type InvoiceData, type InvoiceDownloadFormat } from '../lib/invoice';
import OrderReceiptSummary from './OrderReceiptSummary';

type Props = {
  channel: 'email' | 'whatsapp' | null;
  reference: string;
  isRTL: boolean;
  invoice: InvoiceData | null;
  notice: string;
  downloading: InvoiceDownloadFormat | null;
  printing: boolean;
  onDownload: (format: InvoiceDownloadFormat) => void;
  onPrint: () => void;
  onFinish: () => void;
};

/** Body portal escapes transformed page transitions and their stacking contexts. */
export default function CheckoutConfirmationDialog({ channel, reference, isRTL, invoice, notice, downloading, printing, onDownload, onPrint, onFinish }: Props) {
  const reduce = useReducedMotion();
  const dialogRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const busy = downloading !== null || printing;
  const t = (ar: string, en: string) => isRTL ? ar : en;
  useEffect(() => {
    if (!channel) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    const padding = document.body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    // Focus the heading without scrolling the receipt to its final action.
    const frame = requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      headingRef.current?.focus({ preventScroll: true });
    });
    const focusInside = (event: FocusEvent) => {
      if (dialogRef.current && !dialogRef.current.contains(event.target as Node)) headingRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('focusin', focusInside);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', focusInside);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = padding;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [channel]);

  if (typeof document === 'undefined') return null;
  return createPortal(<AnimatePresence>{channel && <motion.div
    data-checkout-confirmation-overlay
    className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#071c32]/70 px-3 backdrop-blur-sm sm:px-6"
    style={{ paddingTop: 'max(12px, env(safe-area-inset-top))', paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.28 }}
    onKeyDown={(event) => {
      if (event.key === 'Escape') { event.stopPropagation(); if (!busy) { event.preventDefault(); onFinish(); } return; }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const elements = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), [href], summary, [tabindex="0"]')).filter((element) => element.getClientRects().length > 0);
      const first = elements[0], last = elements[elements.length - 1];
      if (!first) { event.preventDefault(); headingRef.current?.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === headingRef.current)) { event.preventDefault(); first.focus(); }
    }}>
    <motion.section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="order-confirmed-title" aria-describedby="order-confirmed-description" dir={isRTL ? 'rtl' : 'ltr'}
      className="flex w-full max-w-xl flex-col overflow-hidden rounded-[1.5rem] border border-white/60 bg-white text-center shadow-[0_28px_100px_-20px_rgba(0,0,0,0.5)] sm:rounded-[1.75rem]"
      style={{ maxHeight: 'calc(100dvh - max(12px, env(safe-area-inset-top)) - max(12px, env(safe-area-inset-bottom)))' }}
      initial={{ opacity: 0, scale: reduce ? 1 : 0.975, y: reduce ? 0 : 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: reduce ? 1 : 0.985 }}
      transition={{ duration: reduce ? 0 : 0.48, ease: [0.22, 1, 0.36, 1] }}>
      <div ref={scrollRef} className="min-h-0 overflow-y-auto overscroll-contain" style={{ WebkitOverflowScrolling: 'touch' }}>
        <header className="border-b border-sky-100 bg-[#f0f9fc] px-4 py-5 sm:px-7 sm:py-6">
          <motion.div aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-emerald-200 bg-white shadow-sm sm:h-16 sm:w-16"
            initial={{ scale: reduce ? 1 : 0.82, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.14, duration: reduce ? 0 : 0.45 }}>
            <svg viewBox="0 0 48 48" className="h-9 w-9 fill-none text-emerald-600"><motion.path d="M11 25l9 9 18-20" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ delay: reduce ? 0 : 0.28, duration: reduce ? 0 : 0.55, ease: 'easeOut' }} /></svg>
          </motion.div>
          <h2 ref={headingRef} tabIndex={-1} id="order-confirmed-title" className="mt-3 text-xl font-black leading-relaxed text-[#153b66] outline-none sm:text-2xl">{t('تم تأكيد طلبك بنجاح', 'Your order was confirmed')}</h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">{t('شكرًا لاختيارك متجر ريق', 'Thank you for choosing Riq Store')}</p>
        </header>
        <div className="px-4 py-4 sm:px-7 sm:py-5">
          <motion.div className="rounded-xl border border-sky-100 bg-sky-50/60 p-4" initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.28, duration: reduce ? 0 : 0.5 }}>
            <p className="text-xs font-bold text-slate-500">{t('رقم طلبك', 'Your order number')}</p>
            <p dir="ltr" className="mt-2 font-mono text-2xl font-black tracking-wider text-[#153b66]">#{formatShortOrderReference(reference)}</p>
            <p className="mt-2 text-xs leading-6 text-slate-600">{t('احتفظ بهذا الرقم لمتابعة طلبك معنا.', 'Keep this reference to follow up with our team.')}</p>
          </motion.div>
          <p id="order-confirmed-description" className="mt-4 text-sm leading-7 text-slate-600">{channel === 'whatsapp' ? t('تم فتح واتساب لإرسال تفاصيل الطلب ومتابعته مع خدمة العملاء.', 'WhatsApp has been opened to send and follow up on your order.') : t('تم إرسال الطلب، وسنراجع التفاصيل ونتواصل معك عند الحاجة.', 'Your order was sent. We will review the details and contact you if needed.')}</p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button type="button" disabled={busy} onClick={() => onDownload('pdf')} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#153b66] px-2 text-sm font-bold text-white disabled:opacity-50"><FileText className="h-4 w-4 shrink-0" />{downloading === 'pdf' ? t('جارٍ التجهيز…', 'Preparing…') : t('تنزيل PDF', 'Download PDF')}</button>
            <button type="button" disabled={busy} onClick={() => onDownload('png')} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-2 text-sm font-bold text-[#153b66] disabled:opacity-50"><Image className="h-4 w-4 shrink-0" />{downloading === 'png' ? t('جارٍ التجهيز…', 'Preparing…') : t('حفظ صورة', 'Save image')}</button>
            <button type="button" disabled={busy} onClick={onPrint} className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 px-2 text-sm font-bold text-[#153b66] disabled:opacity-50 sm:col-span-1"><Printer className="h-4 w-4 shrink-0" />{printing ? t('جارٍ فتح الطباعة…', 'Opening…') : t('طباعة الفاتورة', 'Print invoice')}</button>
          </div>
          {notice && <p role="status" className="mt-3 break-words text-xs leading-6 text-slate-600">{notice}</p>}
          {invoice && <OrderReceiptSummary invoice={invoice} isRTL={isRTL} />}
        </div>
      </div>
      <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-7">
        <button type="button" disabled={busy} onClick={onFinish} className="min-h-12 w-full rounded-xl bg-[#153b66] px-4 py-3 text-sm font-black text-white transition-colors hover:bg-[#0f2f53] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:opacity-50">{t('حسنًا، العودة للمتجر', 'OK, back to store')}</button>
      </footer>
    </motion.section>
  </motion.div>}</AnimatePresence>, document.body);
}
