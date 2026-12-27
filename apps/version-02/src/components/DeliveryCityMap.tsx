import { useEffect, useRef, useState } from 'react';
import { loadCityLeaflet, type CityLeafletApi, type CityLeafletMap } from '../lib/deliveryMapLeaflet';
import outline from '../data/saudiOutline.json';
import type { DeliveryCity } from '../lib/deliveryRules';

export const DELIVERY_MAP_CITIES = [
  { id: 'riyadh', ar: 'الرياض', en: 'Riyadh', lon: 46.6753, lat: 24.7136, active: true, labelX: 304, labelY: 257 },
  { id: 'dammam', ar: 'الدمام', en: 'Dammam', lon: 50.0888, lat: 26.4207, active: true, labelX: 460, labelY: 140 },
  { id: 'al-ahsa', ar: 'الأحساء', en: 'Al-Ahsa', lon: 49.586, lat: 25.383, active: true, labelX: 460, labelY: 228 },
  { id: 'jeddah', ar: 'جدة', en: 'Jeddah', lon: 39.1728, lat: 21.5433, active: false, labelX: 0, labelY: 0 },
  { id: 'makkah', ar: 'مكة المكرمة', en: 'Makkah', lon: 39.8579, lat: 21.3891, active: false, labelX: 0, labelY: 0 },
  { id: 'madinah', ar: 'المدينة المنورة', en: 'Madinah', lon: 39.5692, lat: 24.5247, active: false, labelX: 0, labelY: 0 },
] satisfies Array<{ id: DeliveryCity; ar: string; en: string; lon: number; lat: number; active: boolean; labelX: number; labelY: number }>;
const project = (lon: number, lat: number) => ({ x: 40 + (lon - 34) * 22, y: 400 - (lat - 16) * 22 });
const landPath = outline.coordinates.map((ring) => ring.map(([lon, lat], i) => { const {x,y}=project(lon,lat); return `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`; }).join(' ')+'Z').join(' ');

export function SaudiCityDiagram({ selectedCity, onSelect, isRTL }: { selectedCity: DeliveryCity | null; onSelect: (city: DeliveryCity) => void; isRTL: boolean }) {
  return <svg viewBox="0 0 550 440" role="group" aria-label={isRTL ? 'خريطة مدن التوصيل في السعودية' : 'Saudi delivery cities map'} className="block h-[290px] w-full sm:h-[340px] lg:h-[390px]" style={{ touchAction: 'pan-y' }}>
    <title>{isRTL ? 'اختر الرياض أو الدمام أو الأحساء' : 'Choose Riyadh, Dammam or Al-Ahsa'}</title>
    <defs><linearGradient id="riq-land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e1dfc8" /><stop offset="0.55" stopColor="#ecdfc2" /><stop offset="1" stopColor="#dbc99d" /></linearGradient><linearGradient id="riq-sea" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#edf5f3" /><stop offset="1" stopColor="#d3e9eb" /></linearGradient></defs><rect width="600" height="440" rx="18" fill="url(#riq-sea)" /><path d={landPath} fill="url(#riq-land)" stroke="#a7a78b" strokeWidth="1.4" strokeLinejoin="round" />
    <text x="108" y="265" transform="rotate(-55 108 265)" textAnchor="middle" fill="#5a8c99" fontSize="12">{isRTL ? 'البحر الأحمر' : 'Red Sea'}</text><text x="490" y="181" textAnchor="middle" fill="#5a8c99" fontSize="10">{isRTL ? 'الخليج العربي' : 'Arabian Gulf'}</text><text x="250" y="126" textAnchor="middle" fill="#536e65" fontSize="13" fontWeight="600">{isRTL ? 'المملكة العربية السعودية' : 'Saudi Arabia'}</text>
    {DELIVERY_MAP_CITIES.map(city => { const {x,y}=project(city.lon,city.lat); const selected=selectedCity===city.id; return city.active ? <g key={city.id} role="button" tabIndex={0} aria-label={`${isRTL ? city.ar : city.en} — ${isRTL ? 'اختيار المدينة' : 'Choose city'}`} aria-pressed={selected} onClick={()=>onSelect(city.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(city.id);}}} className="group cursor-pointer outline-none">
      <rect x={city.labelX-60} y={city.labelY-38} width="120" height="76" rx="12" fill="transparent" />
      <path d={`M${x},${y} L${city.labelX},${city.labelY-6}`} fill="none" stroke={selected ? '#0b70ac' : '#577c85'} strokeWidth="1.2" />
      <circle cx={x} cy={y} r="14" fill={selected ? '#d9edff' : '#e6f1fb'} stroke="white" strokeWidth="2" className="group-focus-visible:stroke-[#153b66] group-hover:stroke-[#153b66]" />
      <circle cx={x} cy={y} r="7" fill={'#0b70ac'} />
      {selected && <path d={`M${x-4},${y} l3,3 l5,-6`} fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" />}
      <rect x={city.labelX-55} y={city.labelY-25} width="110" height="48" rx="8" fill={selected ? '#0b70ac' : '#fff'} stroke={selected ? '#0b70ac' : '#c7def1'} />
      <text x={city.labelX} y={city.labelY+7} textAnchor="middle" fill={selected ? '#fff' : '#153b66'} fontSize="25" fontWeight="800" pointerEvents="none">{isRTL ? city.ar : city.en}</text>
    </g> : <g key={city.id} aria-hidden="true"><circle cx={x} cy={y} r="7" fill="#fff8e9" stroke="#ad7a24" strokeWidth="1.5" strokeDasharray="2 2" /></g>; })}
    <text x="55" y="423" fill="#6d827e" fontSize="9">Natural Earth · {isRTL ? 'المواقع تقريبية' : 'Approximate locations'}</text>
  </svg>;
}

