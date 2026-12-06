// Practice scores are never verified, ranked, or exchanged for SheeT Points.
let active=null, finishing=null, heartbeatTimer=null;
let accountPractice=false;
export function practiceLabel(){return accountPractice?'Recent practice best (unverified)':'Guest high score';}
async function action(payload){
 const response=await fetch('/api/sheet/practice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:payload.action==='finish',signal:AbortSignal.timeout(6000)});
 if(!response.ok)throw Error('Practice history unavailable');
 const data=await response.json();
 if(data.verified!==false||data.rewardPoints!==0)throw Error('Unexpected practice response');
 return data;
}
function stopHeartbeat(){clearInterval(heartbeatTimer);heartbeatTimer=null;}
export function abandonPractice(){
 stopHeartbeat();
 if(!active||finishing)return;
 const body=JSON.stringify({action:'abandon',runId:active});active=null;
 try{if(navigator.sendBeacon?.('/api/sheet/practice',new Blob([body],{type:'application/json'})))return;}catch{}
 void fetch('/api/sheet/practice',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
}
export async function beginPractice(signedIn){
 stopHeartbeat();accountPractice=signedIn;active=null;finishing=null;
 if(!signedIn){
  try{return Number(localStorage.getItem('highScore'))||0;}catch{return 0;}
 }
 const payload={action:'start',requestId:crypto.randomUUID()};
 try{
  let data;try{data=await action(payload);}catch{data=await action(payload);}
  if(data.status!=='active'||!data.runId)throw Error();
  active=data.runId;
  if(document.hidden){abandonPractice();return 0;}
  heartbeatTimer=setInterval(()=>{if(active&&!finishing&&!document.hidden)void action({action:'heartbeat',runId:active}).catch(()=>{});},10000);
  return Number(data.practiceBest)||0;
 }catch{
  return 0;
 }
}
export function finishPractice(score,level,outcome){
 stopHeartbeat();
 if(!accountPractice)return Promise.resolve();
 if(finishing)return finishing;
 const screen=document.getElementById('startScreen');
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent=active?'Saving unverified practice result…':'Practice history unavailable. No score or points saved.';
 screen.append(status);
 if(!active)return Promise.resolve();
 const payload={action:'finish',runId:active,score,level,outcome};
 const restart=screen.querySelector('[data-restart]');if(restart)restart.disabled=true;
 finishing=(async()=>{
  try{
   let data;try{data=await action(payload);}catch{data=await action(payload);}
   if(data.status!=='finished')throw Error();
   status.textContent='Practice result saved to your account (unverified). No SheeT Points awarded.';
  }catch{status.textContent='Practice result could not be saved. No SheeT Points awarded.';}
  finally{active=null;if(restart)restart.disabled=false;}
 })();
 return finishing;
}
