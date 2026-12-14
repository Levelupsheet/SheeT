// Presentation only. Never changes the authoritative state, inputs, hit tests or score.
import {WIDTH,HEIGHT,FLOOR} from './abyss-simulation.js';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const keys=['enemies','bullets','enemyBullets','powerups','shards','missiles'];
const identity=e=>[e.asset||'',e.kind||'',e.width,e.height].join('|');
// Snapshots without their own clock (the wingmate's) use the parent's tick gap.
export function motionFrame(previous,next,interval=100,displayed=previous,tickGap){
 const duration=clamp(interval,55,250), ticks=Math.max(1,Number.isFinite(next.tick)?(next.tick||0)-(previous.tick||0):tickGap||Math.round(duration*.06));
 const tracks={},result={...next};
 const wing=next.wing&&motionFrame(previous.wing||next.wing,next.wing,interval,displayed.wing||previous.wing||next.wing,ticks);
 const from=displayed.player||previous.player;
 // Ships keep gliding at their last measured velocity between polls instead of
 // stopping at each snapshot, and ease from where they were shown (no snaps).
 let glide=null;
 if(from&&next.player){
  const before=previous.player||next.player,span=ticks*1000/60,far=Math.hypot(next.player.x-from.x,next.player.y-from.y)>220;
  glide={from:far?{x:next.player.x,y:next.player.y}:{x:from.x,y:from.y},
   vx:far?0:clamp((next.player.x-before.x)/span,-.7,.7),vy:far?0:clamp((next.player.y-before.y)/span,-.7,.7)};
  result.player={...next.player};
 }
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
  if(glide){
   const t=clamp(age,0,120),decay=Math.exp(-Math.max(0,age)/70),p=next.player;
   result.player.x=clamp(p.x+glide.vx*t+(glide.from.x-p.x)*decay,0,WIDTH-(p.width||0));
   result.player.y=clamp(p.y+glide.vy*t+(glide.from.y-p.y)*decay,0,HEIGHT-(p.height||0));
  }
  for(const key of keys)for(let i=0;i<tracks[key].length;i++)sample(tracks[key][i],result[key][i],age);
  if(next.core&&previous.core){const t=clamp(age/duration,0,1);result.core={...next.core,x:previous.core.x+(next.core.x-previous.core.x)*t,y:previous.core.y+(next.core.y-previous.core.y)*t};}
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
   const age=clamp(time-received,0,140);
   const drifting=(anchor.vx||anchor.vy)&&input.target&&Math.hypot(input.target.x-anchor.x-anchor.width/2,input.target.y-anchor.y-anchor.height/2)<110;
   const steer=drifting?{dx:0,dy:0}:input;
   const ideal=move(anchor,steer,age);
   visual=move(visual,steer,dt);
   for(const axis of ['x','y']){
    const v=(anchor['v'+axis]||0)*.06;
    ideal[axis]+=v*age;visual[axis]+=v*dt;
   }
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
