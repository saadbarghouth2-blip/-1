import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useWebAuth } from '../features/auth/WebAuthProvider';
import { PRODUCT_ADMIN_EMAIL } from '../lib/adminAccess';

export default function AdminAccessGate({ children }: { children: ReactNode }) {
  const { authReady, isConfigured, session, requestEmailOtp, confirmAdminEmailOtp, adminVerifiedUserId, clearAdminVerification } = useWebAuth();
  const [sent, setSent] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [remaining, setRemaining] = useState(0);
  const retryAt = useRef(0);
  const inFlight = useRef(false);
  const allowed = Boolean(session?.userId && adminVerifiedUserId === session.userId);

  useEffect(() => {
    const timer = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((retryAt.current - Date.now()) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!allowed) return;
    const timer = window.setTimeout(clearAdminVerification, 20 * 60 * 1000);
    return () => window.clearTimeout(timer);
  }, [allowed, clearAdminVerification]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || (!sent && Date.now() < retryAt.current)) return;
    inFlight.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      if (sent) {
        await confirmAdminEmailOtp(PRODUCT_ADMIN_EMAIL, token);
      } else {
        await requestEmailOtp(PRODUCT_ADMIN_EMAIL);
        retryAt.current = Date.now() + 60000;
        setRemaining(60); setSent(true);
        setNotice('تم إرسال كود الدخول إلى بريد الإدارة المعتمد.');
      }
    } catch {
      setError(sent ? 'تعذر تأكيد الكود. راجعه أو اطلب كودًا جديدًا.' : 'تعذر إرسال الكود الآن. حاول مرة أخرى لاحقًا.');
    } finally { inFlight.current = false; setBusy(false); }
  };

  if (allowed && authReady && isConfigured) return <>{children}</>;
  return <main dir="rtl" className="relative z-10 flex min-h-[75vh] items-center justify-center px-4 py-24">
    <section className="w-full max-w-md rounded-[2rem] border border-slate-200 bg-white p-7 shadow-xl">
      <h1 className="text-2xl font-black text-[#153b66]">التحقق لدخول الإدارة</h1>
      <p className="mt-3 text-sm leading-7 text-slate-600">يلزم كود جديد يُرسل إلى بريد الإدارة المعتمد لفتح المبيعات والحسابات وإدارة المنتجات.</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {sent && <label className="block text-sm font-bold text-slate-700">كود الدخول<input autoFocus required value={token} onChange={(event) => setToken(event.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-center tracking-widest" /></label>}
        {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={!authReady || !isConfigured || busy || (!sent && remaining > 0)} className="w-full rounded-xl bg-[#153b66] px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? 'جارٍ التحقق…' : sent ? 'تأكيد الكود ودخول الإدارة' : remaining ? `انتظر ${remaining} ثانية` : 'إرسال كود إلى بريد الإدارة'}</button>
        {sent && <button type="button" disabled={busy || remaining > 0} onClick={() => { setSent(false); setToken(''); setNotice(''); }} className="text-sm font-bold text-[#153b66] disabled:opacity-50">{remaining ? `إعادة الإرسال بعد ${remaining} ثانية` : 'طلب كود جديد'}</button>}
      </form>
      <Link to="/" className="mt-5 block text-center text-sm font-bold text-slate-600">العودة إلى المتجر</Link>
    </section>
  </main>;
}
