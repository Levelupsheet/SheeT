// Local guest flight: the shared simulation stepped in the browser at a fixed 60 Hz.
// Nothing here is sent anywhere; scores stay on this device.
import {enableEncounters,createSimulation,stepSimulation,publicState,TICK_HZ} from './abyss-simulation.js';
import {seededStart,autopilot} from './test-pilot.js';
const STEP=1000/TICK_HZ;
const TEST=import.meta.env?.MODE==='test';
const lists=['enemies','bullets','missiles','enemyBullets','shards','powerups'];
export function localSession(ship,input,seed=(globalThis.crypto.getRandomValues(new Uint32Array(1))[0]>>>0)||1){
 const start=TEST?seededStart():null;
 const sim=start?createSimulation(start.seed,ship.color,start.stage,start.level,start.warps):createSimulation(seed,ship.color);
 if(TEST){globalThis.__sim=sim;input=autopilot(sim,input);}
 if(import.meta.env?.VITE_ABYSS_ENCOUNTERS==='1')enableEncounters(sim);
 let advance=false,warp=false,acc=0,last=0,prev=publicState(sim),next=prev;
 // Render one step behind and blend, so motion stays smooth at any refresh rate.
 function blend(a,b,k){
  if(k>=.999||a.tick===b.tick)return b;
  const out={...b},lerp=(p,q)=>({...q,x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k});
  for(const key of lists){
   // IDs increase in insertion order. Skip removed entities without per-frame maps.
   const before=a[key];let i=0;
   if(!before.length||!b[key].length)continue;
   out[key]=b[key].map(e=>{
    while(i<before.length&&before[i].id<e.id)i++;
    return before[i]?.id===e.id?lerp(before[i],e):e;
   });
  }
  out.player=lerp(a.player,b.player);
  if(a.boss&&b.boss)out.boss=lerp(a.boss,b.boss);
  return out;
 }
 return {
  mode:'local',image:ship.image,sim,proceed(){advance=true;},extractForWing(){warp=true;},
  get state(){return next;},
  resync(){prev=next=publicState(sim);last=acc=0;},
  frame(now,paused){
   if(!last)last=now;
   const dt=Math.min(now-last,100);last=now;
   if(paused)return blend(prev,next,1);
   acc+=dt;let steps=0;
   while(acc>=STEP&&steps<6&&sim.status==='active'){const command=input();
    if(advance)command.use='continue';
    if(warp)command.extract=true;
    advance=warp=false;stepSimulation(sim,command);acc-=STEP;steps++;
    // Only the last two steps can be presented. Never omit a simulation tick.
    if(acc<2*STEP||steps>=5||sim.status!=='active'){prev=next;next=publicState(sim);}}
   if(steps===6)acc=0;
   return sim.status==='active'?blend(prev,next,acc/STEP):next;
  },
  stop(){}
 };
}

