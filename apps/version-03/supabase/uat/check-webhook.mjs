import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const c=JSON.parse(await fs.readFile('private/uat-project.json','utf8'));
if(c.projectRef!=='mahxdvpqooetxendgemq'||c.url!=='https://your-project.supabase.co')throw Error('Wrong project');
const env=Object.fromEntries((await fs.readFile('.env.ngenius.local','utf8')).trim().split(/\r?\n/).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1)];}));
if(env.NGENIUS_ENVIRONMENT!=='sandbox')throw Error('Sandbox only');
const g=JSON.parse(await fs.readFile('private/provider-uat-result.json','utf8'));
assert.equal(g.reference,'4058079e-b3dc-4a4d-8577-a90ecfe54d06');
assert.equal(g.outletId,env.NGENIUS_OUTLET_REFERENCE);
assert.equal(g._embedded.payment[0].state,'PURCHASED');
const event={eventId:'riq-uat-MANUAL-SIMULATION-4058079e',eventName:'PURCHASED',outletId:g.outletId,order:{reference:g.reference,action:g.action,amount:g.amount,_embedded:{payment:g._embedded.payment.map(p=>({state:p.state,amount:p.amount}))}}};
const report=[];
for(let i=0;i<2;i++){
 const r=await fetch(c.url+'/functions/v1/ngenius-webhook',{method:'POST',headers:{'Content-Type':'application/json',[env.NGENIUS_WEBHOOK_HEADER_NAME]:env.NGENIUS_WEBHOOK_HEADER_VALUE},body:JSON.stringify(event)});
 const data=await r.json();console.log('MANUAL simulation',i+1,r.status,data);report.push({status:r.status,data});assert.equal(r.status,200);
}
const r=await fetch(c.url+'/rest/v1/payment_events?select=id,status,is_live&provider_event_id=eq.ngenius:sandbox:'+event.eventId,{headers:{apikey:c.serviceKey,Authorization:'Bearer '+c.serviceKey}});
const rows=await r.json();assert.equal(rows.length,1);assert.equal(rows[0].status,'paid');assert.equal(rows[0].is_live,false);
console.log('PASS duplicate simulated notification produced one Sandbox paid event');
await fs.writeFile('private/uat-webhook-simulation.json',JSON.stringify({source:'MANUAL_SIMULATION_NOT_PROVIDER_DELIVERY',checkedAt:new Date().toISOString(),project:c.projectRef,report,rows},null,2));
