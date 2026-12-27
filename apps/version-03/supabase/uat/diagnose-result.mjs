import fs from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
const c=JSON.parse(await fs.readFile('private/uat-project.json','utf8'));
if(c.projectRef!=='mahxdvpqooetxendgemq'||c.url!=='https://your-project.supabase.co')throw Error('Wrong project');
const client=createClient(c.url,c.serviceKey,{auth:{persistSession:false}});
const {data:order,error}=await client.from('orders').select('id, payment_reference, customer_name, customer_phone, customer_email, customer_address, final_total, subtotal, discount, delivery_fee, created_at').eq('payment_reference','9b2f9a21-af13-4062-8f52-89beb42b68a8').eq('user_id',c.users.owner.id).maybeSingle();
console.log('order',error?.message||'ok');
const started=await client.from('payment_events').select('provider_payment_id').eq('order_id',order.id).eq('provider','ngenius').eq('status','initiated').eq('is_live',false).order('created_at',{ascending:false}).limit(1).maybeSingle();
console.log('started',started.error?.message||'ok');
const items=await client.from('order_items').select('name, quantity, unit_price, line_total').eq('order_id',order.id);
console.log('items',items.error?.message||items.data);
const gateway=JSON.parse(await fs.readFile('private/provider-uat-result.json','utf8'));
const p=gateway._embedded?.payment;
console.log('providerVerified',gateway.outletId==='a151887e-2fe7-401d-b825-622f0598c57a'&&gateway.action==='PURCHASE'&&gateway.amount.value===100&&p?.length===1&&p[0].amount.value===100&&p[0].state==='PURCHASED');
// Read-only diagnostics; terminal result must be recorded by the deployed function.
