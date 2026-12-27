import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileText, Image, Loader2, Printer, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { downloadInvoice, formatShortOrderReference, printInvoice } from '../lib/invoice';
import { getNgeniusPaymentStatus, isNgeniusCheckoutEnabled, startNgeniusHostedPayment, type NgeniusPaymentResult as Result } from '../services/nGenius';
import OrderReceiptSummary from './OrderReceiptSummary';

/** This page trusts only an authenticated server response, never redirect query flags. */
export default function NgeniusPaymentResult({ reference, isRTL, onFinish }: { reference: string; isRTL: boolean; onFinish: () => void }) {
  const navigate = useNavigate();
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);
  const [exporting, setExporting] = useState('');
  const [notice, setNotice] = useState('');
  const busy = useRef(false);
  const mounted = useRef(true);
  const t = (ar: string, en: string) => isRTL ? ar : en;
  const check = useCallback(async () => {
    if (!reference || busy.current) return;
    busy.current = true;
    setChecking(true);
    setNotice('');
    try {
      const next = await getNgeniusPaymentStatus(reference);
      if (mounted.current) setResult(next);
    } catch {
      if (mounted.current) setNotice(isRTL ? 'تعذر التحقق الآن. لا تكرر الدفع؛ جرّب تحديث الحالة أو تواصل معنا برقم الطلب.' : 'Unable to verify now. Do not pay again; refresh the status or contact us with your reference.');
    } finally {
      busy.current = false;
      if (mounted.current) setChecking(false);
    }
  }, [reference, isRTL]);
  useEffect(() => {
    mounted.current = true;
    void check();
    return () => { mounted.current = false; };
  }, [check]);
  useEffect(() => {
    if (result?.status !== 'pending') return;
    let attempts = 0;
    const timer = setInterval(() => { if (++attempts >= 5) clearInterval(timer); void check(); }, 5000);
    return () => clearInterval(timer);
  }, [check, result?.status]);
  const paid = result?.status === 'paid';
  const failed = result?.status === 'failed' || result?.status === 'cancelled';
  const exportInvoice = async (format: 'pdf' | 'png' | 'print') => {
    if (!result || exporting) return;
    setExporting(format);
    try { if (format === 'print') await printInvoice(result.invoice); else await downloadInvoice(result.invoice, format); }
    catch { setNotice(t('تعذر تجهيز الفاتورة. حاول تنزيل PDF أو تواصل معنا.', 'Unable to prepare the invoice. Try PDF or contact support.')); }
    finally { setExporting(''); }
  };
  const retry = async () => {
    if (!failed || busy.current) return;
    busy.current = true;
    setChecking(true);
    try { const payment = await startNgeniusHostedPayment(reference); window.location.assign(payment.paymentUrl); }
    catch { setNotice(t('تعذر بدء محاولة جديدة. حدّث حالة الطلب قبل الدفع مرة أخرى.', 'Unable to start another attempt. Check your order status before paying again.')); setChecking(false); busy.current = false; }
  };
  return <main dir={isRTL ? 'rtl' : 'ltr'} className="relative z-10 mx-auto min-h-[70vh] max-w-2xl px-4 pb-16 pt-28 sm:pt-36">
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl sm:p-8">
      <div role="status" aria-live="polite" className="text-center">
        {paid ? <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600 motion-safe:animate-in motion-safe:zoom-in" /> : <RefreshCw className={`mx-auto h-10 w-10 text-[#153b66] ${checking ? 'motion-safe:animate-spin' : ''}`} />}
        <h1 className="mt-4 text-xl font-black text-[#153b66]">{paid ? t('تم تأكيد الدفع بنجاح', 'Payment confirmed') : failed ? t('الدفع لم يكتمل', 'Payment was not completed') : result?.status === 'refunded' ? t('تم تسجيل استرداد للدفعة', 'Payment refund recorded') : t('التحقق من حالة الدفع', 'Checking payment status')}</h1>
        <p dir="ltr" className="mt-3 font-mono font-bold text-slate-600">#{formatShortOrderReference(reference)}</p>
        {!paid && !failed && <p className="mt-3 text-sm leading-7 text-slate-600">{t('لا تعيد الدفع أثناء التحقق. يمكنك تحديث الحالة بأمان.', 'Do not pay again while verification is in progress. You can safely refresh the status.')}</p>}
        {result?.environment === 'sandbox' && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-900">{t('بيئة اختبار — هذه ليست دفعة حقيقية.', 'Sandbox — this is not a real payment.')}</p>}
      </div>
      {notice && <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-900">{notice}</p>}
      {!reference && <p role="alert" className="mt-4 text-sm text-red-700">{t('رقم الطلب غير موجود. تواصل مع خدمة العملاء.', 'Missing order reference. Contact customer support.')}</p>}
      <button type="button" disabled={checking || !reference} onClick={() => void check()} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-bold text-[#153b66] disabled:opacity-50">{checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{t('تحديث حالة الدفع', 'Refresh payment status')}</button>
      {result && <>
        <OrderReceiptSummary invoice={result.invoice} isRTL={isRTL} verifiedPayment={paid} />
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">{(['pdf', 'png', 'print'] as const).map((format) => { const Icon = format === 'pdf' ? FileText : format === 'png' ? Image : Printer; return <button key={format} type="button" disabled={Boolean(exporting)} onClick={() => void exportInvoice(format)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#153b66] px-3 text-sm font-bold text-white disabled:opacity-50"><Icon className="h-4 w-4" />{format === 'pdf' ? 'PDF' : format === 'png' ? t('حفظ صورة', 'Save image') : t('طباعة', 'Print')}</button>; })}</div>
      </>}
      {failed && isNgeniusCheckoutEnabled() && <button type="button" disabled={checking} onClick={() => void retry()} className="mt-4 min-h-12 w-full rounded-xl bg-[#153b66] px-4 font-bold text-white disabled:opacity-50">{t('إعادة محاولة الدفع لنفس الطلب', 'Retry payment for this order')}</button>}
      <button type="button" onClick={() => { if (paid) onFinish(); else navigate('/', { replace: true }); }} className="mt-4 min-h-12 w-full rounded-xl border border-slate-200 px-4 font-bold text-[#153b66]">{t('العودة إلى المتجر', 'Return to store')}</button>
    </section>
  </main>;
}
