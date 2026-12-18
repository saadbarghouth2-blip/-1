import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Truck,
  Shield,
  Clock,
  Award,
  Package,
  ShoppingCart,
  CircleHelp,
  Info,
  Sparkles,
  Smartphone,
  MapPin,
  CalendarCheck,
  ChevronDown,
  BadgePercent,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import HeroWordmark from '../components/HeroWordmark';
import ProductImage from '../components/ProductImage';
import { hasFixedPrice, isDiscountedProduct, isOfferProduct, type Product } from '../data/products';
import { useProductCatalog } from '../features/catalog/ProductCatalogProvider';
import { formatSarPrice } from '../lib/utils';
import { getCityLabel } from '../lib/cityDelivery';
import DeliveryCoverage from '../sections/DeliveryCoverage';

const loadStatsTickerSection = () => import('../sections/StatsTicker');
const loadParallaxShowcaseSection = () => import('../sections/ParallaxShowcase');
const loadTestimonialsCarouselSection = () => import('../sections/TestimonialsCarousel');

const StatsTicker = lazy(loadStatsTickerSection);
const ParallaxShowcase = lazy(loadParallaxShowcaseSection);
const TestimonialsCarousel = lazy(loadTestimonialsCarouselSection);

const HERO_BUBBLE_CONFIGS = Array.from({ length: 14 }, (_, index) => ({
  id: index,
  size: 22 + ((index * 11) % 44),
  left: `${(index * 9.5 + (index % 4) * 8) % 100}%`,
  drift: Math.sin(index * 1.37) * 120,
  duration: 11 + ((index * 3) % 8),
  delay: (index * 0.45) % 6,
}));

const HERO_WORDMARK_ORBS = [
  { id: 1, left: '7%', top: '18%', size: 10, travelX: -10, travelY: -18, duration: 3.8, delay: 0.1 },
  { id: 2, left: '23%', top: '72%', size: 14, travelX: -16, travelY: -12, duration: 4.5, delay: 0.7 },
  { id: 3, left: '76%', top: '20%', size: 12, travelX: 12, travelY: -22, duration: 4.1, delay: 0.35 },
  { id: 4, left: '90%', top: '62%', size: 9, travelX: 14, travelY: -10, duration: 3.6, delay: 1.15 },
];

function HomeSectionFallback() {
  return (
    <section className="bg-white/60 py-12 sm:py-16">
      <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="h-32 animate-pulse rounded-[2rem] bg-slate-200/80" />
      </div>
    </section>
  );
}

function DeferredHomeSection({ children }: { children: React.ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || !('IntersectionObserver' in window)) {
      const timer = window.setTimeout(() => setShouldRender(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setShouldRender(true);
      observer.disconnect();
    }, { rootMargin: '700px 0px' });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="home-deferred-section">
      {shouldRender ? children : <HomeSectionFallback />}
    </div>
  );
}

function AnimatedCounter({ value, suffix = '' }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const duration = 2000;
    const steps = 60;
    const increment = value / steps;
    let current = 0;

    const timer = setInterval(() => {
      current += increment;
      if (current >= value) {
        setDisplayValue(value);
        clearInterval(timer);
      } else {
        setDisplayValue(Math.floor(current));
      }
    }, duration / steps);

    return () => clearInterval(timer);
  }, [value]);

  return <span ref={ref}>{displayValue}{suffix}</span>;
}

