import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import './i18n';
import './App.css';

import Navigation from './components/Navigation';
import AdminAccessGate from './components/AdminAccessGate';
import WhatsAppButton from './components/WhatsAppButton';
import AnimatedBackground from './components/AnimatedBackground';
import MobileBottomNav from './components/MobileBottomNav';
import { getRouterBasename } from './lib/site';
import { useWebAuth } from './features/auth/WebAuthProvider';

const loadHomePage = () => import('./pages/Home');
const loadProductsPage = () => import('./pages/Products');
const loadProductCatalogGroupPage = () => import('./pages/ProductCatalogGroup');
const loadProductDetailPage = () => import('./pages/ProductDetail');
const loadBrandsPage = () => import('./pages/Brands');
const loadBrandDetailPage = () => import('./pages/BrandDetail');
const loadOffersPage = () => import('./pages/Offers');
const loadContactPage = () => import('./pages/Contact');
const loadAboutPage = () => import('./pages/About');
const loadCartPage = () => import('./pages/Cart');
const loadCheckoutPage = () => import('./pages/Checkout');
const loadMobileCheckoutBridgePage = () => import('./pages/MobileCheckoutBridge');
const loadAppInstallPage = () => import('./pages/AppInstall');
const loadAdminDashboardPage = () => import('./pages/AdminDashboard');
const loadAdminProductsPage = () => import('./pages/AdminProducts');
const loadNotFoundPage = () => import('./pages/NotFound');
const loadSeoManager = () => import('./components/SeoManager');
const loadFooter = () => import('./sections/Footer');
const loadWebAccountDialog = () => import('./components/WebAccountDialog');
const loadInstallButton = () =>
  import('./components/InstallButton').then(({ InstallButton }) => ({ default: InstallButton }));
const loadProductCatalogProvider = () =>
  import('./features/catalog/ProductCatalogProvider').then(({ ProductCatalogProvider }) => ({
    default: ProductCatalogProvider,
  }));
async function loadWithRecovery<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const recoveryKey = `riq-route-recovery:${key}`;

  try {
    const module = await loader();
    try {
      sessionStorage.removeItem(recoveryKey);
    } catch {
      // Storage can be unavailable inside some in-app browsers.
    }
    return module;
  } catch (error) {
    try {
      if (sessionStorage.getItem(recoveryKey) !== 'attempted') {
        sessionStorage.setItem(recoveryKey, 'attempted');
        window.location.reload();
        return await new Promise<T>(() => undefined);
      }
      sessionStorage.removeItem(recoveryKey);
    } catch {
      // Re-throw the original chunk error when storage or reload is blocked.
    }
    throw error;
  }
}

const Home = lazy(() => loadWithRecovery('home', loadHomePage));
const Products = lazy(() => loadWithRecovery('products', loadProductsPage));
const ProductCatalogGroup = lazy(() => loadWithRecovery('product-group', loadProductCatalogGroupPage));
const ProductDetail = lazy(() => loadWithRecovery('product-detail', loadProductDetailPage));
const Brands = lazy(() => loadWithRecovery('brands', loadBrandsPage));
const BrandDetail = lazy(() => loadWithRecovery('brand-detail', loadBrandDetailPage));
const Offers = lazy(() => loadWithRecovery('offers', loadOffersPage));
const Contact = lazy(() => loadWithRecovery('contact', loadContactPage));
const About = lazy(() => loadWithRecovery('about', loadAboutPage));
const Cart = lazy(() => loadWithRecovery('cart', loadCartPage));
const Checkout = lazy(() => loadWithRecovery('checkout', loadCheckoutPage));
const MobileCheckoutBridge = lazy(() => loadWithRecovery('mobile-checkout', loadMobileCheckoutBridgePage));
const AppInstall = lazy(() => loadWithRecovery('app-install', loadAppInstallPage));
const AdminDashboard = lazy(() => loadWithRecovery('admin-dashboard', loadAdminDashboardPage));
const AdminProducts = lazy(() => loadWithRecovery('admin-products', loadAdminProductsPage));
const NotFound = lazy(() => loadWithRecovery('not-found', loadNotFoundPage));
const SeoManager = lazy(() => loadWithRecovery('seo', loadSeoManager));
const Footer = lazy(() => loadWithRecovery('footer', loadFooter));
const WebAccountDialog = lazy(() => loadWithRecovery('account-dialog', loadWebAccountDialog));
const InstallButton = lazy(() => loadWithRecovery('install-button', loadInstallButton));
const ProductCatalogProvider = lazy(() => loadWithRecovery('product-catalog', loadProductCatalogProvider));