export const CITY_MAP_COLORS: Record<DeliveryCity, string> = { nationwide: '#153b66', riyadh: '#0b70ac', dammam: '#218ec0', 'al-ahsa': '#315cb4', jeddah: '#ad7a24', makkah: '#b5842c', madinah: '#a87020' };
type BoundaryFeature = { properties?: { cityId?: DeliveryCity } };
type BoundaryLayer = { on: (event: string, callback: () => void) => void; bindTooltip: (html: string, options?: unknown) => void; getElement: () => SVGElement | undefined };
type MapProps = { selectedCity: DeliveryCity | null; onSelect: (city: DeliveryCity) => void; isRTL: boolean };
export default function DeliveryCityMap({ selectedCity, onSelect, isRTL }: MapProps) {
  const wrapperRef=useRef<HTMLDivElement>(null), canvasRef=useRef<HTMLDivElement>(null);
  const mapRef=useRef<CityLeafletMap|null>(null), apiRef=useRef<CityLeafletApi|null>(null);
  const [boundaries,setBoundaries]=useState<unknown>(null);
  const selectRef=useRef(onSelect);selectRef.current=onSelect;
  const [near,setNear]=useState(false), [ready,setReady]=useState(false), [failed,setFailed]=useState(false), [generation,setGeneration]=useState(0);
  useEffect(()=>{const element=wrapperRef.current;if(!element)return;if(!('IntersectionObserver' in window)){setNear(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setNear(true);observer.disconnect();}},{rootMargin:'250px'});observer.observe(element);return()=>observer.disconnect();},[]);
  useEffect(()=>{
    if(!near||failed||!canvasRef.current)return;
    let cancelled=false, resize:ResizeObserver|undefined, map:CityLeafletMap|undefined, tileTimeout:ReturnType<typeof setTimeout>|undefined;
    setReady(false);
    void Promise.all([loadCityLeaflet(), import('../data/deliveryCityBoundaries.json')]).then(([L, boundaryData])=>{
      if(cancelled||!canvasRef.current)return;
      apiRef.current=L;setBoundaries(boundaryData.default);
      map=L.map(canvasRef.current,{zoomControl:false,scrollWheelZoom:false,dragging:false,touchZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,minZoom:4,maxZoom:8,attributionControl:true,fadeAnimation:false,zoomAnimation:false,markerZoomAnimation:false,zoomSnap:0.25});mapRef.current=map;
      map.fitBounds([[20.6,38.3],[27.5,51.5]],{padding:[24,35],animate:false});
      const tiles=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © <a href="https://www.esri.com/">Esri</a> · <a href="https://www.openstreetmap.org/copyright">© OSM</a> · <a href="https://www.geoboundaries.org/">geoBoundaries</a>'});
      let loaded=false, errors=0;
      tiles.on('tileload',()=>{if(cancelled)return;loaded=true;clearTimeout(tileTimeout);setReady(true);});
      tiles.on('tileerror',()=>{if(!cancelled&&!loaded&&++errors>=4)setFailed(true);});
      tileTimeout=setTimeout(()=>{if(!cancelled&&!loaded)setFailed(true);},12000);
      tiles.addTo(map);
      if(typeof ResizeObserver!=='undefined'){resize=new ResizeObserver(()=>{if(cancelled||!map)return;map.invalidateSize();map.fitBounds([[20.6,38.3],[27.5,51.5]],{padding:[24,35],animate:false});});resize.observe(canvasRef.current);}
    }).catch(()=>{if(!cancelled)setFailed(true);});
    return()=>{cancelled=true;clearTimeout(tileTimeout);resize?.disconnect();map?.remove();mapRef.current=null;apiRef.current=null;};
  },[near,failed,generation]);
  useEffect(()=>{const L=apiRef.current,map=mapRef.current;if(!ready||!L||!map)return;const layer=L.layerGroup().addTo(map);
    const boundaryLayer=boundaries ? L.geoJSON(boundaries,{
      style:(feature:BoundaryFeature)=>{const id=feature.properties?.cityId;const city=DELIVERY_MAP_CITIES.find(entry=>entry.id===id);const selected=id===selectedCity;return {color:id?CITY_MAP_COLORS[id]:'#b5842c',weight:selected?3:1.5,fillColor:id?CITY_MAP_COLORS[id]:'#b5842c',fillOpacity:city?.active?(selected?0.27:0.12):0.07,dashArray:city?.active?undefined:'5 5'};},
      onEachFeature:(feature:BoundaryFeature,polygon:BoundaryLayer)=>{const city=DELIVERY_MAP_CITIES.find(entry=>entry.id===feature.properties?.cityId);if(!city)return;polygon.bindTooltip(`${isRTL?city.ar:city.en} · ${city.active?(isRTL?'اختيار المدينة':'Choose city'):(isRTL?'قريبًا':'Coming soon')}`,{direction:'auto',sticky:true});if(city.active)polygon.on('click',()=>selectRef.current(city.id));polygon.on('add',()=>{const element=polygon.getElement();if(!element)return;element.style.cursor=city.active?'pointer':'default';element.setAttribute('aria-label',`${isRTL?city.ar:city.en} — ${isRTL?'حدود إدارية توضيحية':'Illustrative administrative boundary'}`);if(city.active){element.setAttribute('tabindex','0');element.setAttribute('role','button');element.setAttribute('aria-pressed',String(selectedCity===city.id));element.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectRef.current(city.id);}});}});}
    }).addTo(map):null;
    const offsets:Record<string,[number,number]>={riyadh:[-112,-18],dammam:[18,-48],'al-ahsa':[18,12],jeddah:[-64,4],makkah:[8,34],madinah:[-68,-60]};
    const labelNodes:Array<{element:HTMLElement;lat:number;lon:number;x:number;y:number}>=[];
    DELIVERY_MAP_CITIES.forEach(city=>{const selected=selectedCity===city.id,[x,y]=offsets[city.id];const label=isRTL?city.ar:city.en;
      const marker=L.marker([city.lat,city.lon],{keyboard:city.active,title:`${label} — ${city.active?(isRTL?'اختيار المدينة':'Choose city'):(isRTL?'قريبًا':'Coming soon')}`,alt:label,riseOnHover:true,icon:L.divIcon({className:'riq-delivery-marker',iconSize:[20,20],iconAnchor:[10,10],html:`<span style="--city-color:${CITY_MAP_COLORS[city.id]}" class="riq-map-dot ${selected?'selected':''} ${city.active?'':'future'}">${selected?'✓':''}</span><span class="riq-map-city ${selected?'selected':''} ${city.active?'':'future'}" style="left:${x}px;top:${y}px;--city-color:${CITY_MAP_COLORS[city.id]}">${label}${city.active?'':` <small>${isRTL?'قريبًا':'Soon'}</small>`}</span>`})});
      marker.on('click',()=>{if(city.active)selectRef.current(city.id);});marker.addTo(layer);
      const element=marker.getElement();if(element){labelNodes.push({element,lat:city.lat,lon:city.lon,x,y});element.setAttribute('role',city.active?'button':'img');element.setAttribute('aria-label',`${label} — ${city.active?(isRTL?'اختيار المدينة':'Choose city'):(isRTL?'قريبًا':'Coming soon')}`);if(city.active){element.setAttribute('aria-pressed',String(selected));element.addEventListener('keydown',event=>{if(event.key===' '){event.preventDefault();selectRef.current(city.id);}});}else element.setAttribute('tabindex','-1');}
    });
    const keepLabelsInside=()=>{const width=map.getSize().x;labelNodes.forEach(({element,lat,lon,x})=>{const label=element.querySelector<HTMLElement>('.riq-map-city');if(!label)return;const labelWidth=label.getBoundingClientRect().width;const point=map.latLngToContainerPoint([lat,lon]);const left=Math.max(20-point.x,Math.min(x,width-labelWidth-point.x));label.style.left=`${left}px`;});};
    keepLabelsInside();map.on('moveend',keepLabelsInside);map.on('zoomend',keepLabelsInside);
    return()=>{map.off('moveend',keepLabelsInside);map.off('zoomend',keepLabelsInside);layer.remove();boundaryLayer?.remove();};
  },[ready,selectedCity,isRTL,generation,boundaries]);
  return <div ref={wrapperRef} className="relative isolate z-0">
    <style>{`.riq-delivery-map .leaflet-container{font-family:inherit}.riq-delivery-map .leaflet-tile{max-width:none!important;max-height:none!important}.riq-delivery-map .leaflet-tile-loaded{opacity:1!important;visibility:visible!important}.riq-delivery-map .leaflet-control-zoom a{width:36px;height:36px;line-height:36px;font-size:22px}.riq-delivery-map .leaflet-control-attribution{font-size:9px;max-width:100%;background:rgba(255,255,255,.85)}.riq-delivery-marker{background:none;border:0}.riq-map-dot{position:absolute;inset:2px;border:3px solid white;box-shadow:0 1px 8px #153b6650;border-radius:50%;background:var(--city-color,#0b70ac);color:white;display:grid;place-items:center;font-size:11px;font-weight:900}.riq-map-dot.selected{box-shadow:0 0 0 5px #0b70ac28,0 2px 8px #153b6650}.riq-map-dot.future{background:#fff3ce;border:2px dashed #a66d17}.riq-map-city{position:absolute;white-space:nowrap;border:1px solid #c7def1;border-radius:8px;background:#fff;padding:8px 12px;font-size:15px;line-height:20px;font-weight:800;color:#153b66;box-shadow:0 3px 12px #153b661a;direction:${isRTL?'rtl':'ltr'}}.riq-map-city.selected{background:var(--city-color,#0b70ac);color:white;border-color:var(--city-color,#0b70ac)}.riq-map-city.future{font-size:11px;padding:3px 5px;color:#82580e;background:#fff9e7;border-color:#dbc798;line-height:16px}.riq-map-city small{font-size:9px}.riq-delivery-marker:focus-visible .riq-map-city{outline:3px solid #153b66;outline-offset:3px}`}</style>
    <div className="riq-delivery-map relative h-[340px] overflow-hidden rounded-xl bg-[#e6f1fb] sm:h-[390px] lg:h-[420px]">
      {!ready&&<div className="absolute inset-0"><SaudiCityDiagram selectedCity={selectedCity} onSelect={onSelect} isRTL={isRTL}/></div>}
      {!failed&&<div ref={canvasRef} dir="ltr" aria-label={isRTL?'خريطة تضاريس مدن التوصيل':'Delivery cities topographic map'} className="absolute inset-0" style={{touchAction:'pan-y',opacity:ready?1:0,pointerEvents:ready?'auto':'none'}}/>}
    </div>
    {failed&&<button type="button" onClick={()=>{setFailed(false);setGeneration(value=>value+1);}} className="min-h-[44px] px-1 text-xs font-bold text-[#153b66] underline">{isRTL?'إعادة تحميل الخريطة':'Retry map'}</button>}
    {ready&&<details className="px-1 text-[10px] leading-5 text-slate-500"><summary className="cursor-pointer py-1">{isRTL?'مصادر الخريطة':'Map sources'}</summary><p>{isRTL?'حدود المحافظات توضيحية؛ التوصيل حسب عنوانك.':'Administrative boundaries are illustrative; delivery depends on your address.'}</p><p><a href="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer" target="_blank" rel="noreferrer" title="Sources: Esri, HERE, Garmin, Intermap, increment P Corp., GEBCO, USGS, FAO, NPS, NRCAN, GeoBase, IGN, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), © OpenStreetMap contributors, GIS User Community" className="underline">Esri World Topographic Map</a> · <a href="https://www.geoboundaries.org/" target="_blank" rel="noreferrer" className="underline">geoBoundaries (CC BY-SA 2.0)</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap (ODbL)</a></p></details>}
  </div>;
}
