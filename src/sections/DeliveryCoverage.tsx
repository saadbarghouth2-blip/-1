import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Check, Clock3, LocateFixed, LoaderCircle, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useProductCatalog } from '../features/catalog/ProductCatalogProvider';
import type { DeliveryCity } from '../lib/deliveryRules';
import DeliveryCityMap, { DELIVERY_MAP_CITIES, CITY_MAP_COLORS } from '../components/DeliveryCityMap';

type ChooserProps = { isRTL: boolean; selectedCity: DeliveryCity | null; status: 'checking' | 'matched' | 'unavailable'; onSelect: (city: DeliveryCity) => void; onLocate: () => Promise<DeliveryCity | null>; onBrowse: () => void; onClear: () => void; onOffers: () => void; onScrollOffers?: () => void };
export function DeliveryCityChooser({ isRTL, selectedCity, status, onSelect, onLocate, onBrowse, onClear, onOffers, onScrollOffers }: ChooserProps) {
  const reduced=useReducedMotion();
  const [requesting,setRequesting]=useState(false), [locationHint,setLocationHint]=useState(false);
  const [welcome,setWelcome]=useState<{city:DeliveryCity;key:number}|null>(null);
  const sequence=useRef(0);
  const selected=DELIVERY_MAP_CITIES.find(city=>city.id===selectedCity&&city.active);
  const welcomed=DELIVERY_MAP_CITIES.find(city=>city.id===welcome?.city);
  const checking=requesting||status==='checking';
  useEffect(()=>{if(!welcome)return;const timer=setTimeout(()=>{if(!document.activeElement?.closest('[data-city-welcome]'))setWelcome(null);},8000);return()=>clearTimeout(timer);},[welcome]);
  const choose=(city:DeliveryCity)=>{onSelect(city);setWelcome({city,key:++sequence.current});};
  const clear=()=>{setWelcome(null);onClear();};
  const locate=async()=>{if(checking)return;setRequesting(true);setLocationHint(false);try{const city=await onLocate();if(city)setWelcome({city,key:++sequence.current});else setLocationHint(true);}catch{setLocationHint(true);}finally{setRequesting(false);}};
  const actions=<div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={onBrowse} className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#153b66] px-4 py-3 text-sm font-bold text-white hover:bg-[#204f78] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#153b66]">{isRTL?'ابدأ تصفح منتجاتك':'Browse your products'}<ArrowLeft aria-hidden="true" className={`h-4 w-4 ${isRTL?'':'rotate-180'}`}/></button><button type="button" onClick={onScrollOffers??onOffers} className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#153b66] bg-white px-4 py-3 text-sm font-bold text-[#153b66] hover:bg-[#e6eff4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#153b66]">{onScrollOffers?(isRTL?'شوف العروض أسفل':'See offers below'):(isRTL?'شوف العروض':'View offers')}</button></div>;
  return <section aria-labelledby="delivery-city-heading" dir={isRTL?'rtl':'ltr'} className="scroll-mt-[96px] bg-[#f4f9ff] px-4 py-8 sm:px-6 sm:py-10">
    <div className="mx-auto max-w-6xl">
      <h2 id="delivery-city-heading" className="mb-5 text-center text-2xl font-black leading-relaxed text-[#153b66] sm:text-3xl">{isRTL?'دوس على مدينتك في الخريطة':'Tap your city on the map'}</h2>
      <div className="grid items-start gap-5 lg:grid-cols-[1.2fr_1fr] lg:gap-8">
        <div className="min-w-0">
          <div className="rounded-[1.5rem] border border-[#c7def1] bg-[#eaf4ff] p-2 sm:p-3">
            <DeliveryCityMap selectedCity={selectedCity} onSelect={choose} isRTL={isRTL}/>
            <div className="mt-2 flex justify-center gap-5 text-[11px] font-semibold text-slate-600"><span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-[#0b70ac]"/>{isRTL?'متاح الآن':'Available now'}</span><span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full border border-dashed border-[#ad7a24]"/>{isRTL?'قريبًا':'Coming soon'}</span></div>
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2 border-t border-[#c7def1] pb-2 pt-3">{DELIVERY_MAP_CITIES.filter(city=>!city.active).map(city=><span key={city.id} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#866017]"><Clock3 aria-hidden="true" className="h-3 w-3"/>{isRTL?`${city.ar} · قريبًا`:`${city.en} · Soon`}</span>)}</div>
          </div>
          <AnimatePresence initial={false}>{welcome&&welcomed&&<motion.div key={welcome.key} initial={reduced?{opacity:1}:{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:reduced?0:0.35}} role="status" data-city-welcome className="relative mt-4 rounded-2xl border border-[#b8d6ec] bg-white p-4 text-[#153b66] shadow-sm"><button type="button" onClick={()=>setWelcome(null)} aria-label={isRTL?'إغلاق الترحيب':'Dismiss welcome'} className="absolute end-1 top-1 grid h-11 w-11 place-items-center rounded-lg hover:bg-[#edf6ff] focus-visible:outline focus-visible:outline-2"><X aria-hidden="true" className="h-4 w-4"/></button><p className="pe-9 text-lg font-black">{isRTL?`أهلاً بأهل ${welcomed.ar}`:`Welcome, ${welcomed.en}`} <Check aria-hidden="true" className="inline h-4 w-4"/></p>{actions}</motion.div>}</AnimatePresence>
        </div>
        <div className="min-w-0 lg:pt-1">
          <div className="grid grid-cols-3 gap-2">{DELIVERY_MAP_CITIES.filter(city=>city.active).map(city=><button key={city.id} type="button" onClick={()=>choose(city.id)} aria-pressed={selectedCity===city.id} style={selectedCity===city.id?{borderColor:CITY_MAP_COLORS[city.id],backgroundColor:`${CITY_MAP_COLORS[city.id]}12`,color:CITY_MAP_COLORS[city.id]}:undefined} className="flex min-h-[70px] items-center justify-center gap-1 rounded-xl border border-[#c7def1] bg-white px-2 py-3 text-sm font-extrabold text-[#153b66] transition-colors hover:border-[#153b66] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#153b66]">{selectedCity===city.id&&<Check aria-hidden="true" className="h-4 w-4"/>}{isRTL?city.ar:city.en}</button>)}</div>
          <button type="button" disabled={checking} onClick={()=>void locate()} className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-1 text-sm font-bold text-[#153b66] underline decoration-[#a7bfc8] underline-offset-4 focus-visible:outline focus-visible:outline-2 disabled:cursor-wait disabled:no-underline">{checking?<LoaderCircle aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin"/>:<LocateFixed aria-hidden="true" className="h-4 w-4"/>}{checking?(isRTL?'جارٍ التحديد…':'Locating…'):(isRTL?'حدد مدينتي تلقائيًا':'Find my city automatically')}</button>
          <div aria-live="polite" className="mt-1 text-xs leading-6 text-[#153b66]">{selected?<span className="inline-flex items-center gap-1 rounded-lg bg-[#e6f1fb] px-3 py-1 font-bold"><Check aria-hidden="true" className="h-3.5 w-3.5"/>{isRTL?`مدينتك: ${selected.ar}`:`Your city: ${selected.en}`}</span>:locationHint?(isRTL?'اختر مدينتك يدويًا.':'Choose your city manually.'):null}</div>
          {selectedCity&&<button type="button" onClick={clear} className="mt-1 min-h-[44px] px-1 text-xs font-bold text-slate-600 underline underline-offset-4 focus-visible:outline focus-visible:outline-2">{isRTL?'إلغاء التحديد':'Clear selection'}</button>}
          {selected&&!welcome&&actions}
        </div>
      </div>
    </div>
  </section>;
}
export default function DeliveryCoverage({isRTL}:{isRTL:boolean}) {
  const navigate=useNavigate();const reduced=useReducedMotion();
  const {selectedCity,setSelectedCity,clearSelectedCity,cityLocationStatus,suggestCityFromDevice}=useProductCatalog();
  return <DeliveryCityChooser isRTL={isRTL} selectedCity={selectedCity} status={cityLocationStatus} onClear={clearSelectedCity} onLocate={suggestCityFromDevice} onBrowse={()=>navigate('/products')} onOffers={()=>navigate('/offers')} onScrollOffers={()=>document.getElementById('city-offers')?.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'})} onSelect={setSelectedCity}/>;
}