function FastDeliveryHero({
  heroRef,
  heroOpacity,
  heroScale,
  heroY,
  isRTL,
}: {
  heroRef: React.RefObject<HTMLDivElement | null>;
  heroOpacity: MotionValue<number>;
  heroScale: MotionValue<number>;
  heroY: MotionValue<number>;
  isRTL: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const directionClassName = isRTL ? 'text-right' : 'text-left';
  const truckImageSrc = '/images/fast-delivery-riyadh-truck.jpg';
  const featureItems = [
    { icon: Clock, title: 'سرعة', desc: 'في التوصيل' },
    { icon: MapPin, title: 'تغطية شاملة', desc: 'لكل الأحياء' },
    { icon: CalendarCheck, title: 'طلبات يومية', desc: 'ومجدولة' },
  ];

  return (
    <motion.section
      ref={heroRef}
      style={{ opacity: heroOpacity }}
      className="relative isolate flex min-h-screen items-center overflow-hidden bg-[#d8edfb] pt-24 sm:pt-28 lg:pt-32"
    >
      <motion.div style={{ scale: heroScale, y: heroY }} className="absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#dff4ff_0%,#eef8ff_38%,#e9f0ee_64%,#d8dde0_100%)]" />
        <motion.img
          src={truckImageSrc}
          alt="توصيل سريع لمياه ريق في المدن المتاحة"
          className="absolute inset-0 h-full w-full object-cover object-[62%_center] opacity-95 sm:object-center"
          initial={prefersReducedMotion ? false : { x: 90, opacity: 0.86, scale: 1.03 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { x: 0, opacity: 1, scale: [1, 1.008, 1] }}
          transition={prefersReducedMotion ? { duration: 0.2 } : {
            x: { duration: 1.05, ease: [0.22, 1, 0.36, 1] },
            opacity: { duration: 0.7 },
            scale: { duration: 6, repeat: Infinity, ease: 'easeInOut' },
          }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.94)_0%,rgba(255,255,255,0.78)_37%,rgba(255,255,255,0.22)_66%,rgba(255,255,255,0)_100%)] rtl:bg-[linear-gradient(270deg,rgba(255,255,255,0.94)_0%,rgba(255,255,255,0.78)_37%,rgba(255,255,255,0.22)_66%,rgba(255,255,255,0)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-36 bg-[linear-gradient(0deg,rgba(15,23,42,0.24),rgba(15,23,42,0))]" />
      </motion.div>

      {!prefersReducedMotion ? (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[9%] right-[8%] hidden h-24 w-[48rem] max-w-[52vw] lg:block"
          initial={{ opacity: 0, x: 80 }}
          animate={{ opacity: [0, 0.34, 0.18], x: [80, 0, -20] }}
          transition={{ duration: 1.2, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {[0, 1, 2].map((line) => (
            <motion.span
              key={line}
              className="absolute h-1 rounded-full bg-white/70 shadow-[0_0_18px_rgba(255,255,255,0.45)]"
              style={{
                bottom: `${line * 1.65 + 1.2}rem`,
                right: `${line * 5.5}rem`,
                width: `${12 + line * 7}rem`,
              }}
              animate={{ x: [0, -26, 0], opacity: [0.12, 0.5, 0.12] }}
              transition={{ duration: 2.8 + line * 0.35, repeat: Infinity, ease: 'easeInOut' }}
            />
          ))}
        </motion.div>
      ) : null}

      <motion.div
        style={{ scale: heroScale, y: heroY }}
        className={`relative z-10 w-full px-4 pb-24 pt-8 sm:px-6 lg:px-12 xl:px-20 ${directionClassName}`}
      >
        <div className="grid min-h-[calc(100vh-7rem)] items-center gap-8 lg:grid-cols-[0.95fr_1.05fr]">
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 34 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.2 : 0.72, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl"
          >
            <div className="mb-8 sm:mb-9">
              <h1 className="text-5xl font-black leading-none text-[#063f7d] drop-shadow-[0_8px_20px_rgba(255,255,255,0.62)] sm:text-6xl md:text-7xl lg:text-8xl">
                توصيل سريع
              </h1>
              <div className="mt-4 inline-flex rounded-[0.9rem] bg-[#064c99] px-6 py-3 text-3xl font-black leading-tight text-white shadow-[0_18px_40px_-24px_rgba(6,76,153,0.8)] sm:mt-5 sm:px-8 sm:py-4 sm:text-4xl md:text-5xl">
                لكل أحياء الرياض
              </div>
            </div>

            <div className="grid max-w-2xl grid-cols-3 gap-3 sm:gap-5">
              {featureItems.map((item, index) => (
                <motion.div
                  key={item.title}
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: prefersReducedMotion ? 0 : 0.28 + index * 0.1, duration: 0.46 }}
                  className="flex min-h-[8.25rem] flex-col items-center justify-start border-[#064c99]/22 px-1 text-center text-[#063f7d] sm:min-h-[9rem] sm:px-3 [&:not(:last-child)]:border-l"
                >
                  <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#064c99] bg-white/42 shadow-[0_14px_34px_-26px_rgba(6,76,153,0.45)] backdrop-blur-sm sm:h-[4.7rem] sm:w-[4.7rem]">
                    <item.icon className="h-8 w-8 sm:h-10 sm:w-10" strokeWidth={2.2} />
                  </div>
                  <p className="text-base font-black leading-7 sm:text-xl">{item.title}</p>
                  <p className="text-sm font-extrabold leading-6 sm:text-lg">{item.desc}</p>
                </motion.div>
              ))}
            </div>

            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: prefersReducedMotion ? 0 : 0.58, duration: 0.5 }}
              className="mt-8 flex flex-wrap gap-3 sm:mt-10"
            >
              <Link
                to="/products"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#064c99] px-6 py-3 text-base font-black text-white shadow-[0_18px_38px_-22px_rgba(6,76,153,0.85)] transition hover:-translate-y-0.5 hover:bg-[#043e7d] sm:px-7 sm:py-3.5 sm:text-lg"
              >
                <span>ابدأ الطلب الآن</span>
                <ArrowRight className="h-5 w-5 rotate-180" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#064c99]/30 bg-white/72 px-6 py-3 text-base font-black text-[#064c99] shadow-[0_18px_38px_-28px_rgba(15,23,42,0.38)] backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-white sm:px-7 sm:py-3.5 sm:text-lg"
              >
                <Truck className="h-5 w-5" />
                <span>اتصل بنا للتوصيل</span>
              </Link>
            </motion.div>
          </motion.div>

          <motion.div
            aria-hidden="true"
            className="relative hidden min-h-[32rem] lg:block"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 96, y: 8 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0, y: [0, -5, 0] }}
            transition={prefersReducedMotion ? { duration: 0.2 } : {
              opacity: { duration: 0.65, delay: 0.18 },
              x: { duration: 1.08, delay: 0.08, ease: [0.22, 1, 0.36, 1] },
              y: { duration: 4.8, repeat: Infinity, ease: 'easeInOut' },
            }}
          >
            <motion.div
              className="absolute bottom-[8%] right-[8%] h-10 w-[62%] rounded-full bg-slate-950/20 blur-xl"
              animate={prefersReducedMotion ? undefined : { scaleX: [1, 0.94, 1], opacity: [0.24, 0.16, 0.24] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
            />
          </motion.div>
        </div>
      </motion.div>
    </motion.section>
  );
}

const fastDeliveryCopy = {
  ar: {
    headline: '\u062a\u0648\u0635\u064a\u0644 \u0633\u0631\u064a\u0639',
    pill: '\u0641\u064a \u062c\u0645\u064a\u0639 \u0623\u0646\u062d\u0627\u0621 \u0627\u0644\u0645\u0645\u0644\u0643\u0629',
    alt: '\u062a\u0648\u0635\u064a\u0644 \u0633\u0631\u064a\u0639 \u0644\u0645\u064a\u0627\u0647 \u0631\u064a\u0642 \u0641\u064a \u062c\u0645\u064a\u0639 \u0623\u0646\u062d\u0627\u0621 \u0627\u0644\u0645\u0645\u0644\u0643\u0629',
    speedTitle: '\u0633\u0631\u0639\u0629',
    speedDesc: '\u0641\u064a \u0627\u0644\u062a\u0648\u0635\u064a\u0644',
    coverageTitle: '\u062a\u063a\u0637\u064a\u0629 \u0634\u0627\u0645\u0644\u0629',
    coverageDesc: '\u0644\u0643\u0644 \u0627\u0644\u0623\u062d\u064a\u0627\u0621',
    scheduleTitle: '\u0637\u0644\u0628\u0627\u062a \u064a\u0648\u0645\u064a\u0629',
    scheduleDesc: '\u0648\u0645\u062c\u062f\u0648\u0644\u0629',
  },
  en: {
    headline: 'Fast Delivery',
    pill: 'Riyadh, Dammam & Al-Ahsa',
    alt: 'Fast delivery for Riq water in available cities',
    speedTitle: 'Fast',
    speedDesc: 'Delivery',
    coverageTitle: 'Full Coverage',
    coverageDesc: 'All neighborhoods',
    scheduleTitle: 'Daily Orders',
    scheduleDesc: 'Scheduled',
  },
};

