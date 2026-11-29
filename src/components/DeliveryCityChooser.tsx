import { useState } from 'react';
import { LocateFixed, MapPin, Navigation, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getCityLabel } from '../lib/cityDelivery';
import { useProductCatalog } from '../features/catalog/ProductCatalogProvider';

export default function DeliveryCityChooser() {
  const { i18n } = useTranslation();
  const { pathname } = useLocation();
  const isRTL = i18n.language === 'ar';
  const {
    selectedCity,
    setSelectedCity,
    availableCities,
    isCityChooserOpen,
    setCityChooserOpen,
    suggestCityFromDevice,
  } = useProductCatalog();
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  if (pathname.startsWith('/admin') || pathname.startsWith('/checkout')) return null;

  const chooseDeviceLocation = () => {
    setIsLocating(true);
    setLocationError(null);
    void suggestCityFromDevice()
      .then((city) => {
        if (!city) setLocationError(isRTL ? 'لم نتمكن من تحديد مدينة خدمة من موقعك. اخترها يدويًا.' : 'We could not match your location to a service city. Choose it manually.');
      })
      .catch(() => setLocationError(isRTL ? 'لم يتم السماح بالموقع. اختر المدينة يدويًا.' : 'Location permission was not granted. Choose a city manually.'))
      .finally(() => setIsLocating(false));
  };

  return (
    <>
      {selectedCity && !isCityChooserOpen ? (
        <button
          type="button"
          onClick={() => setCityChooserOpen(true)}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] left-4 z-40 inline-flex items-center gap-2 rounded-2xl border border-sky-200 bg-white/95 px-3.5 py-3 text-xs font-black text-[#153b66] shadow-[0_16px_38px_-20px_rgba(8,80,130,0.75)] backdrop-blur transition hover:border-sky-400 md:bottom-6 md:left-6"
          aria-label={isRTL ? 'تغيير مدينة التوصيل' : 'Change delivery city'}
        >
          <MapPin className="h-4 w-4 text-sky-600" />
          <span>{isRTL ? `التوصيل إلى ${getCityLabel(selectedCity, true)}` : `Deliver to ${getCityLabel(selectedCity, false)}`}</span>
        </button>
      ) : null}

      {isCityChooserOpen ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/35 p-3 backdrop-blur-[2px] sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={isRTL ? 'اختيار مدينة التوصيل' : 'Choose delivery city'}>
          <section className="w-full max-w-xl overflow-hidden rounded-[2rem] border border-sky-100 bg-white shadow-[0_32px_100px_-36px_rgba(2,34,70,0.85)]">
            <div className="relative overflow-hidden bg-[#153b66] px-6 pb-6 pt-7 text-white">
              <div className="absolute -left-10 -top-12 h-40 w-40 rounded-full bg-cyan-300/20 blur-3xl" />
              {selectedCity ? (
                <button type="button" onClick={() => setCityChooserOpen(false)} className="absolute left-4 top-4 rounded-xl p-2 text-white/80 transition hover:bg-white/10" aria-label={isRTL ? 'إغلاق' : 'Close'}><X className="h-5 w-5" /></button>
              ) : null}
              <div className="relative flex items-start gap-3">
                <span className="mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/12"><MapPin className="h-5 w-5 text-cyan-100" /></span>
                <div>
                  <p className="text-lg font-black">{isRTL ? 'حدد مدينة التوصيل' : 'Choose your delivery city'}</p>
                  <p className="mt-1 text-sm leading-6 text-sky-100/90">{isRTL ? 'سنُظهر لك المنتجات والعروض المتاحة للمدينة المختارة.' : 'We will show products and offers available in your selected city.'}</p>
                </div>
              </div>
            </div>
            <div className="p-5 sm:p-6">
              <button type="button" onClick={chooseDeviceLocation} disabled={isLocating} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-sm font-black text-[#153b66] transition hover:border-sky-400 hover:bg-sky-100 disabled:cursor-wait disabled:opacity-60">
                {isLocating ? <Navigation className="h-4 w-4 animate-pulse" /> : <LocateFixed className="h-4 w-4" />}
                {isLocating ? (isRTL ? 'جارٍ تحديد المدينة…' : 'Finding your city…') : (isRTL ? 'تحديد موقعي تلقائيًا' : 'Use my location')}
              </button>
              {locationError ? <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-bold leading-5 text-amber-800">{locationError}</p> : null}
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {availableCities.map((city) => {
                  const active = selectedCity === city.id;
                  return <button key={city.id} type="button" onClick={() => { setSelectedCity(city.id); setCityChooserOpen(false); }} className={`min-h-20 rounded-2xl border px-3 py-3 text-center text-sm font-black transition ${active ? 'border-[#153b66] bg-[#153b66] text-white shadow-lg shadow-[#153b66]/20' : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50'}`}>
                    {isRTL ? city.labelAr : city.labelEn}
                    <span className={`mt-1 block text-[0.68rem] font-bold ${active ? 'text-sky-100' : 'text-slate-400'}`}>{isRTL ? 'عرض المتاح' : 'View available'}</span>
                  </button>;
                })}
              </div>
              <p className="mt-5 text-center text-xs leading-5 text-slate-500">{isRTL ? 'الموقع اختياري ولا يتم حفظ إحداثياتك؛ يمكنك تغيير المدينة في أي وقت.' : 'Location is optional and coordinates are not stored. You can change the city any time.'}</p>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
