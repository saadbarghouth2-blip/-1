export const CART_ADDED_EVENT = 'riq:cart-added';
export type CartFeedbackDetail = { quantity: number; name: string; origin: { x: number; y: number } | null };
let interaction: { element: HTMLElement; time: number } | null = null;

/** Capture phase runs before React's add button handler; no stale pointer location is kept. */
export function rememberCartInteraction(event: MouseEvent) {
  const element = event.target instanceof Element ? event.target.closest<HTMLElement>('button, a, [role="button"]') : null;
  interaction = element ? { element, time: performance.now() } : null;
}

export function emitCartFeedback(quantity: number, name: string) {
  if (typeof window === 'undefined' || !Number.isFinite(quantity) || quantity <= 0) return;
  const source = interaction;
  interaction = null;
  const rect = source?.element.isConnected && performance.now() - source.time < 120 ? source.element.getBoundingClientRect() : null;
  const origin = rect && rect.width && rect.height ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
  window.dispatchEvent(new CustomEvent<CartFeedbackDetail>(CART_ADDED_EVENT, { detail: { quantity, name, origin } }));
}

export function clearCartInteraction() { interaction = null; }
