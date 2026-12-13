// Presentation only. Never changes the authoritative state, inputs, hit tests or score.
import {WIDTH,HEIGHT,FLOOR} from './abyss-simulation.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const keys=['enemies','bullets','enemyBullets','powerups','shards','missiles'];
const identity=e=>[e.asset||'',e.kind||'',e.width,e.height].join('|');
export function motionFrame(previous,next,interval=100,displayed=previous){
 const duration=clamp(interval,55,250), ticks=Math.max(1,(next.tick||0)-(previous.tick||0));
 const tracks={},result={...next};
 const wing=next.wing&&motionFrame(previous.wing||next.wing,next.wing,interval,displayed.wing||previous.wing||next.wing);
 const from=displayed.player||previous.player;
 const start=from&&{x:from.x,y:from.y};
 if(start&&next.player)result.player={...next.player};
 for(const key of keys){
  const prior=previous[key]||[],used=new Set(),byId=new Map(prior.map((e,i)=>[e.id,i]).filter(([id])=>Number.isSafeInteger(id)));
  tracks[key]=(next[key]||[]).map(item=>{
   let best=-1,dist=Infinity;
   if(Number.isSafeInteger(item.id)){
    const oldIndex=byId.get(item.id),shown=oldIndex===undefined?item:displayed[key]?.[oldIndex]||item;
    const vx=(item.vx||0)*.06,vy=(item.vy||0)*.06;
    return {item,from:{x:shown.x,y:shown.y},vx,vy,server:true};
   }
   for(let i=0;i<prior.length;i++){
    if(used.has(i)||identity(prior[i])!==identity(item))continue;
    const d=Math.hypot(item.x-prior[i].x,item.y-prior[i].y);
    if(d<dist&&d<=ticks*(key==='bullets'?10:6)+12){best=i;dist=d;}
   }
   if(best<0)return {item,from:item,vx:0,vy:0};
   used.add(best);const old=prior[best],from=displayed[key]?.[best]||old;
   const vx=(item.x-old.x)/duration,vy=(item.y-old.y)/duration;
   return {item,from,vx:(item.x+vx*45-from.x)/duration,vy:(item.y+vy*45-from.y)/duration};
  });
 }
 for(const key of keys)result[key]=tracks[key].map(t=>({...t.item}));
 function sample(track,out,age){
  if(track.server){const t=clamp(age,0,320),decay=Math.exp(-t/85);out.x=track.item.x+track.vx*(t+45)+(track.from.x-track.item.x-track.vx*45)*decay;out.y=track.item.y+track.vy*(t+45)+(track.from.y-track.item.y-track.vy*45)*decay;return;}
  const t=clamp(age,0,duration+65);out.x=track.from.x+track.vx*t;out.y=track.from.y+track.vy*t;
 }
 return age=>{
  if(wing)result.wing=wing(age);
  if(start&&next.player){
   const k=clamp(age/duration,0,1);
   result.player.x=start.x+(next.player.x-start.x)*k;
   result.player.y=start.y+(next.player.y-start.y)*k;
  }
  for(const key of keys)for(let i=0;i<tracks[key].length;i++)sample(tracks[key][i],result[key][i],age);
  if(next.boss&&previous.boss){const t=clamp(age/duration,0,1);result.boss={...next.boss,x:previous.boss.x+(next.boss.x-previous.boss.x)*t,y:previous.boss.y+(next.boss.y-previous.boss.y)*t};}
  return result;
 };
}
// The same bounded steering law as the server. Never steer back and forth around a deadzone.
function move(player,input,ms){
 const step=.6*ms,dx=input.target?clamp(input.target.x-player.width/2-player.x,-step,step):input.dx*step;
 const dy=input.target?clamp(input.target.y-player.height/2-player.y,-step,step):input.dy*step;
 return {...player,x:clamp(player.x+dx,0,WIDTH-player.width),y:clamp(player.y+dy,0,HEIGHT-player.height-FLOOR)};
}
export function createShipMotion(initial,now){
 let visual={...initial},last=now,anchor=initial,received=now;
 return {
  position(){return {...visual};},
  accept(player,time){anchor=player;received=time;},
  step(input,time){
   const dt=clamp(time-last,0,50);last=time;
   const ideal=move(anchor,input,clamp(time-received,0,140));
   visual=move(visual,input,dt);
   const correction=1-Math.exp(-dt/140);
   const dx=ideal.x-visual.x,dy=ideal.y-visual.y;
   // Tiny reconciliation differences are invisible rather than oscillating every poll.
   if(Math.abs(dx)>1)visual.x+=dx*correction;
   if(Math.abs(dy)>1)visual.y+=dy*correction;
   visual.x=clamp(visual.x,Math.max(0,anchor.x-110),Math.min(WIDTH-anchor.width,anchor.x+110));
   visual.y=clamp(visual.y,Math.max(0,anchor.y-110),Math.min(HEIGHT-anchor.height-FLOOR,anchor.y+110));
   return {...anchor,x:visual.x,y:visual.y};
  }
 };
}
export function damageShake(previousHP,nextHP,now,until=0){return nextHP<previousHP?now+240:until;}
export function damageOffset(now,until){const left=until-now;if(left<=0)return 0;return Math.sin(left*.11)*15*Math.min(1,left/240);}

export function fitFlightViewport(width,height){const scale=Math.min(width/WIDTH,height/HEIGHT);return {scale,x:(width-WIDTH*scale)/2,y:(height-HEIGHT*scale)/2};}
export function flightTarget(x,y,width,height){const v=fitFlightViewport(width,height);return {x:clamp((x-v.x)/v.scale,0,WIDTH),y:clamp((y-v.y)/v.scale,0,HEIGHT)};}
