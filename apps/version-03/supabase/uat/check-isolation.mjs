import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const c=JSON.parse(await fs.readFile('private/uat-project.json','utf8'));
if(c.projectRef!=='mahxdvpqooetxendgemq'||c.url!=='https://your-project.supabase.co')throw Error('Wrong project');
const env=Object.fromEntries((await fs.readFile('.env.ngenius.local','utf8')).trim().split(/\r?\n/).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1)];}));
const results=[];
async function req(path,body,token,extra={}){const r=await fetch(c.url+path,{method:body===undefined?'GET':'POST',headers:{apikey:c.anonKey,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json().catch(()=>null)};}
async function test(name,run){await run();results.push(name);console.log('PASS',name);}
const sessions={};
for(const role of ['owner','other']){const r=await req('/auth/v1/token?grant_type=password',{email:c.users[role].email,password:c.users[role].password});assert.equal(r.status,200);sessions[role]=r.data.access_token;}
const reference='9b2f9a21-af13-4062-8f52-89beb42b68a8';
await test('unauthenticated create rejected',async()=>assert.equal((await req('/functions/v1/ngenius-create-payment',{paymentReference:reference})).status,401));
await test('unauthenticated status rejected',async()=>assert.equal((await req('/functions/v1/ngenius-payment-status',{paymentReference:reference})).status,401));
await test('other account cannot view invoice',async()=>assert.equal((await req('/functions/v1/ngenius-payment-status',{paymentReference:reference},sessions.other)).status,404));
await test('unapproved sandbox tester rejected',async()=>assert.equal((await req('/functions/v1/ngenius-create-payment',{paymentReference:reference},sessions.other)).status,403));
await test('RLS hides other account orders',async()=>assert.deepEqual((await req('/rest/v1/orders?select=id',undefined,sessions.other)).data,[]));
await test('webhook missing secret rejected',async()=>assert.equal((await req('/functions/v1/ngenius-webhook',{})).status,401));
await test('webhook wrong secret rejected',async()=>assert.equal((await req('/functions/v1/ngenius-webhook',{},null,{'X-Riq-Webhook-Token':'invalid'})).status,401));
await test('webhook wrong outlet rejected',async()=>assert.equal((await req('/functions/v1/ngenius-webhook',{outletId:'not-the-sandbox-outlet'},null,{[env.NGENIUS_WEBHOOK_HEADER_NAME]:env.NGENIUS_WEBHOOK_HEADER_VALUE})).status,401));
await test('verified paid invoice returned with exact server total',async()=>{
 const r=await req('/functions/v1/ngenius-payment-status',{paymentReference:reference},sessions.owner);
 assert.equal(r.status,200);assert.equal(r.data.status,'paid');assert.equal(r.data.environment,'sandbox');assert.equal(r.data.invoice.paymentStatus,'paid');assert.equal(r.data.invoice.total,1);assert.equal(r.data.invoice.items[0].lineTotal,1);assert.equal(r.data.diagnostic,undefined);
 await fs.writeFile('private/verified-uat-invoice.json',JSON.stringify(r.data,null,2));
});
await test('concurrent attempts cannot repay an already paid order',async()=>{
 const replies=await Promise.all([req('/functions/v1/ngenius-create-payment',{paymentReference:reference},sessions.owner),req('/functions/v1/ngenius-create-payment',{paymentReference:reference},sessions.owner)]);
 assert.deepEqual(replies.map(r=>r.status),[409,409]);
});
await test('repeated verification records exactly one provider-verified paid event',async()=>{
 const r=await req('/functions/v1/ngenius-payment-status',{paymentReference:reference},sessions.owner);assert.equal(r.status,200);
 const rows=await fetch(c.url+'/rest/v1/payment_events?select=id,status,is_live&provider_event_id=eq.ngenius:verified:sandbox:4058079e-b3dc-4a4d-8577-a90ecfe54d06:paid',{headers:{apikey:c.serviceKey,Authorization:'Bearer '+c.serviceKey}}).then(r=>r.json());
 assert.equal(rows.length,1);assert.equal(rows[0].is_live,false);
});
await fs.writeFile('private/uat-isolation-results.json',JSON.stringify({checkedAt:new Date().toISOString(),project:c.projectRef,results},null,2));
