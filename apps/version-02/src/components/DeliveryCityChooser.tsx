import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, LocateFixed, MapPin, Navigation, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { getCityLabel } from '../lib/cityDelivery';
import type { DeliveryCity } from '../lib/deliveryRules';
import { useProductCatalog } from '../features/catalog/ProductCatalogProvider';

export default function DeliveryCityChooser() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const isRTL = i18n.language === 'ar';
  const {
    selectedCity,
    isCityPreferenceReady,
    cityLocationStatus,
    setSelectedCity,
    clearSelectedCity,
    availableCities,
    suggestCityFromDevice,
  } = useProductCatalog();
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const openCityProducts = useCallback((cityId: DeliveryCity) => {
    setSelectedCity(cityId);
    setLocationError(null);
    navigate(`/products?city=${cityId}#city-products`);
    window.setTimeout(() => {
      document.getElementById('city-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }, [navigate, setSelectedCity]);

  const chooseDeviceLocation = useCallback(() => {
    setIsLocating(true);
    setLocationError(null);
    void suggestCityFromDevice()
      .then((city) => {
        if (!city) setLocationError(isRTL ? 'برجاء اختيار المدينة لمعرفة المنتجات والعروض المتاحة لك.' : 'Please choose your city to see products and offers available for you.');
      })
      .catch(() => setLocationError(isRTL ? 'لم نتمكن من استخدام موقعك. برجاء اختيار المدينة لمعرفة المنتجات والعروض المتاحة لك.' : 'We could not use your location. Please choose your city to see products and offers available for you.'))
      .finally(() => setIsLocating(false));
  }, [isRTL, suggestCityFromDevice]);

  useEffect(() => {
    if (!isCityPreferenceReady || selectedCity || cityLocationStatus !== 'unavailable') return;
    setLocationError(isRTL ? 'لم نتمكن من تحديد موقعك. برجاء اختيار المدينة لمعرفة المنتجات والعروض المتاحة لك.' : 'We could not determine your location. Please choose your city to see products and offers available for you.');
  }, [cityLocationStatus, isCityPreferenceReady, isRTL, selectedCity]);

  return <section className="mt-5 overflow-hidden rounded-[1.8rem] border border-sky-200 bg-[linear-gradient(110deg,#f9fdff_0%,#eff9ff_56%,#f6fbff_100%)] p-4 shadow-[0_20px_52px_-40px_rgba(8,80,130,0.55)] sm:p-5" aria-label={isRTL ? 'اختيار مدينة التوصيل' : 'Delivery city selection'}>
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#153b66] text-white shadow-lg shadow-[#153b66]/20"><MapPin className="h-5 w-5" /></span>
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-black text-[#153b66] sm:text-lg">{isRTL ? 'حدّد مدينتك لتظهر المنتجات والعروض المتاحة' : 'Choose your city to see available products and offers'}</h2>{selectedCity ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-black text-emerald-800"><CheckCircle2 className="h-3 w-3" />{isRTL ? `مختار: ${getCityLabel(selectedCity, true)}` : `Selected: ${getCityLabel(selectedCity, false)}`}</span> : <span className="rounded-full bg-sky-100 px-2 py-1 text-[10px] font-black text-sky-800">{isLocating || cityLocationStatus === 'checking' ? (isRTL ? 'جارٍ تحديد موقعك' : 'Finding your location') : (isRTL ? 'نحتاج مدينتك' : 'City needed')}</span>}</div>
          <p className="mt-1 text-xs leading-5 text-slate-500">{isRTL ? 'نحدد موقعك تلقائيًا من أول فتح المتجر، ثم نعرض فقط المنتجات والعروض المتاحة لمدينتك.' : 'We detect your city when the store opens, then show only products and offers available there.'}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 lg:shrink-0">
        <button type="button" onClick={chooseDeviceLocation} disabled={isLocating} className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white px-3 py-2.5 text-xs font-black text-[#153b66] transition hover:border-sky-400 hover:bg-sky-50 disabled:cursor-wait disabled:opacity-60">{isLocating ? <Navigation className="h-4 w-4 animate-pulse" /> : <LocateFixed className="h-4 w-4" />}{isLocating ? (isRTL ? 'جارٍ التحديد…' : 'Finding…') : (isRTL ? 'تحديد موقعي' : 'Use my location')}</button>
        {selectedCity ? <button type="button" onClick={clearSelectedCity} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-black text-slate-600 transition hover:border-slate-400 hover:bg-slate-50"><RotateCcw className="h-4 w-4" />{isRTL ? 'عرض كل المدن' : 'Show all cities'}</button> : null}
      </div>
    </div>
    {locationError ? <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-bold leading-5 text-amber-800">{locationError}</p> : null}
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {availableCities.map((city) => {
        const active = selectedCity === city.id;
        return <button key={city.id} type="button" onClick={() => openCityProducts(city.id)} className={`min-h-16 rounded-xl border px-2 py-2.5 text-center text-xs font-black transition ${active ? 'border-[#153b66] bg-[#153b66] text-white shadow-lg shadow-[#153b66]/20' : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50'}`}>
          {isRTL ? city.labelAr : city.labelEn}
          <span className={`mt-1 block text-[0.62rem] font-bold ${active ? 'text-sky-100' : 'text-slate-400'}`}>{active ? (isRTL ? 'المعروض الآن' : 'Showing now') : (isRTL ? 'عرض المتاح' : 'View available')}</span>
        </button>;
      })}
    </div>
  </section>;
}
