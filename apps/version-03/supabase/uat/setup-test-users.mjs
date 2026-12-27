import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const file=new URL('../../private/uat-project.json',import.meta.url);
const config=JSON.parse(await fs.readFile(file,'utf8'));
if(config.projectRef!=='mahxdvpqooetxendgemq'||config.url!=='https://your-project.supabase.co'||config.projectName!=='riq-payments-sandbox')throw Error('Isolated test project guard failed');
async function request(path,options={}){
 const response=await fetch(config.url+path,{...options,headers:{apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(15000)});
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw Error('Test backend request failed '+response.status+' '+(data?.msg||data?.message||data?.error_code||''));
 return data;
}
const marker=await request('/rest/v1/riq_test_environment?select=name');
if(marker.length!==1||marker[0].name!=='RIQ_SANDBOX_ONLY')throw Error('Missing isolated environment marker');
config.users??={};
for(const role of ['owner','other']){
 if(config.users[role])continue;
 const password=randomBytes(30).toString('base64url');
 const email=`riq-uat-${role}@example.invalid`;
 const user=await request('/auth/v1/admin/users',{method:'POST',body:JSON.stringify({email,password,email_confirm:true,user_metadata:{full_name:'RIQ synthetic UAT '+role,riq_test_only:true}})});
 config.users[role]={id:user.id,email,password};
 await fs.writeFile(file,JSON.stringify(config,null,2));
}
console.log(JSON.stringify({project:config.projectRef,testUsers:Object.keys(config.users),productionAccess:false,emailsSent:false}));
