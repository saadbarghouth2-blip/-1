import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, CircleAlert, Crosshair, Layers3, ListFilter, MapPinned, MapPin, Navigation, Radar, RotateCcw } from 'lucide-react';
import type { AdminOrder } from '../../services/adminDashboard';
import { formatSarPrice } from '../../lib/utils';
import { formatShortOrderReference } from '../../lib/invoice';

const LEAFLET_SCRIPT = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_STYLE = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';

type LeafletMap = { remove: () => void; setView: (coords: [number, number], zoom: number) => LeafletMap };
type LeafletLayerGroup = { addTo: (map: LeafletMap) => LeafletLayerGroup; clearLayers: () => LeafletLayerGroup };
type LeafletApi = {
  map: (element: HTMLElement, options?: unknown) => LeafletMap;
  tileLayer: (url: string, options?: unknown) => { addTo: (map: LeafletMap) => void };
  marker: (coords: [number, number], options?: unknown) => { addTo: (map: LeafletMap | LeafletLayerGroup) => { bindPopup: (html: string, options?: unknown) => void } };
  divIcon: (options: unknown) => unknown;
  layerGroup: () => LeafletLayerGroup;
};
declare global { interface Window { L?: LeafletApi } }
type PaymentTone = 'paid' | 'pending' | 'unpaid';

