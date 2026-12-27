import { useEffect } from 'react';
import { getSupabaseClient } from '../lib/supabase';
import { FULFILLMENT_REVISION_EVENT,fulfillmentRevisionKey } from '../lib/fulfillmentRevision';
import { createDashboardRefreshQueue } from '../lib/dashboardRefreshQueue';
export function useAdminOrderUpdates(enabled:boolean,refresh:()=>Promise<void>){
  useEffect(()=>{
    if(!enabled)return;
    const queue=createDashboardRefreshQueue(refresh,()=>document.visibilityState==='visible');
    const storage=(event:StorageEvent)=>{if(event.key===fulfillmentRevisionKey())queue.request();};
    window.addEventListener(FULFILLMENT_REVISION_EVENT,queue.request);window.addEventListener('storage',storage);window.addEventListener('focus',queue.request);document.addEventListener('visibilitychange',queue.request);
    // Publication may not be enabled for every table; visible polling is the fallback.
    const interval=setInterval(queue.request,15000);
    const client=getSupabaseClient();
    const channel=client.channel('riq-commission-updates-'+Date.now()).on('postgres_changes',{event:'*',schema:'public',table:'order_fulfillment'},queue.request).on('postgres_changes',{event:'*',schema:'public',table:'orders'},queue.request).on('postgres_changes',{event:'*',schema:'public',table:'order_items'},queue.request).on('postgres_changes',{event:'*',schema:'public',table:'payment_events'},queue.request).subscribe();
    queue.request();
    return()=>{queue.dispose();clearInterval(interval);window.removeEventListener(FULFILLMENT_REVISION_EVENT,queue.request);window.removeEventListener('storage',storage);window.removeEventListener('focus',queue.request);document.removeEventListener('visibilitychange',queue.request);void client.removeChannel(channel);};
  },[enabled,refresh]);
}
