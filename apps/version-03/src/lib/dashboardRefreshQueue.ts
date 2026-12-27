export function createDashboardRefreshQueue(refresh:()=>Promise<void>,visible:()=>boolean){
  let active=true,running=false,pending=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const request=()=>{if(!active||!visible())return;clearTimeout(timer);timer=setTimeout(()=>void run(),200);};
  const run=async()=>{if(!active||!visible())return;if(running){pending=true;return;}running=true;try{await refresh();}catch{/* The authorized loader owns its error state. */}finally{running=false;if(pending&&active){pending=false;request();}}};
  return {request,dispose:()=>{active=false;pending=false;clearTimeout(timer);}};
}
