// Keep the server clock independent of texture decoding and GPU stalls.
// At most one fetch and one unread snapshot. Never predict a reward or hit.
let command,held,received=0,unread=false,pending,queuedUse;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function flush(){
 if(unread||!pending)return;
 unread=true;postMessage(pending);pending=null;
}
self.onmessage=({data})=>{
 if(data.ack){unread=false;flush();return;}
 if(data.input){
  received=performance.now();
  const {use,...continuous}=data.input;
  if(use)queuedUse=use;
  held=continuous;
 }
 if(data.runId&&!command){
  command={runId:data.runId,sequence:data.sequence,action:data.action};
  setTimeout(()=>poll().catch(()=>postMessage({lost:true})),55);
 }
};
async function poll(){
 while(true){
  const start=performance.now();
  // Stale input must not keep steering or spending inventory while suspended.
  const input=start-received<250?{...held}:{dx:0,dy:0,fire:false};
  if(queuedUse&&start-received<250)input.use=queuedUse;
  queuedUse=null;
  const body=JSON.stringify({...command,sequence:command.sequence+1,input});
  let state,lastAttempt;
  for(let n=0; ; n++){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),800);
   try{
    lastAttempt=performance.now();
    const res=await fetch('/api/sheet/authority',{method:'POST',body,signal:controller.signal,headers:{'Content-Type':'application/json'}});
    if(!res.ok)throw Object.assign(Error('Flight unavailable'),{status:res.status});
    state=await res.json();break;
   }catch(e){
    const paired=command.action==='wing';
    if(n>=(paired?13:2)||performance.now()-start>(paired?3870:1050)||(e.status<500&&e.status!==429))throw e;
    await wait(e.status===429?55:Math.min(440,40*2**n));
   }finally{clearTimeout(timer);}
  }
  if(state.runId!==command.runId||state.status==='active'&&state.sequence!==command.sequence+1)throw Error('Sequence mismatch');
  command.sequence=state.sequence;
  pending={state,rtt:performance.now()-start};flush();
  if(state.status!=='active')return;
  await wait(Math.max(8,75-(performance.now()-lastAttempt)));
 }
}
postMessage({ready:true});
