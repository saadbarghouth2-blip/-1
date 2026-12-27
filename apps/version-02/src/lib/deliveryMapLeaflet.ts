import { loadLeaflet } from './leafletLoader';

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
export function loadCityLeaflet(): Promise<CityLeafletApi> {
  return loadLeaflet().then(api => api as unknown as CityLeafletApi);
}
