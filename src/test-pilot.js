// Test builds only (`vite build --mode test`). A seeded start and a scripted pilot, so a headless
// browser can play the same loop every time for the frame-time gate (tests/frame-gate.py).
// local-session.js reaches this behind `import.meta.env.MODE==='test'`, which the production
// build resolves to false, so none of it ships (tests/test-pilot.test.mjs checks the bundle).
//   ?qs=<stage>   start on that stage with a level 18 ship and three warps
//   ?seed=<n>     the simulation seed (default 123)
//   ?bot=1        fly: track the nearest target and fire; avoid the wormhole
//   ?race=1       with bot: fly into the wormhole when it opens
//   ?god=1        with bot: never lose the ship (the gate measures frames, not skill)
import {wormholeOpen,wormholeGate,gravityCore} from './abyss-simulation.js';
const query=()=>new URLSearchParams(globalThis.location?.search||'');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function seededStart(){
 const q=query(),stage=Number(q.get('qs'))||0;
 return stage>=1?{stage,seed:Number(q.get('seed'))||123,level:18,warps:3}:null;
}
export function autopilot(sim,input){
 const q=query();
 if(q.get('bot')!=='1')return input;
 const god=q.get('god')==='1',race=q.get('race')==='1';
 return ()=>{
  const c=input();
  if(globalThis.__manual)return c;
  if(god){sim.player.hp=sim.player.maxHP;sim.invincible=sim.tick+600;sim.remaining=Math.max(sim.remaining,3600);sim.ammo=sim.maxAmmo;}
  const wobble=sim.tick%2?3:-3;
  if(wormholeOpen(sim)){
   const w=wormholeGate(sim);
   return {...c,dx:0,dy:0,fire:true,target:race?{x:clamp(w.x+wobble,0,720),y:clamp(w.y,0,1280)}:{x:(w.x>360?150:570)+wobble,y:1000}};
  }
  const t=sim.boss||sim.enemies.find(e=>e.y<990),x=t?t.x+t.width/2:360+200*Math.sin(sim.tick/45),core=gravityCore(sim);
  return {...c,dx:0,dy:0,fire:true,target:{x:clamp(x+(core?wobble*5/3:0),0,720),y:core?380:sim.boss?.kind==='rift'?730:1090}};
 };
}
