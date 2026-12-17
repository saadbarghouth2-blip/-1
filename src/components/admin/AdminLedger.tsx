import { useMemo, useState, type MouseEvent } from 'react';
import { FileText, Image, Printer, Search } from 'lucide-react';
import type { AdminOrder } from '../../services/adminDashboard';
import { formatShortOrderReference } from '../../lib/invoice';
import { formatSarPrice } from '../../lib/utils';

type Props = {
  view: 'customers' | 'collections' | 'invoices';
  orders: AdminOrder[];
  busy: boolean;
  downloading: boolean;
  onInvoice: (order: AdminOrder, format: 'pdf' | 'png' | 'print') => void;
  onDetails: (order: AdminOrder, trigger: HTMLButtonElement) => void;
};
const labels = { paid: 'مدفوع', unpaid: 'غير مدفوع', pending_verification: 'قيد مراجعة التحويل' };
const titles = { customers: 'سجل العملاء', collections: 'التحصيل ومراجعة المدفوعات', invoices: 'مركز الفواتير' };
const descriptions = { customers: 'العملاء ونشاطهم في الفترة المختارة، بحسب الجوال أو البريد المسجل.', collections: 'قيمة الطلبات حسب حالة الدفع المسجلة؛ لا تمثل كشف تسوية بنكي.', invoices: 'نسخة حديثة من كل فاتورة تعكس حالة الدفع الحالية، جاهزة للحفظ والطباعة.' };
function phoneKey(value: string) {
  const digits = value.replace(/\D/g, '').replace(/^00/, '');
  return /^05\d{8}$/.test(digits) ? `966${digits.slice(1)}` : digits;
}
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('ar-SA');
}

