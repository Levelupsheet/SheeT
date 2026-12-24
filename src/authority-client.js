// Verified flights: the server runs the simulation. No scores, hit claims, loot,
// RNG, elapsed time or coordinates are sent: only steering, fire and extract.
import {motionFrame,createShipMotion} from './render-motion.js';
import {cloudGuest,rewardFlightsEnabled} from './shipSelector.js';
import {TERMINAL,RULES_VERSION} from './abyss-simulation.js';

export const authorityPreviewAllowed=()=>rewardFlightsEnabled();
export async function send(input){
 // Older Safari has no AbortSignal.timeout; build the same deadline by hand.
 const limit=input.action==='claim'?6500:['input','wing'].includes(input.action)?850:5000,abort=new AbortController(),timer=setTimeout(()=>abort.abort(),limit);
 let res;try{res=await fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:abort.signal});
 if(!res.ok){const error=new Error('Flight server unavailable ('+res.status+')');error.status=res.status;try{error.reason=(await res.json()).reason;}catch{}throw error;}
 return await res.json();}finally{clearTimeout(timer);}
}
function requestId(){
 if(crypto.randomUUID)return crypto.randomUUID();
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;
 const h=[...b].map(v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
export function shipSprite(ship){return '/Sprites/playerShip'+ship.shipNum+'_'+ship.color+(ship.shipNum===1&&ship.color==='green'?'.jpg':'.png');}

// Starts a server run and keeps it fed with input. frame() returns a smoothed
// presentation of the latest verified snapshot; the snapshot itself is never altered.
export async function createVerifiedSession(input,{onTerminal,onLost,fresh,joined}){
 if(!authorityPreviewAllowed()&&!cloudGuest())throw Error('Verified flights unavailable');
 let wingExtract=false,forward=false;
 const move=()=>{const v=input(true);if(forward){v.use="continue";forward=false;}return v;};
 let state=joined??await send({action:'start',requestId:requestId(),...(fresh?{fresh:true}:{})}),sequence=state.sequence,done=false,timer=0;
 if(state.version!==RULES_VERSION){
  // The flight server is on different rules (mid-update). Release its run and
  // return to the hangar.
  void send({action:'abandon',runId:state.runId}).catch(()=>{});
  const error=Error('Flight server rules differ');error.code='rules';throw error;
 }
 if(!state.ship||state.status!=='active')throw Error('No active confirmed ship');
 let received=performance.now(),sample=motionFrame(state,state),shipMotion=createShipMotion(state.player,received);
 function abandon(){
  if(state.status!=='active')return;
  const body=JSON.stringify({action:'abandon',runId:state.runId});
  try{if(navigator.sendBeacon?.('/api/sheet/authority',new Blob([body],{type:'application/json'})))return;}catch{}
  void fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
 }
 async function poll(){
  if(done)return;const sentAt=performance.now();const payload={action:'input',runId:state.runId,sequence:sequence+1,input:input(true)};
  if(forward){payload.input.use="continue";forward=false;}
  if(state.coop)payload.action='wing';
  if(wingExtract)payload.input.extract=true;
  try{
   // Retry only a transient failure, with the exact sequence and input.
   // A five-second fetch timeout used to outlive the two-second lease.
   let next,lastAttempt;
   for(let retry=0; ; retry++){
    try{lastAttempt=performance.now();next=await send(payload);break;}
    catch(e){
     if(done)return;
     if(retry>=(state.coop?13:2)||performance.now()-sentAt>(state.coop?3850:1150)||e.status<500&&e.status!==429)throw e;
     await new Promise(r=>setTimeout(r,e.status===429?55:Math.min(440,35*2**retry)));
     if(done)return;
    }
   }
   if(done)return;
   if(next.runId!==state.runId||next.sequence!==payload.sequence&&next.status==='active')throw Error('Stale flight response');
   accept(next);
   if(done)return;
   timer=setTimeout(poll,Math.max(8,75-(performance.now()-lastAttempt)));
  }catch{if(!done){done=true;onLost(state);}}
 }
 function accept(next){
   if(done)return;const arrived=performance.now();
   sample=motionFrame(state,next,arrived-received,sample(arrived-received));received=arrived;state={...next,ship:state.ship};sequence=state.sequence;shipMotion.accept(state.player,arrived);
   if(TERMINAL.includes(state.status)||state.status==='abandoned'){done=true;onTerminal(state);return;}
 }
 let worker=null,sent=Infinity;
 function push(now,initial=false){
  if(!worker||done||!initial&&now-sent<16)return;
  const value=move();if(wingExtract)value.extract=true;
  worker.postMessage({input:value,...(initial?{runId:state.runId,action:state.coop?'wing':'input',sequence}:{})});
  sent=now;
 }
 function fallback(){worker?.terminate();worker=null;if(!done)timer=setTimeout(poll,0);}
 try{
  worker=new Worker(new URL('./pilot.worker.js',import.meta.url),{type:'module'});
  let running=false;
  timer=setTimeout(fallback,450);
  worker.onerror=()=>{
   if(!worker||done)return;
   clearTimeout(timer);
   if(!running)fallback();else{done=true;onLost(state);}
  };
  worker.onmessage=({data})=>{
   if(!worker||done)return;
   if(data.ready){clearTimeout(timer);running=true;push(performance.now(),true);return;}
   if(data.lost){done=true;onLost(state);return;}
   accept(data.state);
   if(!done)worker.postMessage({ack:true});
  };
 }catch{fallback();}
 return {
  mode:'verified',loaner:state.loaner,ship:state.ship,image:shipSprite(state.ship),
  extractForWing(){wingExtract=true;},
  get state(){return state;},
  frame(now){
   push(now);
   const visual=sample(now-received),pilot=shipMotion.step(input(),now);
   return {...visual,player:{...state.player,x:pilot.x,y:pilot.y}};
  },
  async claim(){
   const next=await send({action:'claim',runId:state.runId});
   return next.reward;
  },
  proceed(){if(!state.coop||state.touring)forward=true;},
  suspend(){done=true;worker?.terminate();worker=null;clearTimeout(timer);},
  // Ask the server to keep this run where it is and stop feeding it. Sent as a beacon:
  // the page may already be on its way to the background.
  hold(){
   const live=!done&&state.status==='active';
   done=true;worker?.terminate();worker=null;clearTimeout(timer);
   if(!live)return;
   const body=JSON.stringify({action:'hold',runId:state.runId});
   try{if(navigator.sendBeacon?.('/api/sheet/authority',new Blob([body],{type:'application/json'})))return;}catch{}
   void fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
  },
  // Give up a run whose feed is already stopped (a pause the pilot did not come back from).
  leave(){done=true;worker?.terminate();worker=null;clearTimeout(timer);abandon();},
  stop(){const sendLeave=!done;done=true;worker?.terminate();worker=null;clearTimeout(timer);if(sendLeave)abandon();}
 };
}
