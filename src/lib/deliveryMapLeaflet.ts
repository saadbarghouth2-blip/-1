export type CityLeafletMap = { remove: () => void; fitBounds: (bounds: number[][], options?: unknown) => void; invalidateSize: () => void; latLngToContainerPoint: (point: number[]) => { x: number; y: number }; getSize: () => { x: number; y: number }; on: (event: string, callback: () => void) => void; off: (event: string, callback: () => void) => void; dragging: { enable: () => void; disable: () => void } };
type CityLayerGroup = { addTo: (map: CityLeafletMap) => CityLayerGroup; clearLayers: () => void; remove: () => void };
export type CityLeafletApi = {
  map: (element: HTMLElement, options: unknown) => CityLeafletMap;
  tileLayer: (url: string, options: unknown) => { addTo: (map: CityLeafletMap) => void; on: (event: string, callback: () => void) => void };
  marker: (point: number[], options: unknown) => { addTo: (layer: CityLayerGroup) => void; on: (event: string, callback: () => void) => void; getElement: () => HTMLElement | undefined };
  layerGroup: () => CityLayerGroup;
  geoJSON: (data: unknown, options: unknown) => CityLayerGroup;
  divIcon: (options: unknown) => unknown;
};
const scriptUrl = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const cssUrl = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
let loading: Promise<CityLeafletApi> | null = null;
const ownedResources = new WeakSet<Element>();
const failedSharedResources = new WeakSet<Element>();
export function loadCityLeaflet() {
  const api = () => (window as unknown as { L?: CityLeafletApi }).L;
  if (loading) return loading;
  loading = new Promise<CityLeafletApi>((resolve, reject) => {
    let script = [...document.querySelectorAll<HTMLScriptElement>(`script[src="${scriptUrl}"]`)].find(node => !failedSharedResources.has(node));
    let style = [...document.querySelectorAll<HTMLLinkElement>(`link[href="${cssUrl}"]`)].find(node => !failedSharedResources.has(node));
    let settled = false;
    const timeout = setTimeout(() => finish(new Error('Map unavailable')), 12000);
    function finish(error?: Error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      script?.removeEventListener('load', check);
      script?.removeEventListener('error', fail);
      style?.removeEventListener('load', check);
      style?.removeEventListener('error', fail);
      const leaflet = api();
      if (error || !leaflet) {
        // Retry replaces only failed resources created by this loader. Shared
        // admin/checkout nodes stay intact; a retry skips their failed nodes.
        if (script && !leaflet) {
          if (ownedResources.has(script)) script.remove();
          else failedSharedResources.add(script);
        }
        if (style && !style.sheet) {
          if (ownedResources.has(style)) style.remove();
          else failedSharedResources.add(style);
        }
        reject(error ?? new Error('Map unavailable'));
      } else resolve(leaflet);
    }
    function check() { if (api() && style?.sheet) finish(); }
    function fail() { finish(new Error('Map unavailable')); }
    if (!style) {
      style = document.createElement('link');
      style.rel = 'stylesheet'; style.href = cssUrl;
      ownedResources.add(style);
      document.head.appendChild(style);
    }
    style.addEventListener('load', check);
    style.addEventListener('error', fail);
    if (!script && !api()) {
      script = document.createElement('script');
      script.src = scriptUrl; script.async = true;
      ownedResources.add(script);
      document.head.appendChild(script);
    }
    script?.addEventListener('load', check);
    script?.addEventListener('error', fail);
    check();
  }).catch(error => { loading = null; throw error; });
  return loading;
}