const PAGE_TRANSITION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return undefined;
    }

    const targetId = decodeURIComponent(hash.replace('#', ''));
    const scrollToHashTarget = () => {
      const element = document.getElementById(targetId);
      if (!element) {
        return false;
      }

      element.scrollIntoView({ behavior: 'auto', block: 'start' });
      return true;
    };

    if (scrollToHashTarget()) {
      return undefined;
    }

    const timer = window.setTimeout(scrollToHashTarget, 120);
    return () => window.clearTimeout(timer);
  }, [pathname, hash]);

  return null;
}

function PageTransition({
  children,
  direction,
  isRTL,
}: {
  children: React.ReactNode;
  direction: number;
  isRTL: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const normalizedDirection = direction === 0 ? 1 : direction;
  const lateralOffset = prefersReducedMotion ? 0 : (isRTL ? -1 : 1) * normalizedDirection * 18;

  return (
    <motion.div
      className="relative isolate"
      initial={prefersReducedMotion ? { opacity: 0.01 } : {
        opacity: 0,
        y: 18,
        x: lateralOffset,
        scale: 0.994,
      }}
      animate={prefersReducedMotion ? { opacity: 1 } : {
        opacity: 1,
        y: 0,
        x: 0,
        scale: 1,
      }}
      exit={prefersReducedMotion ? { opacity: 0.01 } : {
        opacity: 0,
        y: -12,
        x: -lateralOffset * 0.45,
        scale: 1.003,
      }}
      transition={{ duration: prefersReducedMotion ? 0.12 : 0.26, ease: PAGE_TRANSITION_EASE }}
    >
      <div className="relative z-10">
        {children}
      </div>
    </motion.div>
  );
}

function RouteLoader({ isRTL }: { isRTL: boolean }) {
  return (
    <div className="flex min-h-[45vh] items-center justify-center px-4">
      <div className="flex items-center gap-3 rounded-full border border-white/70 bg-white/82 px-5 py-3 text-sm font-semibold text-[#153b66] shadow-[0_20px_60px_-34px_rgba(15,23,42,0.38)] backdrop-blur-xl">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#153b66] border-t-transparent" />
        <span>{isRTL ? 'جاري التحميل' : 'Loading'}</span>
      </div>
    </div>
  );
}

function DeferredFooter() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    const node = anchorRef.current;
    if (!node || !('IntersectionObserver' in window)) {
      const timer = window.setTimeout(() => setShouldRender(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setShouldRender(true);
      observer.disconnect();
    }, { rootMargin: '900px 0px' });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={anchorRef} className="min-h-px">
      {shouldRender ? <Suspense fallback={null}><Footer /></Suspense> : null}
    </div>
  );
}