export function ExactFastDeliveryHero({
  heroRef,
  isRTL,
}: {
  heroRef: React.RefObject<HTMLDivElement | null>;
  heroOpacity: MotionValue<number>;
  isRTL: boolean;
}) {
  const imageSrc = isRTL
    ? '/images/Blue Arabic Water Delivery Advertisement.png'
    : '/images/Reeq Pure Water Delivery Banner.png';
  const imageWebpSrc = isRTL
    ? '/images/blue-arabic-water-delivery.webp'
    : '/images/reeq-pure-water-delivery.webp';
  const alt = isRTL
    ? 'ريق لتوصيل المياه النقية بسرعة إلى باب بيتك في المدن المتاحة'
    : 'Riq pure water delivery in available cities';

  return (
    <motion.section
      ref={heroRef}
      className="relative isolate h-[100svh] min-h-[360px] w-full overflow-hidden bg-[#eaf5fc]"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <div className="absolute inset-0">
        <picture className="block h-full w-full">
          {isRTL && <source media="(min-aspect-ratio: 17/10)" width={1774} height={887} srcSet="/images/riq-fullscreen-desktop.jpg" />}
          {isRTL && <source media="(min-aspect-ratio: 1/1)" width={1254} height={1254} srcSet="/images/riq-fullscreen-intermediate.jpg" />}
          {isRTL && <source width={941} height={1672} srcSet="/images/riq-fullscreen-mobile.jpg" />}
          <source srcSet={imageWebpSrc} type="image/webp" />
          <img
            src={imageSrc}
            width={1637}
            height={isRTL ? 960 : 961}
            alt={alt}
            className="block h-full w-full object-cover object-center"
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        </picture>
      </div>
    </motion.section>
  );
}