function loadStyle() {
  if (document.querySelector(`link[href="${LEAFLET_STYLE}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = LEAFLET_STYLE; document.head.appendChild(link);
}
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${LEAFLET_SCRIPT}"]`);
  if (existing) return new Promise<LeafletApi>((resolve, reject) => {
    existing.addEventListener('load', () => window.L ? resolve(window.L) : reject(new Error('Leaflet unavailable')), { once: true });
    existing.addEventListener('error', () => reject(new Error('Leaflet failed')), { once: true });
  });
  return new Promise<LeafletApi>((resolve, reject) => {
    const script = document.createElement('script'); script.src = LEAFLET_SCRIPT;
    script.onload = () => window.L ? resolve(window.L) : reject(new Error('Leaflet unavailable'));
    script.onerror = () => reject(new Error('Leaflet failed')); document.head.appendChild(script);
  });
}
function escapeHtml(value: unknown) { return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'); }
function isValidCoordinate(order: AdminOrder) { return Number.isFinite(order.customerLat) && Number.isFinite(order.customerLng) && Math.abs(order.customerLat as number) <= 90 && Math.abs(order.customerLng as number) <= 180; }
function paymentTone(status: AdminOrder['paymentStatus']): PaymentTone { return status === 'paid' ? 'paid' : status === 'pending_verification' ? 'pending' : 'unpaid'; }
function paymentStatusLabel(status: AdminOrder['paymentStatus']) { return status === 'paid' ? 'مدفوع' : status === 'pending_verification' ? 'قيد المراجعة' : 'غير مدفوع'; }
function paymentColor(tone: PaymentTone) { return tone === 'paid' ? '#15803d' : tone === 'pending' ? '#0369a1' : '#b45309'; }
function getAreaLabel(address: string | null) {
  const clean = String(address ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'عنوان غير مكتمل';
  const pieces = clean.split(/[,،\-–—]/).map((piece) => piece.trim()).filter(Boolean);
  const usable = pieces.find((piece) => piece.length >= 3 && !/^الرياض$/i.test(piece)) ?? pieces[0];
  return usable?.slice(0, 42) || 'عنوان غير مكتمل';
}

const SAUDI_ARABIA_CENTER: [number, number] = [24.25, 45.15];
const SAUDI_ARABIA_ZOOM = 5;
const SATELLITE_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

function refreshMapMarkers(L: LeafletApi, layerGroup: LeafletLayerGroup, orders: AdminOrder[]) {
  layerGroup.clearLayers();
  orders.forEach((order) => {
    const point: [number, number] = [order.customerLat as number, order.customerLng as number];
    const tone = paymentTone(order.paymentStatus);
    const icon = L.divIcon({ className: '', html: `<span style="display:flex;width:32px;height:32px;border-radius:11px;background:${paymentColor(tone)};border:3px solid #fff;box-shadow:0 7px 0 rgba(2,6,23,.15),0 10px 21px rgba(2,6,23,.58);align-items:center;justify-content:center;color:#fff;font-size:13px;line-height:1;font-weight:900">●</span>`, iconSize: [32, 32], iconAnchor: [16, 16] });
    const orderDate = new Date(order.createdAt);
    const orderDateLabel = Number.isNaN(orderDate.getTime()) ? 'تاريخ غير مسجل' : orderDate.toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' });
    const shortAddress = String(order.customerAddress || 'العنوان غير مسجل').slice(0, 92);
    L.marker(point, { icon }).addTo(layerGroup).bindPopup(`<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;width:196px;text-align:right;color:#0f172a"><div style="display:flex;align-items:center;justify-content:space-between;gap:7px"><strong style="color:#153b66;font-size:12px">طلب #${escapeHtml(formatShortOrderReference(order.paymentReference || order.id))}</strong><span style="border-radius:999px;background:${tone === 'paid' ? '#dcfce7' : tone === 'pending' ? '#e0f2fe' : '#fef3c7'};color:${paymentColor(tone)};padding:3px 6px;font-size:10px;font-weight:800;white-space:nowrap">${escapeHtml(paymentStatusLabel(order.paymentStatus))}</span></div><div style="margin-top:8px;font-weight:800;font-size:12px">${escapeHtml(order.customerName || 'غير مسجل')}</div><div style="margin-top:4px;color:#475569;font-size:10.5px;line-height:1.55">${escapeHtml(shortAddress)}${shortAddress.length >= 92 ? '…' : ''}</div><div style="margin-top:8px;padding-top:7px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;gap:7px;font-size:10px;color:#64748b"><span>${escapeHtml(orderDateLabel)}</span><strong style="color:#0b587e;font-size:12px">${escapeHtml(formatSarPrice(order.finalTotal, true))}</strong></div></div>`, { maxWidth: 218, minWidth: 0, autoPanPadding: [24, 24] });
  });
}

export default function AdminSalesMap({ orders }: { orders: AdminOrder[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<LeafletApi | null>(null);
  const markerLayerRef = useRef<LeafletLayerGroup | null>(null);
  const [mapError, setMapError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const [markerFilter, setMarkerFilter] = useState<'all' | PaymentTone>('all');
  const mapped = useMemo(() => orders.filter(isValidCoordinate), [orders]);
  const unmapped = useMemo(() => orders.filter((order) => !isValidCoordinate(order)).sort((left, right) => right.finalTotal - left.finalTotal), [orders]);
  const visibleMapped = useMemo(() => markerFilter === 'all' ? mapped : mapped.filter((order) => paymentTone(order.paymentStatus) === markerFilter), [mapped, markerFilter]);
  const mappedRevenue = useMemo(() => mapped.reduce((total, order) => total + order.finalTotal, 0), [mapped]);
  const unmappedRevenue = useMemo(() => unmapped.reduce((total, order) => total + order.finalTotal, 0), [unmapped]);
  const coverage = orders.length ? Math.round(mapped.length / orders.length * 100) : 0;
  const paymentCounts = useMemo(() => ({
    paid: mapped.filter((order) => paymentTone(order.paymentStatus) === 'paid').length,
    pending: mapped.filter((order) => paymentTone(order.paymentStatus) === 'pending').length,
    unpaid: mapped.filter((order) => paymentTone(order.paymentStatus) === 'unpaid').length,
  }), [mapped]);
  const areaSummary = useMemo(() => {
    const areas = new Map<string, { label: string; orders: number; revenue: number }>();
    mapped.forEach((order) => { const label = getAreaLabel(order.customerAddress); const area = areas.get(label) ?? { label, orders: 0, revenue: 0 }; area.orders += 1; area.revenue += order.finalTotal; areas.set(label, area); });
    return Array.from(areas.values()).sort((left, right) => right.revenue - left.revenue).slice(0, 6);
  }, [mapped]);

  useEffect(() => {
    let cancelled = false; setMapError(''); loadStyle();
    void loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current) return;
      mapRef.current?.remove();
      // Keep the operations view framed on Saudi Arabia. A marker click lets
      // Leaflet pan to a specific order without replacing this useful default.
      const map = L.map(containerRef.current, { zoomControl: true, scrollWheelZoom: true }).setView(SAUDI_ARABIA_CENTER, SAUDI_ARABIA_ZOOM);
      mapRef.current = map;
      L.tileLayer(SATELLITE_TILES, { maxZoom: 19, attribution: 'Tiles &copy; Esri' }).addTo(map);
      leafletRef.current = L;
      markerLayerRef.current = L.layerGroup().addTo(map);
      setMapReady(true);
    }).catch(() => !cancelled && setMapError('تعذر تحميل الخريطة الآن. بيانات المواقع محفوظة ويمكن مراجعتها من قائمة الطلبات.'));
    return () => { cancelled = true; setMapReady(false); markerLayerRef.current = null; leafletRef.current = null; mapRef.current?.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    if (!mapReady || !leafletRef.current || !markerLayerRef.current) return;
    refreshMapMarkers(leafletRef.current, markerLayerRef.current, visibleMapped);
  }, [mapReady, visibleMapped]);

  const resetMapView = () => mapRef.current?.setView(SAUDI_ARABIA_CENTER, SAUDI_ARABIA_ZOOM);

  return <section className="space-y-3" aria-label="تحليل مواقع المبيعات">
    <header className="overflow-hidden border border-[#cfe1ee] bg-[linear-gradient(115deg,#fafdff_0%,#eff8fc_54%,#e4f3fa_100%)] px-4 py-3.5 shadow-[0_18px_38px_-34px_rgba(21,59,102,.7)] sm:px-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0"><div className="flex items-center gap-1.5 text-[10px] font-black tracking-[.12em] text-sky-700"><Radar className="h-3.5 w-3.5" /> مركز عمليات التغطية</div><h2 className="mt-1 text-xl font-black tracking-tight text-[#102f53] sm:text-2xl">خريطة مبيعات المتجر</h2><p className="mt-1 max-w-2xl text-[11px] leading-5 text-slate-500">تتبع بصري للطلبات ذات المواقع المحفوظة، بدون تقدير أو تعديل لبيانات العناوين.</p></div>
        <div className="flex flex-wrap items-center gap-2"><div className="inline-flex items-center gap-2 border border-sky-200 bg-white/80 px-3 py-2 text-[11px] font-black text-[#153b66]"><Layers3 className="h-3.5 w-3.5 text-sky-700" /> نطاق العرض <b className="text-base leading-none">{orders.length}</b> طلب</div><button type="button" onClick={resetMapView} className="inline-flex items-center gap-1.5 border border-[#153b66] bg-[#153b66] px-3 py-2 text-[11px] font-black text-white transition hover:bg-[#0e2b4d] focus:outline-none focus:ring-2 focus:ring-sky-400"><Crosshair className="h-3.5 w-3.5" /> السعودية</button></div>
      </div>
    </header>
    <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
      <Metric icon={<MapPinned className="h-4 w-4" />} label="طلبات مُحددة الموقع" value={mapped.length} detail={`من ${orders.length} طلب`} tone="navy" /><Metric icon={<Navigation className="h-4 w-4" />} label="تغطية الموقع" value={`${coverage}%`} detail="إحداثيات قابلة للعرض" tone="sky" /><Metric icon={<CheckCircle2 className="h-4 w-4" />} label="مبيعات بموقع مؤكد" value={formatSarPrice(mappedRevenue, true)} detail="إجمالي قيمة النقاط" tone="emerald" /><Metric icon={<CircleAlert className="h-4 w-4" />} label="تحتاج متابعة موقع" value={formatSarPrice(unmappedRevenue, true)} detail={`${unmapped.length} طلب بلا إحداثيات`} tone="amber" />
    </div>
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className="relative min-h-[390px] overflow-hidden border border-[#b9d8e8] bg-[#dceff7] shadow-[0_24px_64px_-44px_rgba(21,59,102,.55)] sm:min-h-[500px]">
        <div className="relative z-[500] flex flex-col gap-2 border-b border-[#234b73] bg-[#0d2b4d] px-3 py-2.5 text-white sm:flex-row sm:items-center sm:justify-between"><div><div className="text-[10px] font-black tracking-[.1em] text-sky-200">نقاط البيع الميدانية</div><p className="mt-0.5 text-xs font-bold text-white/85">{markerFilter === 'all' ? `عرض ${visibleMapped.length} نقطة مثبتة` : `عرض ${visibleMapped.length} نقطة حسب الحالة`}</p></div><div className="flex flex-wrap items-center gap-1.5" aria-label="تصفية نقاط الخريطة حسب حالة الدفع"><MapFilterButton active={markerFilter === 'all'} onClick={() => setMarkerFilter('all')} label="الكل" count={mapped.length} /><MapFilterButton active={markerFilter === 'paid'} onClick={() => setMarkerFilter('paid')} label="مدفوع" count={paymentCounts.paid} tone="paid" /><MapFilterButton active={markerFilter === 'pending'} onClick={() => setMarkerFilter('pending')} label="مراجعة" count={paymentCounts.pending} tone="pending" /><MapFilterButton active={markerFilter === 'unpaid'} onClick={() => setMarkerFilter('unpaid')} label="غير مدفوع" count={paymentCounts.unpaid} tone="unpaid" /></div></div>
        <div ref={containerRef} className="relative z-0 h-[334px] sm:h-[442px]" role="region" aria-label="خريطة مواقع المبيعات التفاعلية" />
        {!mapped.length && !mapError && <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#eaf6fb]/95 p-8 text-center"><div><MapPinned className="mx-auto h-10 w-10 text-[#153b66]" /><h3 className="mt-4 text-xl font-black text-[#153b66]">لا توجد طلبات بإحداثيات بعد</h3><p className="mt-2 max-w-md text-sm leading-7 text-slate-600">أضف الموقع من العميل في الطلبات القادمة وستظهر النقاط تلقائيًا هنا.</p></div></div>}
        {!visibleMapped.length && mapped.length > 0 && !mapError && <div className="absolute inset-x-4 top-[112px] z-[600] border border-amber-200 bg-amber-50 p-3 text-center text-xs font-black text-amber-800 shadow-lg">لا توجد نقاط توافق حالة الدفع المختارة. <button type="button" onClick={() => setMarkerFilter('all')} className="mr-1 underline decoration-amber-500 underline-offset-2">عرض كل النقاط</button></div>}
        {mapError && <div role="alert" className="absolute inset-x-4 top-[112px] z-[600] border border-red-100 bg-red-50 p-3 text-sm font-bold text-red-700">{mapError}</div>}
        <div className="absolute bottom-3 right-3 z-[500] max-w-[calc(100%-1.5rem)] border border-white/70 bg-white/95 px-3 py-2 shadow-lg backdrop-blur"><div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-black text-slate-700"><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-700" /> مدفوع</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-sky-700" /> قيد المراجعة</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-amber-700" /> غير مدفوع</span><button type="button" onClick={resetMapView} className="mr-1 inline-flex items-center gap-1 text-[#153b66] hover:text-sky-700"><RotateCcw className="h-3 w-3" /> ضبط العرض</button></div></div>
      </section>
      <aside className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 xl:content-start">
        <section className="border border-slate-200 bg-white p-3.5 shadow-[0_15px_32px_-28px_rgba(15,23,42,.55)]"><PanelHeading icon={<MapPin className="h-4 w-4" />} title="أعلى نطاقات العناوين" description="مجمّعة من نص العنوان المسجل فقط." /><div className="mt-3 border-y border-slate-100">{areaSummary.map((area, index) => <div key={area.label} className="grid grid-cols-[auto_1fr_auto] items-center gap-2.5 border-b border-slate-100 py-2.5 last:border-b-0"><span className="grid h-6 w-6 place-items-center bg-[#edf5f9] text-[10px] font-black text-[#153b66]">{index + 1}</span><div className="min-w-0"><h3 className="truncate text-xs font-black text-slate-800">{area.label}</h3><p className="mt-0.5 text-[10px] text-slate-500">{area.orders} طلب</p></div><strong className="text-[10px] text-[#153b66]">{formatSarPrice(area.revenue, true)}</strong></div>)}{!areaSummary.length && <p className="py-6 text-center text-xs font-bold text-slate-500">لا توجد عناوين مرتبطة بإحداثيات في الفترة.</p>}</div></section>
        <section className="border border-slate-200 bg-white p-3.5 shadow-[0_15px_32px_-28px_rgba(15,23,42,.55)]"><PanelHeading icon={<ListFilter className="h-4 w-4" />} title="متابعة المواقع الناقصة" description={`${unmapped.length} طلب يحتاج موقعًا مؤكدًا.`} /><div className="mt-3 max-h-[230px] space-y-2 overflow-y-auto pr-1">{unmapped.map((order) => <article key={order.id} className="border-r-2 border-amber-400 bg-amber-50/45 p-2.5 transition hover:bg-amber-50"><div className="flex items-center justify-between gap-2"><b className="font-mono text-[10px] text-[#153b66]" dir="ltr">#{formatShortOrderReference(order.paymentReference || order.id)}</b><PaymentPill status={order.paymentStatus} /></div><div className="mt-1.5 flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-xs font-black text-slate-800">{order.customerName || 'غير مسجل'}</h3><p className="mt-0.5 line-clamp-2 text-[10px] leading-4 text-slate-500">{order.customerAddress || 'عنوان غير مكتمل'}</p></div><strong className="shrink-0 text-[10px] text-[#153b66]">{formatSarPrice(order.finalTotal, true)}</strong></div></article>)}{!unmapped.length && <div className="border border-emerald-100 bg-emerald-50 p-4 text-center text-xs font-bold text-emerald-700">كل الطلبات الحالية تحمل إحداثيات مؤكدة.</div>}</div></section>
      </aside>
    </div>
  </section>;
}
function Metric({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: string | number; detail: string; tone: 'navy' | 'sky' | 'emerald' | 'amber' }) {
  const styles = { navy: 'border-[#153b66] bg-[#153b66] text-white', sky: 'border-sky-200 bg-sky-50 text-[#153b66]', emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800', amber: 'border-amber-200 bg-amber-50 text-amber-800' }[tone];
  return <article className={`border p-3 ${styles}`}><div className="flex items-center justify-between gap-2 text-[10px] font-black opacity-80"><span>{label}</span><span className="grid h-6 w-6 place-items-center border border-current/15 bg-white/10">{icon}</span></div><div className="mt-2 break-words text-xl font-black tracking-tight">{value}</div><p className="mt-1 text-[10px] font-medium opacity-70">{detail}</p></article>;
}
function PanelHeading({ icon, title, description }: { icon: ReactNode; title: string; description: string }) { return <div><div className="flex items-center gap-2 text-sm font-black text-slate-900">{icon}{title}</div><p className="mt-1 text-[10px] leading-4 text-slate-500">{description}</p></div>; }
function PaymentPill({ status }: { status: AdminOrder['paymentStatus'] }) { const tone = paymentTone(status); const styles = tone === 'paid' ? 'bg-emerald-50 text-emerald-700' : tone === 'pending' ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-700'; return <span className={`shrink-0 px-2 py-1 text-[10px] font-black ${styles}`}>{paymentStatusLabel(status)}</span>; }
function MapFilterButton({ active, onClick, label, count, tone = 'all' }: { active: boolean; onClick: () => void; label: string; count: number; tone?: 'all' | PaymentTone }) {
  const tones = { all: 'border-white/25 bg-white/10 text-white hover:bg-white/20', paid: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-100 hover:bg-emerald-400/20', pending: 'border-sky-300/40 bg-sky-400/10 text-sky-100 hover:bg-sky-400/20', unpaid: 'border-amber-300/40 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20' }[tone];
  return <button type="button" onClick={onClick} aria-pressed={active} className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] font-black transition focus:outline-none focus:ring-2 focus:ring-white/70 ${tones} ${active ? 'ring-1 ring-white bg-white/25' : ''}`}><span>{label}</span><b className="font-mono opacity-80">{count}</b></button>;
}
