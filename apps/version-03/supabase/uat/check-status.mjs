import fs from 'node:fs/promises';
const c=JSON.parse(await fs.readFile('private/uat-project.json','utf8'));
if(c.projectRef!=='mahxdvpqooetxendgemq'||c.url!=='https://your-project.supabase.co')throw Error('Wrong project');
const login=await fetch(c.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:c.anonKey,'Content-Type':'application/json'},body:JSON.stringify({email:c.users.owner.email,password:c.users.owner.password})});
const session=await login.json();if(!session.access_token)throw Error('Login failed');
const r=await fetch(c.url+'/functions/v1/ngenius-payment-status',{method:'POST',headers:{apikey:c.anonKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({paymentReference:'9b2f9a21-af13-4062-8f52-89beb42b68a8'})});
console.log('Function',r.status,await r.text(),'date',r.headers.get('date'),'execution',r.headers.get('x-deno-execution-id'));
for(const table of ['orders','payment_events']){
 const res=await fetch(c.url+'/rest/v1/'+table+'?select=*',{headers:{apikey:c.serviceKey,Authorization:'Bearer '+c.serviceKey}});
 const rows=await res.json();console.log(table,JSON.stringify(rows));
}

