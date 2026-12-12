// Local guest flight: the shared simulation stepped in the browser at a fixed 60 Hz.
// Nothing here is sent anywhere; scores stay on this device.
import {createSimulation,stepSimulation,publicState,TICK_HZ} from './abyss-simulation.js';
const STEP=1000/TICK_HZ;
export function localSession(ship,input,seed=(globalThis.crypto.getRandomValues(new Uint32Array(1))[0]>>>0)||1){
 const sim=createSimulation(seed,ship.color);
 let acc=0,last=0,prev=publicState(sim),next=prev;
 // Render one step behind and blend, so motion stays smooth at any refresh rate.
 function blend(a,b,k){
  if(k>=.999||a.tick===b.tick)return b;
  const out={...b},lerp=(p,q)=>({...q,x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k});
  for(const key of ['enemies','bullets','missiles','enemyBullets','shards','powerups']){
   const before=new Map(a[key].map(e=>[e.id,e]));
   out[key]=b[key].map(e=>{const p=before.get(e.id);return p?lerp(p,e):e;});
  }
  out.player=lerp(a.player,b.player);
  if(a.boss&&b.boss)out.boss=lerp(a.boss,b.boss);
  return out;
 }
 return {
  mode:'local',image:ship.image,sim,
  get state(){return next;},
  frame(now,paused){
   if(!last)last=now;
   const dt=Math.min(now-last,100);last=now;
   if(paused)return blend(prev,next,1);
   acc+=dt;let steps=0;
   while(acc>=STEP&&steps<6&&sim.status==='active'){stepSimulation(sim,input());acc-=STEP;steps++;prev=next;next=publicState(sim);}
   if(steps===6)acc=0;
   return sim.status==='active'?blend(prev,next,acc/STEP):next;
  },
  stop(){}
 };
}

