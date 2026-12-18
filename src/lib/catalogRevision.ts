const project=(()=>{try{return new URL(import.meta.env.VITE_SUPABASE_URL||window.location.origin).hostname;}catch{return 'unconfigured';}})();
export const CATALOG_REVISION_EVENT='riq:catalog-revision';
export const CATALOG_REVISION_KEY=`riq.catalog.revision.v1:${project}`;
/** Public catalog revision signal only: no product, customer or cost data. */
export function announceCatalogRevision(){if(typeof window==='undefined')return;window.dispatchEvent(new Event(CATALOG_REVISION_EVENT));try{window.localStorage.setItem(CATALOG_REVISION_KEY,`${Date.now()}:${Math.random().toString(36).slice(2)}`);}catch{/* Same-tab updates still work when storage is unavailable. */}}
