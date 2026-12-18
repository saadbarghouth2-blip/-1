import outline from '../data/saudiOutline.json';
import egyptOutline from '../data/egyptOutline.json';
type MarketOrder = { customerAddress?: string | null; customerLat?: number | null; customerLng?: number | null; fulfillmentStatus?: string };
export type OrderMarket = 'saudi' | 'egypt' | 'review';
function insideRing(lat:number,lng:number,ring:number[][]){
  if(!Number.isFinite(lat)||!Number.isFinite(lng))return false;
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [xi,yi]=ring[i],[xj,yj]=ring[j];
    if(((yi>lat)!==(yj>lat))&&(lng<(xj-xi)*(lat-yi)/(yj-yi)+xi))inside=!inside;
  }
  return inside;
}
export function isInsideSaudiOutline(lat:number,lng:number){return insideRing(lat,lng,outline.coordinates[0]);}
export function classifyOrderMarket(order: MarketOrder): OrderMarket {
  const address=(order.customerAddress??'').normalize('NFKC').toLowerCase();
  const lat=order.customerLat,lng=order.customerLng;
  const hasCoordinates=typeof lat==='number'&&typeof lng==='number'&&Number.isFinite(lat)&&Number.isFinite(lng)&&!(lat===0&&lng===0);
  if(hasCoordinates&&insideRing(lat,lng,egyptOutline.coordinates[0]))return 'egypt';
  const egyptCountry=/(?:^|[،,\n-])\s*(?:مصر|جمهورية مصر العربية|egypt)\s*$/.test(address)||address.trim()==='egypt'||address.trim()==='مصر';
  if(egyptCountry)return 'egypt';
  if(typeof lat==='number'&&typeof lng==='number'&&isInsideSaudiOutline(lat,lng))return 'saudi';
  if(hasCoordinates)return 'review';
  if(/القاهرة|الجيزة|\bcairo\b|\bgiza\b/.test(address))return 'review';
  if(/السعودية|السعوديه|الرياض|الدمام|الأحساء|الاحساء|الهفوف|جدة|جده|مكة|المدينة المنورة|\bsaudi\b|\briyadh\b|\bdammam\b|\bahsa\b|\bjeddah\b/.test(address))return 'saudi';
  return 'review';
}
export function isSaudiAnalyticsOrder(order: MarketOrder) {return classifyOrderMarket(order)==='saudi'&&order.fulfillmentStatus!=='cancelled';}
export function orderExclusionLabel(order: MarketOrder) {
  const market=classifyOrderMarket(order);
  if(market==='egypt')return 'خارج السوق السعودي — مستبعد من التقارير';
  if(order.fulfillmentStatus==='cancelled')return 'طلب ملغي — مستبعد من التقارير';
  if(market==='review')return 'الدولة تحتاج مراجعة — مستبعد لحين التحقق';
  return '';
}
