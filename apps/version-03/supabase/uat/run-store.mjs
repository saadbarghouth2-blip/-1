import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
const config=JSON.parse(await fs.readFile(new URL('../../private/uat-project.json',import.meta.url),'utf8'));
if(config.projectRef!=='mahxdvpqooetxendgemq'||config.url!=='https://your-project.supabase.co')throw Error('Refusing a non-test backend');
const child=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5188','--strictPort'],{stdio:'inherit',cwd:new URL('../../',import.meta.url),env:{...process.env,VITE_RIQ_UAT:'true',VITE_SUPABASE_URL:config.url,VITE_SUPABASE_ANON_KEY:config.anonKey,VITE_NGENIUS_PAYMENTS_ENABLED:'true',VITE_MAINTENANCE_MODE:'false',VITE_SITE_URL:'http://127.0.0.1:5188',VITE_EMAILJS_SERVICE_ID:'UAT_DISABLED',VITE_EMAILJS_TEMPLATE_ID:'UAT_DISABLED',VITE_EMAILJS_PUBLIC_KEY:'UAT_DISABLED',VITE_MOYASAR_PUBLIC_KEY:''}});
child.on('exit',code=>process.exit(code??1));
