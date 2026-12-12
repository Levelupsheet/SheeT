// Verified flights: the server runs the simulation. No scores, hit claims, loot,
// RNG, elapsed time or coordinates are sent: only steering, fire and extract.
import {motionFrame,createShipMotion} from './render-motion.js';
import {rewardFlightsEnabled} from './shipSelector.js';
import {TERMINAL} from './abyss-simulation.js';

export const authorityPreviewAllowed=()=>rewardFlightsEnabled()||(location.hostname==='abyss-staging.sheethole.net'&&new URLSearchParams(location.search).get('authoritative')==='1');
export async function send(input){
 const res=await fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(input.action==='claim'?6500:5000)});
 if(!res.ok){const error=new Error('Flight server unavailable ('+res.status+')');error.status=res.status;throw error;}
 return res.json();
}
export function shipSprite(ship){return '/Sprites/playerShip'+ship.shipNum+'_'+ship.color+(ship.shipNum===1&&ship.color==='green'?'.jpg':'.png');}

// Starts a server run and keeps it fed with input. frame() returns a smoothed
// presentation of the latest verified snapshot; the snapshot itself is never altered.
export async function createVerifiedSession(input,{onTerminal,onLost}){
 if(!authorityPreviewAllowed())throw Error('Verified flights unavailable');
 let state=await send({action:'start',requestId:crypto.randomUUID()}),sequence=state.sequence,done=false,timer=0;
 if(!state.ship||state.status!=='active')throw Error('No active confirmed ship');
 let received=performance.now(),sample=motionFrame(state,state),shipMotion=createShipMotion(state.player,received);
 function abandon(){
  if(state.status!=='active')return;
  const body=JSON.stringify({action:'abandon',runId:state.runId});
  try{if(navigator.sendBeacon?.('/api/sheet/authority',new Blob([body],{type:'application/json'})))return;}catch{}
  void fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
 }
 async function poll(){
  if(done)return;const sentAt=performance.now();const payload={action:'input',runId:state.runId,sequence:sequence+1,input:input()};
  try{
   let next;try{next=await send(payload);}catch(e){if(e.status===429)await new Promise(r=>setTimeout(r,80));next=await send(payload);}
   if(done)return;const arrived=performance.now();
   sample=motionFrame(state,next,arrived-received,sample(arrived-received));received=arrived;state={...next,ship:state.ship};sequence=state.sequence;shipMotion.accept(state.player,arrived);
   if(TERMINAL.includes(state.status)||state.status==='abandoned'){done=true;onTerminal(state);return;}
   timer=setTimeout(poll,Math.max(0,75-(performance.now()-sentAt)));
  }catch{if(!done){done=true;onLost(state);}}
 }
 timer=setTimeout(poll,0);
 return {
  mode:'verified',ship:state.ship,image:shipSprite(state.ship),
  get state(){return state;},
  frame(now){
   const visual=sample(now-received),pilot=shipMotion.step(input(),now);
   return {...visual,player:{...state.player,x:pilot.x,y:pilot.y}};
  },
  async claim(){
   const next=await send({action:'claim',runId:state.runId});
   return next.reward;
  },
  stop(){done=true;clearTimeout(timer);abandon();}
 };
}