function LegacyExactFastDeliveryHero({
  heroRef,
  heroOpacity,
  heroScale,
  heroY,
  isRTL,
}: {
  heroRef: React.RefObject<HTMLDivElement | null>;
  heroOpacity: MotionValue<number>;
  heroScale: MotionValue<number>;
  heroY: MotionValue<number>;
  isRTL: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const copy = isRTL ? fastDeliveryCopy.ar : fastDeliveryCopy.en;
  const featureItems = [
    { icon: CalendarCheck, title: copy.scheduleTitle, desc: copy.scheduleDesc },
    { icon: MapPin, title: copy.coverageTitle, desc: copy.coverageDesc },
    { icon: Clock, title: copy.speedTitle, desc: copy.speedDesc },
  ];

  return (
    <motion.section
      ref={heroRef}
      style={{ opacity: heroOpacity }}
      className="group/hero relative isolate overflow-hidden bg-[#f4f9fc] px-2 pb-2 pt-[5.15rem] sm:px-4 sm:pb-4 md:px-6 md:pb-6 md:pt-[7.35rem] xl:px-8"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      {!prefersReducedMotion ? (
        <>
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute left-[7%] top-[24%] z-20 h-3 w-3 rounded-full border border-white/80 bg-sky-300/45 shadow-[0_0_24px_rgba(56,189,248,0.72)]"
            animate={{ y: [0, -24, 0], x: [0, 8, 0], scale: [0.8, 1.25, 0.8], opacity: [0.35, 0.9, 0.35] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute right-[10%] top-[38%] z-20 h-5 w-5 rounded-full border border-white/80 bg-cyan-200/35 shadow-[0_0_28px_rgba(34,211,238,0.55)]"
            animate={{ y: [0, -34, 0], x: [0, -11, 0], scale: [1, 0.72, 1], opacity: [0.28, 0.78, 0.28] }}
            transition={{ duration: 5.4, repeat: Infinity, delay: 0.45, ease: 'easeInOut' }}
          />
        </>
      ) : null}
      <motion.img
        src="/images/29448fae-193d-4937-9cc8-2eda5e4f2de7.jpg"
        width={1600}
        height={938}
        alt={isRTL ? 'ريق لتوصيل المياه النقية بسرعة إلى باب بيتك في المدن المتاحة' : 'Riq fast pure water delivery to your door in available cities'}
        className="relative z-10 block h-auto w-full rounded-[0.7rem] border border-sky-100/80 object-contain object-center shadow-[0_22px_60px_-34px_rgba(15,63,123,0.46)] sm:rounded-[1.1rem] lg:rounded-[1.5rem]"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.985, filter: 'blur(5px)' }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
        whileHover={prefersReducedMotion ? undefined : { scale: 1.004 }}
        transition={{ duration: prefersReducedMotion ? 0.2 : 0.82, ease: [0.22, 1, 0.36, 1] }}
        loading="eager"
        fetchPriority="high"
      />

      {!prefersReducedMotion ? (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 top-[5.15rem] z-20 w-[22%] -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent blur-xl md:top-[7.35rem]"
          initial={{ left: '-35%', opacity: 0 }}
          animate={{ left: ['-35%', '118%'], opacity: [0, 0.68, 0] }}
          transition={{ duration: 2.4, delay: 0.9, repeat: Infinity, repeatDelay: 5.2, ease: 'easeInOut' }}
        />
      ) : null}

      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-5 left-1/2 z-30 hidden -translate-x-1/2 flex-col items-center gap-1.5 rounded-full border border-white/55 bg-white/65 px-3 py-2 text-[#075985] shadow-lg backdrop-blur-md md:flex"
        animate={prefersReducedMotion ? undefined : { y: [0, 7, 0] }}
        transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="text-[10px] font-black">{isRTL ? 'اكتشف المزيد' : 'Explore more'}</span>
        <ChevronDown className="h-4 w-4" />
      </motion.div>

      <div className="hidden">
      <motion.div style={{ scale: heroScale, y: heroY }} className="absolute inset-0 hidden md:block">
        <motion.img
          src="/images/fast-delivery-riyadh-truck-left.png"
          alt={copy.alt}
          className="absolute inset-0 h-full w-full object-cover object-[31%_center] md:object-[37%_center]"
          initial={prefersReducedMotion ? false : { x: -86, opacity: 0.88, scale: 1.018 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { x: 0, opacity: 1, scale: [1, 1.004, 1] }}
          transition={prefersReducedMotion ? { duration: 0.2 } : {
            x: { duration: 0.95, ease: [0.22, 1, 0.36, 1] },
            opacity: { duration: 0.7 },
            scale: { duration: 5.6, repeat: Infinity, ease: 'easeInOut' },
          }}
        />
        <div className="absolute inset-y-0 right-0 hidden w-[57%] bg-[linear-gradient(270deg,rgba(255,255,255,0.46),rgba(255,255,255,0.2)_58%,rgba(255,255,255,0))] md:block" />
        <div className="absolute inset-x-0 top-0 h-[42%] bg-[linear-gradient(180deg,rgba(255,255,255,0.7),rgba(255,255,255,0))] md:hidden" />
        <div className="absolute inset-x-0 bottom-0 h-[26%] bg-[linear-gradient(0deg,rgba(5,20,35,0.34),rgba(5,20,35,0))] md:hidden" />
      </motion.div>

      {!prefersReducedMotion ? (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[10%] left-[8%] hidden h-24 w-[44rem] max-w-[48vw] lg:block"
          initial={{ opacity: 0, x: -70 }}
          animate={{ opacity: [0, 0.22, 0.12], x: [-70, 0, 16] }}
          transition={{ duration: 1.2, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {[0, 1, 2].map((line) => (
            <motion.span
              key={line}
              className="absolute h-1 rounded-full bg-white/70 shadow-[0_0_18px_rgba(255,255,255,0.45)]"
              style={{
                bottom: `${line * 1.65 + 1.2}rem`,
                left: `${line * 5.5}rem`,
                width: `${12 + line * 7}rem`,
              }}
              animate={{ x: [0, 22, 0], opacity: [0.12, 0.42, 0.12] }}
              transition={{ duration: 2.8 + line * 0.35, repeat: Infinity, ease: 'easeInOut' }}
            />
          ))}
        </motion.div>
      ) : null}

      <div className="relative z-10 px-3 pb-3 pt-[5.15rem] md:hidden">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: prefersReducedMotion ? 0.2 : 0.58, ease: [0.22, 1, 0.36, 1] }}
          className="relative aspect-[1.92/1] overflow-hidden rounded-[1.15rem] border border-sky-100 bg-white shadow-[0_18px_45px_-28px_rgba(15,63,123,0.38)]"
        >
          <img
            src="/images/fast-delivery-riyadh-truck-left.png"
            alt={copy.alt}
            className="absolute inset-0 h-full w-full object-cover object-[28%_center]"
            loading="eager"
            fetchPriority="high"
          />
          <div className="absolute inset-y-0 right-0 w-[58%] bg-[linear-gradient(270deg,rgba(255,255,255,0.98)_8%,rgba(239,248,253,0.94)_68%,rgba(239,248,253,0.18))]" />
          <div className="absolute inset-y-0 right-0 flex w-[55%] flex-col items-center justify-center px-2.5 text-center text-[#06478c]">
            <h1 className={`${isRTL ? 'text-[1.35rem]' : 'text-lg'} font-black leading-tight`}>{copy.headline}</h1>
            <p className="mt-1 text-[0.63rem] font-extrabold leading-4 text-[#245a80]">{copy.pill}</p>
            <div className="mt-2.5 grid w-full grid-cols-3 gap-1">
              {featureItems.map((item) => (
                <div key={item.title} className="flex min-w-0 flex-col items-center text-center">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0b64a0] bg-white/80">
                    <item.icon className="h-3.5 w-3.5" strokeWidth={2.4} />
                  </span>
                  <span className="mt-1 line-clamp-2 text-[0.5rem] font-black leading-[0.7rem]">{item.title}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex h-7 items-center justify-around bg-[#075b96]/94 px-2 text-[0.48rem] font-bold text-white">
            <span>{isRTL ? 'نقاء وجودة' : 'Pure quality'}</span>
            <span>{isRTL ? 'توصيل سريع' : 'Fast delivery'}</span>
            <span>{isRTL ? 'الرياض والدمام والأحساء' : 'Riyadh, Dammam & Al-Ahsa'}</span>
          </div>
        </motion.div>
      </div>

      <motion.div style={{ scale: heroScale, y: heroY }} className="relative z-10 hidden min-h-screen md:block">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.2 : 0.62, ease: [0.22, 1, 0.36, 1] }}
          className="absolute right-[5.2%] top-[7.75rem] hidden w-[min(43rem,47vw)] text-center md:block xl:top-[8rem]"
        >
          <div className="mb-8 xl:mb-9">
            <h1 className={`${isRTL ? 'text-[clamp(3.75rem,6.15vw,7rem)]' : 'text-[clamp(3.35rem,5vw,5.75rem)]'} whitespace-nowrap font-black leading-[1.02] text-[#06478c] drop-shadow-[0_7px_16px_rgba(255,255,255,0.62)]`}>
              {copy.headline}
            </h1>
            <div className={`${isRTL ? 'text-[clamp(2.25rem,3.65vw,4rem)]' : 'text-[clamp(1.65rem,2.45vw,2.95rem)]'} mx-auto mt-3 inline-flex w-[94%] items-center justify-center rounded-[0.72rem] bg-[#064c99] px-7 py-3.5 font-black leading-[1.12] text-white shadow-[0_16px_34px_-22px_rgba(6,76,153,0.8)] xl:py-4`}>
              {copy.pill}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-5 xl:gap-7">
            {featureItems.map((item, index) => (
              <motion.div
                key={item.title}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: prefersReducedMotion ? 0 : 0.28 + index * 0.1, duration: 0.46 }}
                className="flex min-h-[11.4rem] flex-col items-center justify-start border-[#064c99]/24 px-2 text-center text-[#06478c] [&:not(:last-child)]:border-l"
              >
                <div className="mb-4 flex h-[5.6rem] w-[5.6rem] items-center justify-center rounded-full border-[3px] border-[#064c99] bg-white/20 shadow-[0_12px_28px_-24px_rgba(6,76,153,0.42)]">
                  <item.icon className="h-12 w-12" strokeWidth={2.35} />
                </div>
                <p className={`${isRTL ? 'text-[1.45rem]' : 'text-[1.22rem]'} font-black leading-[1.38]`}>{item.title}</p>
                <p className={`${isRTL ? 'text-[1.35rem]' : 'text-[1.05rem]'} font-extrabold leading-[1.42]`}>{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.2 : 0.58, ease: [0.22, 1, 0.36, 1] }}
          className="hidden"
        >
          <h1 className={`${isRTL ? 'text-4xl' : 'text-3xl'} font-black leading-tight text-[#06478c]`}>{copy.headline}</h1>
          <div className={`${isRTL ? 'text-xl' : 'text-base'} mt-2 rounded-xl bg-[#064c99] px-3 py-2 font-black leading-tight text-white`}>{copy.pill}</div>
          <div className="mt-3 grid grid-cols-3 gap-1.5 text-[#06478c]">
            {featureItems.map((item) => (
              <div key={item.title} className="flex flex-col items-center gap-1 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#064c99] bg-white/35">
                  <item.icon className="h-5 w-5" strokeWidth={2.35} />
                </div>
                <p className="text-[0.68rem] font-black leading-4">{item.title}<br />{item.desc}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </motion.div>
      </div>
    </motion.section>
  );
}

void LegacyExactFastDeliveryHero;

type HomeOfferProduct = Product & { price: number };

function HomeOffersShowcase({
  offers,
  isRTL,
  onAddToCart,
  hasSelectedCity,
  cityLabel,
}: {
  offers: HomeOfferProduct[];
  isRTL: boolean;
  onAddToCart: (product: Product) => void;
  hasSelectedCity: boolean;
  cityLabel: string;
}) {
  const prefersReducedMotion = useReducedMotion();

  if (!hasSelectedCity) {
    return <section className="relative overflow-hidden bg-[#f4f9fc] py-10 text-slate-900 md:bg-[#071d35] md:py-16 md:text-white">
      <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
        <span className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-4 py-2 text-xs font-black text-[#075985] md:bg-cyan-300/15 md:text-cyan-100"><BadgePercent className="h-4 w-4" />{isRTL ? 'عروض حسب المدينة' : 'City-based offers'}</span>
        <h2 className="mt-4 text-2xl font-black md:text-4xl">{isRTL ? 'حدّد مدينتك أولًا لتشوف العروض المتاحة لك' : 'Choose your city first to see available offers'}</h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-600 md:text-base md:text-slate-300">{isRTL ? 'العروض تختلف من مدينة لمدينة، لذلك بنعرض لك فقط العروض المتاحة للتوصيل في منطقتك.' : 'Offers vary by city, so we only show offers that can be delivered to your area.'}</p>
        <Link to="/products" className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#075985] px-5 py-3 text-sm font-black text-white transition hover:bg-[#064b70] md:bg-cyan-400 md:text-[#071d35] md:hover:bg-cyan-300"><span>{isRTL ? 'حدّد مدينتك من المنتجات' : 'Choose your city in Products'}</span><ArrowRight className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} /></Link>
      </div>
    </section>;
  }

  if (offers.length === 0) {
    return null;
  }

  return (
    <section className="relative overflow-hidden bg-[#f4f9fc] pb-10 pt-5 text-slate-900 md:bg-[#071d35] md:py-16 md:text-white">
      <div className="pointer-events-none absolute inset-0 hidden bg-[radial-gradient(circle_at_8%_20%,rgba(56,189,248,0.2),transparent_34%),radial-gradient(circle_at_92%_82%,rgba(14,165,233,0.14),transparent_32%)] md:block" />
      <div className="relative w-full px-3 sm:px-6 lg:px-12 xl:px-20">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-70px' }}
          transition={{ duration: prefersReducedMotion ? 0.2 : 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="mb-4 flex items-end justify-between gap-3 md:mb-7 md:flex-row md:gap-5"
        >
          <div>
            <span className="hidden items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-4 py-2 text-xs font-black text-cyan-100 md:inline-flex">
              <BadgePercent className="h-4 w-4" />
              {isRTL ? `عروض متاحة في ${cityLabel}` : `Offers available in ${cityLabel}`}
            </span>
            <h2 className="text-2xl font-black md:mt-4 md:text-4xl">
              {isRTL ? 'عروضنا' : 'Our offers'}
            </h2>
            <p className="mt-2 hidden max-w-2xl text-sm leading-7 text-slate-300 md:block md:text-base">
              {isRTL
                ? 'نظرة سريعة على عروض فلاي وتالا الحالية، والتفاصيل الكاملة موجودة في صفحة العروض.'
                : 'A quick look at the current Fly and Tala deals, with full details on the offers page.'}
            </p>
          </div>
          <Link
            to="/offers"
            className="inline-flex w-fit items-center gap-1.5 text-xs font-black text-[#075985] md:gap-2 md:rounded-full md:bg-cyan-400 md:px-5 md:py-3 md:text-sm md:text-[#071d35] md:hover:bg-cyan-300"
          >
            <span>{isRTL ? 'عرض الكل' : 'View all'}</span>
            <ArrowRight className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
          </Link>
        </motion.div>

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-5">
          {offers.map((product, index) => {
            const savings = Math.max(0, (product.originalPrice ?? product.price) - product.price);
            const hasDiscount = savings > 0;

            return (
              <motion.article
                key={product.id}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 52, scale: 0.94, rotateX: 9 }}
                whileInView={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
                viewport={{ once: true, margin: '-55px' }}
                transition={{ delay: prefersReducedMotion ? 0 : index * 0.09, duration: prefersReducedMotion ? 0.2 : 0.64, ease: [0.22, 1, 0.36, 1] }}
                whileHover={prefersReducedMotion ? undefined : { y: -10, scale: 1.018, rotateY: index % 2 === 0 ? 1.2 : -1.2 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                className="group relative overflow-hidden rounded-[0.9rem] border border-slate-200 bg-white p-1.5 text-slate-900 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.38)] transition-shadow duration-300 hover:shadow-[0_28px_70px_-34px_rgba(14,116,144,0.58)] md:rounded-[1.5rem] md:border-white/10 md:p-3 md:shadow-[0_24px_60px_-35px_rgba(56,189,248,0.65)]"
                style={{ transformPerspective: 1100 }}
              >
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 z-20 w-20 -skew-x-12 bg-gradient-to-r from-transparent via-white/55 to-transparent opacity-0 group-hover:opacity-100"
                  initial={{ left: '-45%' }}
                  whileHover={{ left: '125%' }}
                  transition={{ duration: 0.75, ease: 'easeOut' }}
                />
                <Link to={`/product/${product.id}`} className="block">
                  <ProductImage
                    product={product}
                    isRTL={isRTL}
                    size="card"
                    className="aspect-square rounded-[0.65rem] md:rounded-[1.1rem]"
                    imageClassName="group-hover:scale-[1.035]"
                  />
                </Link>
                <div className="px-1.5 pb-1.5 pt-2.5 md:px-2 md:pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="rounded-full bg-[#e8f5ff] px-2 py-1 text-[9px] font-black text-[#075985] sm:text-xs md:px-2.5">
                      {isRTL ? product.brandAr : product.brand}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-black text-emerald-700 sm:text-xs md:px-2.5">
                      {isRTL ? `متاح في ${cityLabel}` : `Available in ${cityLabel}`}
                    </span>
                    {hasDiscount && (
                      <span className="rounded-full bg-[#0b6fa4] px-2 py-1 text-[9px] font-black text-white shadow-[0_6px_16px_-10px_rgba(11,111,164,0.9)] sm:text-xs md:bg-[#e8f5ff] md:px-2.5 md:text-[#075985] md:shadow-none">
                        {isRTL ? `وفر ${formatSarPrice(savings, true)}` : `Save ${formatSarPrice(savings, false)}`}
                      </span>
                    )}
                  </div>
                  <Link to={`/product/${product.id}`}>
                    <h3 className="mt-2.5 line-clamp-3 min-h-[3.75rem] text-[0.82rem] font-bold leading-5 transition-colors group-hover:text-[#075985] sm:min-h-12 sm:text-base sm:font-black sm:leading-6 md:line-clamp-2">
                      {isRTL ? product.name.ar : product.name.en}
                    </h3>
                  </Link>
                  <div className="mt-2 flex flex-wrap items-end gap-x-2 gap-y-1 border-t border-slate-100 pt-2.5 md:mt-3 md:pt-3">
                    <span className="text-base font-black text-[#075985] sm:text-xl">
                      {formatSarPrice(product.price, isRTL)}
                    </span>
                    {hasDiscount && (
                      <span className="text-[11px] text-slate-400 line-through sm:text-xs">
                        {formatSarPrice(product.originalPrice!, isRTL)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddToCart(product)}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#087da1] bg-white px-2 py-2 text-[0.7rem] font-black text-[#08708f] transition duration-300 hover:-translate-y-0.5 hover:bg-[#075985] hover:text-white active:scale-[0.97] md:mt-3 md:rounded-full md:border-cyan-100 md:bg-cyan-50 md:text-xs md:text-[#075985]"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    <span>{isRTL ? 'إضافة للسلة' : 'Add to cart'}</span>
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

void FastDeliveryHero;

export default function Home() {
  const { i18n } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const heroRef = useRef<HTMLDivElement>(null);
  const isRTL = i18n.language === 'ar';
  const { totalItems, addToCart } = useCart();
  const { offerProducts, products: catalogProducts, selectedCity } = useProductCatalog();
  const selectedCityLabel = selectedCity ? getCityLabel(selectedCity, isRTL) : '';
  const homeOffers = offerProducts
    .filter((product): product is HomeOfferProduct => (
      isOfferProduct(product) && hasFixedPrice(product) && product.isPurchasable && product.inStock
    ));
  const discountedCount = catalogProducts.filter(isDiscountedProduct).length;

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const { scrollYProgress: pageScrollProgress } = useScroll();
  const smoothPageProgress = useSpring(pageScrollProgress, {
    stiffness: 120,
    damping: 24,
    mass: 0.35,
  });

  const heroOpacity = useTransform(scrollYProgress, [0, 0.5], [1, 0]);
  const heroScale = useTransform(scrollYProgress, [0, 0.5], [1, 0.9]);
  const heroY = useTransform(scrollYProgress, [0, 0.5], [0, 100]);
  const heroTravelDistance = typeof window === 'undefined' ? 1400 : window.innerHeight + 220;

  const secondaryHeroLink = totalItems > 0 ? '/cart' : '/offers';
  const secondaryHeroLabel = totalItems > 0
    ? (isRTL ? `راجع السلة (${totalItems})` : `Review Cart (${totalItems})`)
    : (isRTL ? 'المنتجات المخفضة' : 'Discounted Products');

  const quickDestinations = [
    {
      href: '/app',
      title: isRTL ? 'حمّل التطبيق' : 'Get the App',
      desc: isRTL ? 'ثبّت المتجر على جوالك بسرعة.' : 'Install the store on your phone.',
      icon: Smartphone,
    },
    {
      href: '/products',
      title: isRTL ? 'المنتجات' : 'Products',
      desc: isRTL ? 'اختار الحجم واطلب فورًا.' : 'Pick a size and order.',
      icon: Package,
    },
    {
      href: '/products#how-to-order',
      title: isRTL ? 'كيف أطلب؟' : 'How to Order?',
      desc: isRTL ? 'الخطوات المختصرة للطلب.' : 'Quick ordering steps.',
      icon: ShoppingCart,
    },
    {
      href: '/contact#faq',
      title: isRTL ? 'الأسئلة الشائعة' : 'FAQ',
      desc: isRTL ? 'إجابات سريعة قبل الطلب.' : 'Fast answers before ordering.',
      icon: CircleHelp,
    },
    {
      href: '/about',
      title: isRTL ? 'من نحن' : 'About Us',
      desc: isRTL ? 'القصة والثقة باختصار.' : 'Story and trust.',
      icon: Info,
    },
    {
      href: '/about#why-choose-riq',
      title: isRTL ? 'لماذا تختار ريق؟' : 'Why Riq?',
      desc: isRTL ? 'أسباب الاختيار بسرعة.' : 'Why choose us.',
      icon: Sparkles,
    },
  ];

  return (
    <main className="overflow-x-hidden">
      <motion.div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-[100] h-[3px] origin-left bg-gradient-to-r from-[#075985] via-[#22b8d6] to-[#2563eb] shadow-[0_2px_12px_rgba(14,116,144,0.38)]"
        style={{ scaleX: prefersReducedMotion ? pageScrollProgress : smoothPageProgress }}
      />
      <ExactFastDeliveryHero
        heroRef={heroRef}
        heroOpacity={heroOpacity}
        isRTL={isRTL}
      />
      <DeliveryCoverage isRTL={isRTL} />
      <div id="city-offers" className="scroll-mt-24"><HomeOffersShowcase offers={homeOffers} isRTL={isRTL} onAddToCart={addToCart} hasSelectedCity={Boolean(selectedCity)} cityLabel={selectedCityLabel} /></div>
      {false ? (
      <motion.section
        ref={heroRef}
        style={{ opacity: heroOpacity }}
        className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_28%,#296087_0%,#245A80_38%,#1E4A6D_100%)]"
      >
        <motion.div style={{ scale: heroScale, y: heroY }} className="absolute inset-0 overflow-hidden">
          {HERO_BUBBLE_CONFIGS.map((bubble) => (
            <motion.div
              key={bubble.id}
              className="absolute rounded-full"
              style={{
                width: bubble.size,
                height: bubble.size,
                left: bubble.left,
                bottom: -100,
                background: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.3), rgba(255,255,255,0.05))',
              }}
              animate={{
                y: [0, -heroTravelDistance],
                x: [0, bubble.drift],
                opacity: [0, 0.5, 0],
                scale: [0.5, 1, 0.5],
              }}
              transition={{
                duration: bubble.duration,
                repeat: Infinity,
                delay: bubble.delay,
                ease: 'linear',
              }}
            />
          ))}

          <motion.div
            className="absolute h-[600px] w-[600px] rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(255,255,255,0.04) 0%, transparent 70%)',
              top: '10%',
              left: '-10%',
            }}
            animate={{ scale: [1, 1.2, 1], rotate: [0, 180, 360] }}
            transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
          />
          <motion.div
            className="absolute h-[400px] w-[400px] rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(255,255,255,0.035) 0%, transparent 70%)',
              bottom: '10%',
              right: '-5%',
            }}
            animate={{ scale: [1.2, 1, 1.2], rotate: [360, 180, 0] }}
            transition={{ duration: 15, repeat: Infinity, ease: 'linear' }}
          />

          <motion.svg
            className="absolute bottom-0 left-0 h-32 w-full sm:h-40"
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            animate={{ y: [0, -6, 0], opacity: [0.9, 1, 0.9] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <path
              fill="rgba(255,255,255,0.1)"
              d="M0,60L48,65C96,70,192,80,288,75C384,70,480,50,576,45C672,40,768,50,864,60C960,70,1056,80,1152,75C1248,70,1344,50,1392,40L1440,30L1440,120L1392,120C1344,120,1248,120,1152,120C1056,120,960,120,864,120C768,120,672,120,576,120C480,120,384,120,288,120C192,120,96,120,48,120L0,120Z"
            />
          </motion.svg>
        </motion.div>

        <motion.div
          style={{ scale: heroScale, y: heroY }}
          className="relative z-10 w-full px-4 pb-20 pt-32 text-center sm:px-6 sm:pt-36 lg:px-12 lg:pt-40"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.18, duration: 0.7, type: 'spring' }}
            className="relative mx-auto mb-5 flex w-fit flex-col items-center"
          >
            <motion.div
              className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-[118%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300/20 blur-3xl"
              animate={{ scale: [0.92, 1.08, 0.92], opacity: [0.32, 0.62, 0.32] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.div
              className="pointer-events-none absolute left-1/2 top-1/2 h-[82%] w-[92%] -translate-x-1/2 -translate-y-1/2 rounded-[48%] border border-white/20"
              animate={{ rotate: [0, 360], scale: [0.96, 1.03, 0.96], opacity: [0.22, 0.45, 0.22] }}
              transition={{ duration: 10.5, repeat: Infinity, ease: 'linear' }}
            />
            <motion.div
              className="pointer-events-none absolute left-1/2 top-1/2 h-[66%] w-[74%] -translate-x-1/2 -translate-y-1/2 rounded-[44%] border border-cyan-200/35"
              animate={{ rotate: [360, 0], scale: [1.02, 0.96, 1.02], opacity: [0.16, 0.38, 0.16] }}
              transition={{ duration: 7.8, repeat: Infinity, ease: 'easeInOut' }}
            />

            {HERO_WORDMARK_ORBS.map((orb) => (
              <motion.span
                key={orb.id}
                className="pointer-events-none absolute rounded-full border border-white/50 bg-white/40 shadow-[0_0_22px_rgba(186,230,253,0.42)] backdrop-blur-sm"
                style={{
                  left: orb.left,
                  top: orb.top,
                  width: orb.size,
                  height: orb.size,
                }}
                animate={{
                  x: [0, orb.travelX, 0],
                  y: [0, orb.travelY, 0],
                  scale: [1, 1.28, 0.92, 1],
                  opacity: [0.36, 0.92, 0.56, 0.36],
                }}
                transition={{
                  duration: orb.duration,
                  repeat: Infinity,
                  delay: orb.delay,
                  ease: 'easeInOut',
                }}
              />
            ))}

            <motion.div
              className="relative z-10"
              animate={{ y: [0, -4, 0], scale: [1, 1.015, 1] }}
              transition={{ duration: 3.1, repeat: Infinity, ease: 'easeInOut' }}
            >
              <HeroWordmark className="w-[17rem] sm:w-[15.5rem] md:w-[17.5rem]" />
            </motion.div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.8, type: 'spring' }}
            className="mb-4 text-3xl font-bold leading-tight text-white sm:mb-6 sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl"
          >
            {isRTL ? (
              'ريقها وروّق يومك'
            ) : (
              <>
                Pure Water,
                <br />
                <span className="text-yellow-300">Better Life</span>
              </>
            )}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7, duration: 0.8 }}
            className="mx-auto mb-8 max-w-3xl px-4 text-base text-white/90 sm:mb-10 sm:text-lg md:text-xl lg:text-2xl"
          >
            {isRTL
              ? 'اطلب مياهك بسرعة، وشوف المنتجات والعروض من أول ضغطة.'
              : 'Order water faster, with products and offers one tap away.'}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 0.8 }}
            className="flex flex-col justify-center gap-3 px-4 sm:flex-row sm:gap-4"
          >
            <Link
              to="/products"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-base font-semibold text-[#153b66] transition-all hover:scale-105 hover:shadow-xl sm:px-8 sm:py-4 sm:text-lg"
            >
              <span>{isRTL ? 'ابدأ الطلب الآن' : 'Start Ordering Now'}</span>
              <ArrowRight className={`h-4 w-4 transition-transform group-hover:translate-x-1 sm:h-5 sm:w-5 ${isRTL ? 'rotate-180' : ''}`} />
            </Link>
            <Link
              to={secondaryHeroLink}
              className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-white/50 bg-white/20 px-6 py-3 text-base font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/30 hover:scale-105 sm:px-8 sm:py-4 sm:text-lg"
            >
              <span>{secondaryHeroLabel}</span>
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1, duration: 0.8 }}
            className="mt-4 flex justify-center px-4"
          >
            <Link
              to="/app"
              className="group inline-flex max-w-2xl items-center gap-3 rounded-[1.7rem] border border-white/25 bg-white/14 px-4 py-3 text-start text-white shadow-[0_18px_40px_-24px_rgba(8,15,30,0.42)] backdrop-blur-md transition hover:bg-white/18 sm:px-5"
            >
              <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-white/16">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold sm:text-base">
                  {isRTL ? 'ثبّت المتجر على جوالك' : 'Install the Store on Your Phone'}
                </p>
                <p className="mt-1 text-xs text-white/75 sm:text-sm">
                  {isRTL ? 'زر تثبيت سريع للموبايل.' : 'Quick mobile install button.'}
                </p>
              </div>
              <ArrowRight className={`h-5 w-5 flex-shrink-0 transition-transform group-hover:translate-x-1 ${isRTL ? 'rotate-180' : ''}`} />
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.1, duration: 0.8 }}
            className="mt-12 flex flex-wrap justify-center gap-4 px-4 sm:mt-16 sm:gap-8"
          >
            {[
              { value: catalogProducts.length, suffix: '', label: isRTL ? 'منتج' : 'Products' },
              { value: discountedCount, suffix: '', label: isRTL ? 'منتج مخفض' : 'Discounted' },
              { value: 3, suffix: '', label: isRTL ? 'فئات فعالة' : 'Active Sizes' },
            ].map((stat, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 1.2 + index * 0.1 }}
                whileHover={{ scale: 1.1, y: -5 }}
                className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur-sm sm:px-6 sm:py-4"
              >
                <div className="text-2xl font-bold text-white sm:text-3xl md:text-4xl">
                  <AnimatedCounter value={stat.value} suffix={stat.suffix} />
                </div>
                <div className="text-xs text-white/70 sm:text-sm">{stat.label}</div>
              </motion.div>
            ))}
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.5 }}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 sm:bottom-10"
          >
            <motion.div
              animate={{ y: [0, 10, 0] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              className="flex flex-col items-center gap-2"
            >
              <span className="text-xs text-white/60 sm:text-sm">{isRTL ? 'اسحب للأسفل' : 'Scroll Down'}</span>
              <ChevronDown className="h-5 w-5 text-white/60 sm:h-6 sm:w-6" />
            </motion.div>
          </motion.div>
        </motion.div>
      </motion.section>
      ) : null}

      <motion.section
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 38 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-90px' }}
        transition={{ duration: prefersReducedMotion ? 0.2 : 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden bg-[linear-gradient(180deg,#ffffff_0%,#eef6fb_100%)] py-12 sm:py-14"
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-10 h-72 w-72 rounded-full bg-sky-300/20 blur-3xl"
          animate={prefersReducedMotion ? undefined : { x: [0, 46, 0], y: [0, 24, 0], scale: [1, 1.14, 1] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        />
        <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20">
          <div className="mb-5 flex items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-[#153b66]/10 px-3 py-1.5 text-xs font-bold text-[#153b66]">
                <Sparkles className="h-3.5 w-3.5" />
                {isRTL ? 'اختصارات' : 'Shortcuts'}
              </span>
              <h2 className="mt-3 text-2xl font-black text-slate-900 sm:text-3xl">
                {isRTL ? 'وصل بسرعة' : 'Get there fast'}
              </h2>
            </div>
            <Link
              to="/products"
              className="hidden items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#153b66] shadow-[0_14px_36px_-26px_rgba(15,23,42,0.35)] sm:inline-flex"
            >
              <span>{isRTL ? 'ابدأ الطلب' : 'Order now'}</span>
              <ArrowRight className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
            </Link>
          </div>

          <div className="grid gap-3 lg:grid-cols-[0.95fr_1.35fr] lg:gap-5">
            {quickDestinations.map((item, index) => (
              <motion.div
                key={item.href}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 34, x: index % 2 === 0 ? -18 : 18, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, x: 0, scale: 1 }}
                viewport={{ once: true, margin: '-45px' }}
                transition={{ delay: prefersReducedMotion ? 0 : index * 0.065, duration: prefersReducedMotion ? 0.2 : 0.55, ease: [0.22, 1, 0.36, 1] }}
                whileHover={prefersReducedMotion ? undefined : { y: index === 0 ? -8 : -5, scale: 1.012 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                className={index === 0 ? 'lg:row-span-3' : ''}
              >
                <Link
                  to={item.href}
                  className={
                    index === 0
                      ? 'group relative flex min-h-[11rem] overflow-hidden rounded-[1.65rem] bg-[#153b66] p-5 text-white shadow-[0_26px_70px_-38px_rgba(21,59,102,0.78)] transition-all hover:bg-[#102f52] sm:min-h-[14rem] sm:p-6 lg:h-full'
                      : 'group flex min-h-[4.75rem] items-center gap-3 rounded-[1.25rem] border border-white/80 bg-white/92 p-3.5 shadow-[0_14px_42px_-32px_rgba(15,23,42,0.25)] transition-all hover:border-sky-100 hover:bg-white sm:min-h-[5.5rem] sm:p-4'
                  }
                >
                  {index === 0 ? (
                    <>
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.22),rgba(255,255,255,0)_48%)]" />
                      <div className="relative flex h-full w-full flex-col justify-between gap-6">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex h-14 w-14 items-center justify-center rounded-[1.35rem] bg-white/14">
                            <item.icon className="h-7 w-7" />
                          </div>
                          <ArrowRight className={`mt-2 h-5 w-5 opacity-75 transition-transform group-hover:translate-x-1 ${isRTL ? 'rotate-180' : ''}`} />
                        </div>
                        <div>
                          <h3 className="text-2xl font-black sm:text-3xl">{item.title}</h3>
                          <p className="mt-2 text-sm font-medium leading-7 text-white/78 sm:text-base">{item.desc}</p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-[#153b66]/10 text-[#153b66] sm:h-12 sm:w-12">
                        <item.icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-black text-slate-900 transition-colors group-hover:text-[#153b66] sm:text-lg">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 line-clamp-1 text-xs font-medium text-slate-500 sm:text-sm">
                          {item.desc}
                        </p>
                      </div>
                      <ArrowRight className={`h-4 w-4 flex-shrink-0 text-slate-300 transition-transform group-hover:translate-x-1 group-hover:text-[#153b66] ${isRTL ? 'rotate-180' : ''}`} />
                    </>
                  )}
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, margin: '-70px' }}
        transition={{ duration: 0.55 }}
        className="bg-white py-6 shadow-sm sm:py-8"
      >
        <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20">
          <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4">
            {[
              { icon: Truck, title: isRTL ? 'توصيل سريع' : 'Fast Delivery', desc: isRTL ? '24-48 ساعة' : '24-48 Hours' },
              { icon: Shield, title: isRTL ? 'جودة مضمونة' : 'Quality Guaranteed', desc: isRTL ? '100% نقي' : '100% Pure' },
              { icon: Clock, title: isRTL ? 'دعم 24/7' : '24/7 Support', desc: isRTL ? 'على مدار الساعة' : 'Always Available' },
              { icon: Award, title: isRTL ? 'ضمان الاسترجاع' : 'Easy Returns', desc: isRTL ? '7 أيام' : '7 Days' },
            ].map((feature, index) => (
              <motion.div
                key={index}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.93 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, margin: '-35px' }}
                transition={{ delay: prefersReducedMotion ? 0 : index * 0.1, duration: prefersReducedMotion ? 0.2 : 0.5, ease: [0.22, 1, 0.36, 1] }}
                whileHover={prefersReducedMotion ? undefined : { y: -6, scale: 1.025 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-sky-50/80"
              >
                <motion.div
                  className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#153b66] to-[#2b648c] text-white shadow-[0_12px_28px_-16px_rgba(21,59,102,0.8)] sm:h-12 sm:w-12"
                  whileHover={prefersReducedMotion ? undefined : { rotate: [0, -7, 7, 0], scale: 1.1 }}
                  transition={{ duration: 0.45 }}
                >
                  <feature.icon className="h-4 w-4 sm:h-6 sm:w-6" />
                </motion.div>
                <div>
                  <h4 className="text-sm font-bold text-gray-800 sm:text-base">{feature.title}</h4>
                  <p className="text-xs text-gray-500 sm:text-sm">{feature.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      {[
        <StatsTicker key="stats" isRTL={isRTL} />,
        <ParallaxShowcase key="parallax" isRTL={isRTL} />,
        <TestimonialsCarousel key="testimonials" isRTL={isRTL} />,
      ].map((section, index) => (
        <motion.div
          key={section.key}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 34, scale: 0.992 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.08, margin: '-45px' }}
          transition={{
            duration: prefersReducedMotion ? 0.2 : 0.68,
            delay: prefersReducedMotion ? 0 : Math.min(index * 0.04, 0.12),
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <DeferredHomeSection>
            <Suspense fallback={<HomeSectionFallback />}>{section}</Suspense>
          </DeferredHomeSection>
        </motion.div>
      ))}
    </main>
  );
}
