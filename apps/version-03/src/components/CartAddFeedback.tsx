import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { CART_ADDED_EVENT, clearCartInteraction, rememberCartInteraction, type CartFeedbackDetail } from '../lib/cartFeedback';

type Flight = { id: number; quantity: number; from: { x: number; y: number }; to: { x: number; y: number }; target: HTMLElement; reduced: boolean };
function visibleCart() {
  const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-cart-target]'));
  return targets.sort((a, b) => Number(b.dataset.cartTarget === 'mobile') - Number(a.dataset.cartTarget === 'mobile')).find((node) => {
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth && getComputedStyle(node).visibility !== 'hidden';
  });
}

/** Decorative feedback is isolated from cart updates and never blocks input/navigation. */
export default function CartAddFeedback() {
  const reduced = useReducedMotion();
  const { i18n } = useTranslation();
  const [flights, setFlights] = useState<Flight[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const nextId = useRef(0);
  const animations = useRef(new Set<Animation>());
  useEffect(() => { if (reduced) setFlights([]); }, [reduced]);
  useEffect(() => {
    let announcementTimer: ReturnType<typeof setTimeout>;
    const added = (event: Event) => {
      const detail = (event as CustomEvent<CartFeedbackDetail>).detail;
      if (!detail || !Number.isFinite(detail.quantity) || detail.quantity <= 0) return;
      setAnnouncement(i18n.language === 'ar' ? `تمت إضافة ${detail.quantity} من ${detail.name} إلى السلة` : `Added ${detail.quantity} ${detail.name} to cart`);
      clearTimeout(announcementTimer);
      announcementTimer = setTimeout(() => setAnnouncement(''), 1800);
      const target = visibleCart();
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const to = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const origin = detail.origin && detail.origin.x >= 0 && detail.origin.x <= window.innerWidth && detail.origin.y >= 0 && detail.origin.y <= window.innerHeight ? detail.origin : null;
      setFlights((current) => [...current.slice(-2), { id: ++nextId.current, quantity: detail.quantity, from: reduced || !origin ? to : origin, to, target, reduced: Boolean(reduced || !origin) }]);
    };
    document.addEventListener('click', rememberCartInteraction, true);
    window.addEventListener(CART_ADDED_EVENT, added);
    return () => {
      document.removeEventListener('click', rememberCartInteraction, true);
      window.removeEventListener(CART_ADDED_EVENT, added);
      clearCartInteraction(); clearTimeout(announcementTimer);
      animations.current.forEach((animation) => animation.cancel());
      animations.current.clear();
    };
  }, [reduced, i18n.language]);
  const arrive = (flight: Flight) => {
    setFlights((current) => current.filter((entry) => entry.id !== flight.id));
    if (!flight.reduced && flight.target.isConnected && typeof flight.target.animate === 'function') {
      const animation = flight.target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
      animations.current.add(animation);
      void animation.finished.then(() => animations.current.delete(animation), () => animations.current.delete(animation));
    }
  };
  if (typeof document === 'undefined') return null;
  return createPortal(<>
    <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{announcement}</span>
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] overflow-hidden">
      {flights.map((flight) => <motion.span key={flight.id} data-cart-flight className="absolute grid h-9 min-w-9 place-items-center rounded-full border-2 border-white bg-[#153b66] px-2 text-xs font-black text-white shadow-[0_8px_22px_rgba(21,59,102,.28)]" style={{ left: flight.from.x - 18, top: flight.from.y - 18 }}
        initial={{ opacity: 0, scale: flight.reduced ? 1 : 0.84 }}
        animate={flight.reduced ? { opacity: [0, 1, 1, 0] } : { x: [0, (flight.to.x - flight.from.x) * 0.45, flight.to.x - flight.from.x], y: [0, Math.max(28, Math.min(flight.from.y, flight.to.y) - 64) - flight.from.y, flight.to.y - flight.from.y], scale: [0.84, 1, 0.55], opacity: [0, 1, 1, 0] }}
        transition={{ duration: flight.reduced ? 0.65 : 0.95, ease: [0.25, 0.1, 0.25, 1] }}
        onAnimationComplete={() => arrive(flight)}><bdi>+{flight.quantity}</bdi></motion.span>)}
    </div>
  </>, document.body);
}
