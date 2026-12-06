// Practice scores are never verified, ranked, or exchanged for SheeT Points.
let active=null, finishing=null, heartbeatTimer=null;
let accountPractice=false,sessionBest=0,runLabel=null;
export function practiceLabel(){return accountPractice?'Practice best':'Guest high score';}
async function action(payload){
 const response=await fetch('/api/sheet/practice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:payload.action==='finish',signal:AbortSignal.timeout(payload.action==='start'?2500:6000)});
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
 stopHeartbeat();accountPractice=signedIn;active=null;finishing=null;runLabel=null;sessionBest=0;
 if(!signedIn){
  try{sessionBest=Number(localStorage.getItem('highScore'))||0;return sessionBest;}catch{return 0;}
 }
 try{
  const payload={action:'start',requestId:crypto.randomUUID()};
  let data;try{data=await action(payload);}catch{data=await action(payload);}
  if(data.status!=='active'||!data.runId)throw Error();
  active=data.runId;runLabel=data.runId;
  if(document.hidden){abandonPractice();return 0;}
  heartbeatTimer=setInterval(()=>{if(active&&!finishing&&!document.hidden)void action({action:'heartbeat',runId:active}).catch(()=>{});},10000);
  sessionBest=Number(data.practiceBest)||0;return sessionBest;
 }catch{
  return 0;
 }
}
export function finishPractice(score,level,outcome){
 stopHeartbeat();
 if(finishing)return finishing;
 const screen=document.getElementById('startScreen');
 document.body.classList.remove('playing');document.getElementById('flightControls').hidden=true;
 screen.style.display='flex';
 const title=outcome==='completed'?'Mission complete':outcome==='timeout'?'Time expired':'Mission ended';
 screen.innerHTML='<section class="run-results"><div class="run-kicker">SHEETY ABYSS · FLIGHT REPORT</div><h1>'+title+'</h1><div class="run-score-label">FINAL SCORE</div><strong class="run-score">'+Number(score)+'</strong><div class="run-metrics"><div><span>Level reached</span><b>'+Number(level)+'</b></div><div><span>'+practiceLabel()+'</span><b id="run-best">'+Math.max(sessionBest,Number(score))+'</b></div></div><div class="run-ledger"><span>Session ID</span><code id="run-id"></code><p id="run-save-status" role="status"></p><small id="run-rewards"></small></div><button data-restart>Return to hangar ↻</button></section>';
 screen.querySelector('#run-id').textContent=runLabel||(accountPractice?'Session unavailable':'Guest · local run');
 const status=screen.querySelector('#run-save-status'),rewards=screen.querySelector('#run-rewards'),restart=screen.querySelector('[data-restart]');
 rewards.textContent=accountPractice?'SheeT Points: not earned in practice mode':'Guest scores are stored on this device.';
 status.textContent=accountPractice?(active?'Saving practice score…':'Score not saved · account session unavailable'):'Guest run complete';
 if(!accountPractice||!active){finishing=Promise.resolve();return finishing;}
 const payload={action:'finish',runId:active,score,level,outcome};
 restart.disabled=true;
 finishing=(async()=>{
  try{
   let data;try{data=await action(payload);}catch{data=await action(payload);}
   if(data.status!=='finished'||data.reportedScore!==score)throw Error();
   screen.querySelector('#run-best').textContent=String(data.practiceBest);
   status.textContent='✓ Score saved to your account';
  }catch{status.textContent='Score not saved · connection or session expired.';}
  finally{active=null;restart.disabled=false;}
 })();
 return finishing;
}
