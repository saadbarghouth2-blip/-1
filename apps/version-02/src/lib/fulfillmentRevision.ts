import { getSupabaseConfig } from './supabaseConfig';
export const FULFILLMENT_REVISION_EVENT='riq:fulfillment-revision';
export function fulfillmentRevisionKey(){try{return 'riq.fulfillment.revision.v1:'+new URL(getSupabaseConfig().supabaseUrl).hostname;}catch{return 'riq.fulfillment.revision.v1:local';}}
export function announceFulfillmentRevision(){if(typeof window==='undefined')return;window.dispatchEvent(new Event(FULFILLMENT_REVISION_EVENT));try{localStorage.setItem(fulfillmentRevisionKey(),Date.now()+':'+Math.random());}catch{/* In-page event still refreshes without browser storage. */}}
