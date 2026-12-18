import { getSupabaseClient } from '../lib/supabase';
import { announceFulfillmentRevision } from '../lib/fulfillmentRevision';
import { isCurrentUserProductAdmin } from './productAdmin';
import { classifyOrderMarket } from '../lib/orderMarketEligibility';

export type FulfillmentStatus = 'unknown' | 'pending' | 'delivered' | 'cancelled';
export const fulfillmentLabels: Record<FulfillmentStatus, string> = { unknown: 'لم تُحدد', pending: 'قيد التنفيذ', delivered: 'تم التسليم', cancelled: 'ملغي' };
export function normalizeFulfillmentStatus(value: unknown): FulfillmentStatus {
  return value === 'pending' || value === 'delivered' || value === 'cancelled' ? value : 'unknown';
}
export function isMissingFulfillmentStore(error: { code?: string; message?: string } | null) {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'));
}
export async function loadOrderFulfillment() {
  const client = getSupabaseClient();
  const statuses = new Map<string, FulfillmentStatus>();
  for (let start = 0; ; start += 1000) {
    const { data, error } = await client.from('order_fulfillment').select('order_id,status').order('order_id').range(start, start + 999);
    if (isMissingFulfillmentStore(error)) return { configured: false, statuses };
    if (error) throw error;
    for (const row of data ?? []) statuses.set(row.order_id, normalizeFulfillmentStatus(row.status));
    if (!data || data.length < 1000) break;
  }
  return { configured: true, statuses };
}
export async function recordOrderFulfillment(email: string | null | undefined, orderId: string, status: FulfillmentStatus) {
  if (!orderId || normalizeFulfillmentStatus(status) === 'unknown') throw new Error('اختر حالة تنفيذ صالحة.');
  if (!await isCurrentUserProductAdmin(email)) throw new Error('هذا الحساب غير مخول بتغيير تنفيذ الطلب.');
  const { error } = await getSupabaseClient().from('order_fulfillment').upsert({ order_id: orderId, status }, { onConflict: 'order_id' });
  if (error) throw error;
  announceFulfillmentRevision();
}
export type FulfillmentBatchPlan={kind:'deliver_saudi'|'archive_egypt';rows:Array<{orderId:string;previous:FulfillmentStatus}>};
export async function prepareFulfillmentBatch(email:string|null|undefined,kind:FulfillmentBatchPlan['kind']):Promise<FulfillmentBatchPlan>{
  if(!await isCurrentUserProductAdmin(email))throw new Error('هذا الحساب غير مخول بتغيير تنفيذ الطلبات.');
  const fulfillment=await loadOrderFulfillment();if(!fulfillment.configured)throw new Error('تخزين حالات التنفيذ غير مفعّل.');
  const rows:FulfillmentBatchPlan['rows']=[];
  for(let start=0;;start+=1000){const {data,error}=await getSupabaseClient().from('orders').select('id,customer_address,customer_lat,customer_lng').order('id').range(start,start+999);if(error)throw error;
    for(const row of data??[]){const previous=fulfillment.statuses.get(row.id)??'unknown';const market=classifyOrderMarket({customerAddress:row.customer_address,customerLat:row.customer_lat===null?null:Number(row.customer_lat),customerLng:row.customer_lng===null?null:Number(row.customer_lng)});if((kind==='deliver_saudi'&&market==='saudi'&&previous!=='cancelled'&&previous!=='delivered')||(kind==='archive_egypt'&&market==='egypt'&&previous!=='cancelled'))rows.push({orderId:row.id,previous});}
    if(!data||data.length<1000)break;
  }
  return {kind,rows};
}
export async function recordFulfillmentBatch(email:string|null|undefined,plan:FulfillmentBatchPlan){
  const fresh=await prepareFulfillmentBatch(email,plan.kind);
  const approved=new Set(plan.rows.map(row=>row.orderId));
  const rows=fresh.rows.filter(row=>approved.has(row.orderId)).map(row=>({order_id:row.orderId,status:plan.kind==='deliver_saudi'?'delivered':'cancelled'}));
  if(!rows.length)return 0;
  const client=getSupabaseClient();
  const {error}=await client.from('order_fulfillment').upsert(rows,{onConflict:'order_id',ignoreDuplicates:plan.kind==='deliver_saudi'});if(error)throw error;
  if(plan.kind==='deliver_saudi'){const {error:updateError}=await client.from('order_fulfillment').update({status:'delivered'}).in('order_id',rows.map(row=>row.order_id)).neq('status','cancelled');if(updateError)throw updateError;}
  const verified=await loadOrderFulfillment();
  announceFulfillmentRevision();
  return rows.filter(row=>verified.statuses.get(row.order_id)===row.status).length;
}
