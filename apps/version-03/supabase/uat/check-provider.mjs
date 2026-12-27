import fs from 'node:fs/promises';
const env=Object.fromEntries((await fs.readFile('.env.ngenius.local','utf8')).trim().split(/\r?\n/).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1)];}));
if(env.NGENIUS_ENVIRONMENT!=='sandbox')throw Error('Sandbox only');
const base='https://api-gateway.sandbox.ksa.ngenius-payments.com';
const t=await fetch(base+'/identity/auth/access-token',{method:'POST',headers:{Accept:'application/vnd.ni-identity.v1+json','Content-Type':'application/vnd.ni-identity.v1+json',Authorization:'Basic '+env.NGENIUS_API_KEY},body:JSON.stringify({grant_type:'client_credentials',realm:'NIARABIA'})});
const token=await t.json();if(!token.access_token)throw Error('Provider login failed '+t.status);
const r=await fetch(base+'/transactions/outlets/'+env.NGENIUS_OUTLET_REFERENCE+'/orders/4058079e-b3dc-4a4d-8577-a90ecfe54d06',{headers:{Authorization:'Bearer '+token.access_token,Accept:'application/vnd.ni-payment.v2+json'}});
const d=await r.json();console.log({status:r.status,reference:d.reference,outletId:d.outletId,action:d.action,amount:d.amount,payments:d._embedded?.payment?.map(p=>({state:p.state,amount:p.amount})),errors:d.errors});
await fs.writeFile('private/provider-uat-result.json',JSON.stringify(d,null,2));
