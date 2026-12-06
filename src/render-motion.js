// Presentation only. Never changes the authoritative state, inputs, hit tests or score.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const keys=['enemies','bullets','enemyBullets','powerups'];
const identity=e=>[e.asset||'',e.kind||'',e.width,e.height].join('|');
export function motionFrame(previous,next,interval=100){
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
   used.add(best);const from=prior[best];
   return {item,from,vx:(item.x-from.x)/duration,vy:(item.y-from.y)/duration};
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
export function createShipMotion(initial,now){
 let x=initial.x,y=initial.y,last=now,anchor=initial,received=now;
 return {
  position(){return {...anchor,x,y};},
  accept(player,time){anchor=player;received=time;},
  step(input,time){
   const dt=clamp(time-last,0,50);last=time;
   const age=clamp(time-received,0,140);
   // immediate local steering, reconciled toward the server with a bounded visual lead
   const speed=.6, maxLead=84;
   x+=input.dx*speed*dt;y+=input.dy*speed*dt;
   const idealX=anchor.x+input.dx*speed*age,idealY=anchor.y+input.dy*speed*age;
   const correction=1-Math.exp(-dt/100);
   x+=(idealX-x)*correction;y+=(idealY-y)*correction;
   x=clamp(x,Math.max(0,anchor.x-maxLead),Math.min(720-anchor.width,anchor.x+maxLead));
   y=clamp(y,Math.max(0,anchor.y-maxLead),Math.min(1000-anchor.height-28,anchor.y+maxLead));
   return {...anchor,x,y};
  }
 };
}
