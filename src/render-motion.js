// Presentation only. Never changes the authoritative state, inputs, hit tests or score.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const keys=['enemies','bullets','enemyBullets','powerups'];
const identity=e=>[e.asset||'',e.kind||'',e.width,e.height].join('|');
export function motionFrame(previous,next,interval=100,displayed=previous){
 const duration=clamp(interval,55,250), ticks=Math.max(1,(next.tick||0)-(previous.tick||0));
 const tracks={};
 for(const key of keys){
  const prior=previous[key]||[],used=new Set();
  tracks[key]=(next[key]||[]).map(item=>{
   let best=-1,dist=Infinity;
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
 function sample(track,age){
  const t=clamp(age,0,duration+65);
  return {...track.item,x:track.from.x+track.vx*t,y:track.from.y+track.vy*t};
 }
 return age=>{
  const result={...next};
  for(const key of keys)result[key]=tracks[key].map(t=>sample(t,age));
  if(next.boss&&previous.boss){const t=clamp(age/duration,0,1);result.boss={...next.boss,x:previous.boss.x+(next.boss.x-previous.boss.x)*t,y:previous.boss.y+(next.boss.y-previous.boss.y)*t};}
  return result;
 };
}
// The same bounded steering law as the server. Never steer back and forth around a deadzone.
function move(player,input,ms){
 const step=.6*ms,dx=input.target?clamp(input.target.x-player.width/2-player.x,-step,step):input.dx*step;
 const dy=input.target?clamp(input.target.y-player.height/2-player.y,-step,step):input.dy*step;
 return {...player,x:clamp(player.x+dx,0,720-player.width),y:clamp(player.y+dy,0,1000-player.height-28)};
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
   visual.x=clamp(visual.x,Math.max(0,anchor.x-110),Math.min(720-anchor.width,anchor.x+110));
   visual.y=clamp(visual.y,Math.max(0,anchor.y-110),Math.min(1000-anchor.height-28,anchor.y+110));
   return {...anchor,x:visual.x,y:visual.y};
  }
 };
}
export function damageShake(previousHP,nextHP,now,until=0){return nextHP<previousHP?now+150:until;}
export function damageOffset(now,until){const left=until-now;if(left<=0)return 0;return Math.sin(left*.22)*4*Math.min(1,left/150);}
