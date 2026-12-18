import { useCallback, useEffect, useRef, useState } from 'react';
import type { Product } from '../data/products';
import { listAdminProducts } from '../services/productAdmin';
import { CATALOG_REVISION_EVENT, CATALOG_REVISION_KEY } from '../lib/catalogRevision';
/** Mount only inside the authorized admin page. Never uses bundled catalog fallback. */
export function useAdminLiveCatalog(override?:Product[]){
  const [products,setProducts]=useState<Product[]>(override??[]),[busy,setBusy]=useState(!override),[error,setError]=useState(''),[updatedAt,setUpdatedAt]=useState<string|null>(override?new Date().toISOString():null);
  const refreshRef=useRef<()=>void>(()=>undefined);
  const refresh=useCallback(()=>refreshRef.current(),[]);
  useEffect(()=>{
    if(override){setProducts(override);setBusy(false);setError('');setUpdatedAt(new Date().toISOString());return;}
    let active=true,inFlight=false,queued=false,lastStart=0,lastSuccess=0,controller:AbortController|undefined;
    let debounce:ReturnType<typeof setTimeout>|undefined,timeout:ReturnType<typeof setTimeout>|undefined;
    const load=async(force=false)=>{if(!active)return;if(inFlight){queued=true;return;}if(!force&&Date.now()-lastStart<1000)return;inFlight=true;lastStart=Date.now();controller=new AbortController();const signal=controller.signal;setBusy(true);timeout=setTimeout(()=>controller?.abort(),12000);
      try{const next=await listAdminProducts(signal);if(signal.aborted)throw new Error('Catalog request timed out');if(!active)return;setProducts(next);setError('');lastSuccess=Date.now();setUpdatedAt(new Date(lastSuccess).toISOString());}
      catch{if(active)setError('تعذر تحديث الكتالوج. الأسعار المعروضة آخر قراءة، وحساب السيناريو متوقف حتى ينجح التحديث.');}
      finally{clearTimeout(timeout);inFlight=false;if(active){setBusy(false);if(queued){queued=false;void load(true);}}}
    };
    const schedule=()=>{if(document.visibilityState!=='visible')return;clearTimeout(debounce);debounce=setTimeout(()=>void load(),200);};
    const storage=(event:StorageEvent)=>{if(event.key===CATALOG_REVISION_KEY)schedule();};
    refreshRef.current=()=>void load(true);void load(true);
    window.addEventListener(CATALOG_REVISION_EVENT,schedule);window.addEventListener('storage',storage);window.addEventListener('focus',schedule);document.addEventListener('visibilitychange',schedule);
    const interval=setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-lastSuccess>45000)void load();},60000);
    return()=>{active=false;queued=false;controller?.abort();clearTimeout(timeout);clearTimeout(debounce);clearInterval(interval);refreshRef.current=()=>undefined;window.removeEventListener(CATALOG_REVISION_EVENT,schedule);window.removeEventListener('storage',storage);window.removeEventListener('focus',schedule);document.removeEventListener('visibilitychange',schedule);};
  },[override]);
  return {products,busy,error,updatedAt,refresh,fresh:Boolean(updatedAt)&&!error};
}