function AppContent() {
  const { i18n } = useTranslation();
  const location = useLocation();
  const navigationType = useNavigationType();
  const { isDialogOpen, clearAdminVerification } = useWebAuth();
  useEffect(() => {
    if (location.pathname !== '/admin' && !location.pathname.startsWith('/admin/')) clearAdminVerification();
  }, [location.pathname, clearAdminVerification]);
  const isRTL = i18n.language === 'ar';
  const isMobileCheckoutBridge = location.pathname === '/checkout/mobile';
  const hasFloatingNavOffset = !isMobileCheckoutBridge && location.pathname !== '/';
  const routeDirection = navigationType === 'POP' ? -1 : 1;

  useEffect(() => {
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    document.documentElement.lang = i18n.language;
  }, [i18n.language, isRTL]);

  return (
    <div
      className={`relative min-h-screen overflow-x-hidden bg-transparent ${
        isMobileCheckoutBridge ? '' : 'pb-[calc(env(safe-area-inset-bottom)+6.75rem)] sm:pb-[calc(env(safe-area-inset-bottom)+6.25rem)] md:pb-0'
      }`}
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <Suspense fallback={null}>
        <SeoManager />
      </Suspense>
      {!isMobileCheckoutBridge && <AnimatedBackground />}
      {!isMobileCheckoutBridge && <Navigation />}
      {!isMobileCheckoutBridge && <MobileBottomNav />}
      <ScrollToTop />

      <div className={hasFloatingNavOffset ? 'pt-6 sm:pt-7' : ''}>
        <AnimatePresence initial={false} mode="wait">
          <Suspense fallback={<RouteLoader isRTL={isRTL} />}>
            <ProductCatalogProvider>
              <Routes location={location} key={location.pathname}>
                <Route path="/" element={<PageTransition direction={routeDirection} isRTL={isRTL}><Home /></PageTransition>} />
                <Route path="/products" element={<PageTransition direction={routeDirection} isRTL={isRTL}><Products /></PageTransition>} />
                <Route path="/products/:groupSlug" element={<PageTransition direction={routeDirection} isRTL={isRTL}><ProductCatalogGroup /></PageTransition>} />
                <Route path="/product/:id" element={<PageTransition direction={routeDirection} isRTL={isRTL}><ProductDetail /></PageTransition>} />
                <Route path="/brands" element={<PageTransition direction={routeDirection} isRTL={isRTL}><Brands /></PageTransition>} />
                <Route path="/brand/:brandId" element={<PageTransition direction={routeDirection} isRTL={isRTL}><BrandDetail /></PageTransition>} />
                <Route path="/offers" element={<PageTransition direction={routeDirection} isRTL={isRTL}><Offers /></PageTransition>} />
                <Route path="/contact" element={<PageTransition direction={routeDirection} isRTL={isRTL}><Contact /></PageTransition>} />
                <Route path="/about" element={<PageTransition direction={routeDirection} isRTL={isRTL}><About /></PageTransition>} />
                <Route path="/cart" element={<PageTransition direction={routeDirection} isRTL={isRTL}><Cart /></PageTransition>} />
                <Route path="/checkout" element={<PageTransition direction={routeDirection} isRTL={isRTL}><Checkout /></PageTransition>} />
                <Route path="/checkout/mobile" element={<PageTransition direction={routeDirection} isRTL={isRTL}><MobileCheckoutBridge /></PageTransition>} />
                <Route path="/app" element={<PageTransition direction={routeDirection} isRTL={isRTL}><AppInstall /></PageTransition>} />
                <Route path="/admin" element={<PageTransition direction={routeDirection} isRTL={isRTL}><AdminAccessGate><AdminDashboard /></AdminAccessGate></PageTransition>} />
                <Route path="/admin/products" element={<PageTransition direction={routeDirection} isRTL={isRTL}><AdminAccessGate><AdminProducts /></AdminAccessGate></PageTransition>} />
                <Route path="*" element={<PageTransition direction={routeDirection} isRTL={isRTL}><NotFound /></PageTransition>} />
              </Routes>
            </ProductCatalogProvider>
          </Suspense>
        </AnimatePresence>
      </div>

      {!isMobileCheckoutBridge && <DeferredFooter />}
      {!isMobileCheckoutBridge && <WhatsAppButton />}
      {!isMobileCheckoutBridge && <Suspense fallback={null}><InstallButton /></Suspense>}
      {!isMobileCheckoutBridge && isDialogOpen && <Suspense fallback={null}><WebAccountDialog /></Suspense>}
    </div>
  );
}

function App() {
  return (
    <Router basename={getRouterBasename()}>
      <AppContent />
    </Router>
  );
}

export default App;
