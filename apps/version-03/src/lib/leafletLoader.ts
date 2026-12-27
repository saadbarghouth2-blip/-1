// Bundle Leaflet with the store. Both maps share one lazy chunk and stylesheet,
// so a client-side navigation never waits for an already-fired CDN load event.
let pending: Promise<typeof import('leaflet')> | null = null;

export function loadLeaflet() {
  if (!pending) {
    pending = Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
      .then(([leaflet]) => leaflet)
      .catch((error) => { pending = null; throw error; });
  }
  return pending;
}
