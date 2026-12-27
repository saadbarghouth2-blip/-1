import { useEffect, useMemo, useState } from 'react';
import AdminPurchaseSaleCommission from './AdminPurchaseSaleCommission';
import { useAdminLiveCatalog } from '../../hooks/useAdminLiveCatalog';
import type { Product } from '../../data/products';
import type { AdminOrder, AdminOrderItem } from '../../services/adminDashboard';
import { emptyCommissionDraft,parseCommissionDraft,saudiDay,type CommissionDraft } from '../../lib/adminCommission';
import { confirmedPurchaseSalePolicy } from '../../lib/purchaseSaleCommission';
import { commissionDateRange,type CommissionPreset } from '../../lib/commissionOverview';
const field='mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100';
export default function AdminCommission({orders,items,accountScope,catalogOverride,ordersFresh=true,onOrdersRefresh}:{orders:AdminOrder[];items:AdminOrderItem[];accountScope:string;catalogOverride?:Product[];ordersFresh?:boolean;onOrdersRefresh?:()=>void}){
  const liveCatalog=useAdminLiveCatalog(catalogOverride);
  const storageKey='riq.admin.commission.local-draft.v1:'+encodeURIComponent(accountScope);
  const [loaded]=useState(()=>{try{const raw=localStorage.getItem(storageKey);return {draft:raw?parseCommissionDraft(raw):emptyCommissionDraft(),error:''};}catch{return {draft:emptyCommissionDraft(),error:'تعذر قراءة بيانات التكلفة المحفوظة. لم نستبدلها أو نحذفها.'};}});
  const [storedDraft,setDraft]=useState<CommissionDraft>({...loaded.draft,purchaseSalePolicy:loaded.draft.purchaseSalePolicy??confirmedPurchaseSalePolicy()});
  const [saveError,setSaveError]=useState(loaded.error);
  const draft=useMemo<CommissionDraft>(()=>({...storedDraft,vatMode:'registered',liveTaxPolicy:{basis:'inclusive',rate:15}}),[storedDraft]);
  const today=saudiDay(new Date())!;
  const [preset,setPreset]=useState<CommissionPreset>('1'),[day,setDay]=useState(today),[month,setMonth]=useState(today.slice(0,7)),[start,setStart]=useState(today.slice(0,7)+'-01'),[end,setEnd]=useState(today);
  const range=useMemo(()=>commissionDateRange(preset,{day,month,start,end}),[preset,day,month,start,end]);
  useEffect(()=>{if(loaded.error)return;try{localStorage.setItem(storageKey,JSON.stringify(draft));setSaveError('');}catch{setSaveError('تعذر حفظ بيانات التكلفة في هذا المتصفح.');}},[draft,loaded.error,storageKey]);
  const fresh=liveCatalog.fresh&&!liveCatalog.busy&&ordersFresh&&!saveError;
  return <section className="mt-4 space-y-4" aria-label="الأرباح والعمولة">
    <header className="px-1"><h2 className="text-2xl font-black text-[#153b66] sm:text-3xl">الأرباح والعمولة</h2></header>
    {saveError&&<p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">{saveError}</p>}
    <section aria-label="اختيار فترة العمولة" className="rounded-2xl border border-[#d9e5ef] bg-white p-3 sm:p-4">
      <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">{([['day','يوم'],['1','شهر'],['2','شهرين'],['3','3 شهور'],['custom','فترة مخصصة']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={preset===id} onClick={()=>setPreset(id)} className={'min-h-11 rounded-xl px-3 py-2 text-xs font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 '+(preset===id?'bg-[#153b66] text-white shadow-sm':'bg-[#f2f7fc] text-[#39566f] hover:bg-sky-100')}>{label}</button>)}</div>
      <div className="mt-3 grid items-end gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 xl:grid-cols-[minmax(180px,260px)_minmax(180px,260px)_1fr]">
      {preset==='day'?<label className="text-xs font-bold text-slate-600">اختار اليوم<input type="date" value={day} onChange={e=>setDay(e.target.value)} className={field}/></label>:preset==='custom'?<><label className="text-xs font-bold text-slate-600">من يوم<input type="date" value={start} onChange={e=>setStart(e.target.value)} className={field}/></label><label className="text-xs font-bold text-slate-600">لحد يوم<input type="date" value={end} onChange={e=>setEnd(e.target.value)} className={field}/></label></>:<label className="text-xs font-bold text-slate-600">{preset==='1'?'اختار الشهر':'حتى نهاية شهر'}<input type="month" value={month} onChange={e=>setMonth(e.target.value)} className={field}/></label>}
      <p className="text-xs leading-6 text-slate-500"><span dir="ltr">{range.start||'—'} — {range.end||'—'}</span><span className="block text-[10px]">بتوقيت السعودية</span></p></div>
    </section>
    <AdminPurchaseSaleCommission orders={orders} items={items} products={liveCatalog.products} draft={draft} range={range} fresh={fresh} onChange={setDraft} onRefresh={()=>{liveCatalog.refresh();onOrdersRefresh?.();}} busy={liveCatalog.busy} error={liveCatalog.error||(!ordersFresh?'بيانات الطلبات تحتاج تحديثًا':'')||saveError}/>
  </section>;
}