export default function AdminLedger({ view, orders, busy, downloading, onInvoice, onDetails }: Props) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const money = (value: number) => formatSarPrice(value, true);
  const customers = useMemo(() => {
    const groups = new Map<string, { key: string; latest: AdminOrder; orders: AdminOrder[]; total: number; paid: number }>();
    for (const order of orders) {
      const key = phoneKey(order.customerPhone || '') || order.customerEmail?.trim().toLowerCase() || order.id;
      const group = groups.get(key) ?? { key, latest: order, orders: [], total: 0, paid: 0 };
      group.orders.push(order);
      group.total += order.finalTotal;
      if (order.paymentStatus === 'paid') group.paid += order.finalTotal;
      if (order.createdAt > group.latest.createdAt) group.latest = order;
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
  }, [orders]);
  const needle = query.trim().toLowerCase();
  const matches = (order: AdminOrder) => [order.customerName, order.customerPhone, order.customerEmail, order.customerAddress, order.paymentReference, order.id].some((value) => String(value ?? '').toLowerCase().includes(needle));
  const visibleOrders = orders.filter((order) => matches(order) && (status === 'all' || order.paymentStatus === status));
  const visibleCustomers = customers.filter((group) => group.orders.some(matches));
  const count = view === 'customers' ? visibleCustomers.length : visibleOrders.length;
  const pages = Math.max(1, Math.ceil(count / 15));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * 15;
  const totals = useMemo(() => (['paid', 'unpaid', 'pending_verification'] as const).map((key) => {
    const matching = orders.filter((order) => order.paymentStatus === key);
    return { key, count: matching.length, total: matching.reduce((sum, order) => sum + order.finalTotal, 0) };
  }), [orders]);
  const details = (order: AdminOrder, event: MouseEvent<HTMLButtonElement>) => onDetails(order, event.currentTarget);
  return <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#153b66]">
    <header className="border-b border-slate-200 px-4 py-5 sm:px-6"><p className="text-xs font-bold text-sky-700">مساحة الإدارة / {titles[view]}</p><h2 className="mt-1 text-xl font-black">{titles[view]}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{descriptions[view]}</p></header>
    <div className="grid divide-y divide-slate-100 border-b border-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:divide-x-reverse">
      {view === 'customers' ? [['عملاء في الفترة', customers.length], ['طلبات مسجلة', orders.length], ['قيمة الطلبات', money(orders.reduce((sum, order) => sum + order.finalTotal, 0))]].map(([label, value]) => <div key={label} className="p-4"><p className="text-xs font-bold text-slate-600">{label}</p><strong className="mt-2 block text-xl tabular-nums">{value}</strong></div>) : totals.map((entry) => <button key={entry.key} onClick={() => { setStatus(entry.key); setPage(1); }} aria-pressed={status === entry.key} className={`p-4 text-right transition hover:bg-sky-50 ${status === entry.key ? 'bg-sky-50 ring-1 ring-inset ring-sky-200' : ''}`}><p className="text-xs font-bold text-slate-600">{labels[entry.key]} · {entry.count} طلب</p><strong className={`mt-2 block text-xl tabular-nums ${entry.key === 'paid' ? 'text-emerald-700' : ''}`}>{money(entry.total)}</strong></button>)}
    </div>
    <div className="flex flex-wrap gap-3 p-4"><label className="relative min-w-0 flex-1"><span className="sr-only">بحث في {titles[view]}</span><Search className="absolute right-3 top-3 h-4 w-4 text-slate-400" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="اسم، جوال، بريد أو رقم طلب" className="min-h-11 w-full rounded-lg border border-slate-200 pl-3 pr-9 text-sm" /></label>{view !== 'customers' && <select aria-label="حالة الدفع" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm"><option value="all">كل حالات الدفع</option>{Object.entries(labels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>}</div>
    {busy && <p role="status" className="px-4 py-3 text-sm text-sky-800">جاري تحديث البيانات…</p>}
    <div className="space-y-0 divide-y divide-slate-100">
      {view === 'customers' ? visibleCustomers.slice(start, start + 15).map((customer) => <article key={customer.key} className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6"><div className="min-w-0"><h3 className="font-black">{customer.latest.customerName || 'عميل دون اسم'}</h3><p className="mt-1 break-words text-sm text-slate-600"><bdi>{customer.latest.customerPhone || '—'}</bdi> · <bdi>{customer.latest.customerEmail || 'بريد غير مسجل'}</bdi></p><p className="mt-1 break-words text-xs leading-6 text-slate-600">{customer.latest.customerAddress || 'عنوان غير مسجل'}</p><div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs"><span>{customer.orders.length} طلب</span><span>قيمة الطلبات: <b>{money(customer.total)}</b></span><span>المدفوع: <b className="text-emerald-700">{money(customer.paid)}</b></span></div></div><div className="text-xs text-slate-600"><p>آخر طلب: {dateLabel(customer.latest.createdAt)}</p><button type="button" onClick={(event) => details(customer.latest, event)} className="mt-2 min-h-11 rounded-lg border border-slate-200 px-4 font-bold text-[#153b66] hover:bg-sky-50">تفاصيل آخر طلب</button></div></article>) : visibleOrders.slice(start, start + 15).map((order) => <article key={order.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(130px,.6fr)_auto] lg:items-center sm:px-6"><div className="min-w-0"><button type="button" onClick={(event) => details(order, event)} className="min-h-11 text-right font-black underline-offset-4 hover:underline">{order.customerName || 'عميل دون اسم'} <bdi className="mr-2 font-mono text-xs text-slate-500">#{formatShortOrderReference(order.paymentReference || order.id)}</bdi></button><p className="text-xs text-slate-600">{dateLabel(order.createdAt)} · <bdi>{order.customerPhone || '—'}</bdi> · {order.totalItems} وحدة</p></div><div><strong className="block tabular-nums">{money(order.finalTotal)}</strong><span className={`mt-1 inline-block rounded-md px-2 py-1 text-xs font-bold ${order.paymentStatus === 'paid' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{labels[order.paymentStatus]}</span></div><div className="flex flex-wrap gap-2">{view === 'invoices' ? (['pdf', 'png', 'print'] as const).map((format) => { const Icon = format === 'pdf' ? FileText : format === 'png' ? Image : Printer; return <button type="button" key={format} disabled={downloading} onClick={() => onInvoice(order, format)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-bold hover:bg-sky-50 disabled:opacity-40"><Icon className="h-4 w-4" />{format === 'pdf' ? 'PDF' : format === 'png' ? 'صورة' : 'طباعة'}</button>; }) : <button type="button" onClick={(event) => details(order, event)} className="min-h-11 rounded-lg border border-slate-200 px-4 text-xs font-bold hover:bg-sky-50">مراجعة تفاصيل الطلب</button>}</div></article>)}
      {!count && !busy && <p className="p-10 text-center text-sm text-slate-600">لا توجد سجلات تطابق الفترة والبحث المحددين.</p>}
    </div>
    <nav aria-label={`صفحات ${titles[view]}`} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 p-4 text-xs"><p aria-live="polite">{count ? `${start + 1}–${Math.min(start + 15, count)} من ${count}` : '0 سجل'} · صفحة {currentPage} من {pages}</p><div className="flex gap-2"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="min-h-11 rounded-lg border border-slate-200 bg-white px-4 font-bold disabled:opacity-40">السابق</button><button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="min-h-11 rounded-lg bg-[#153b66] px-4 font-bold text-white disabled:opacity-40">التالي</button></div></nav>
  </section>;
}
