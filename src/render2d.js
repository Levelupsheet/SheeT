import {tracerArt,hostileArt,jetArt,tunnel,drawLens} from './flight-art.js';
import {sentinelArt} from './sentinel-art.js';
// Fallback renderer for devices without WebGL. Draws the same public flight state
// the 3D stage receives, in world coordinates fitted to the canvas.
import {shardArt} from './shard-art.js';
import {sky,useSky} from './starfield.js';
import {WIDTH,HEIGHT,stageAt} from './abyss-simulation.js';
import {fitFlightViewport} from './render-motion.js';
import {POWERUP_ART,weaponColor,hex} from './powerup-art.js';
import {bossField2d,bossParts2d,bossMood2d,bossNotches2d,bossIntro2d,shieldBurst2d,hostileKind2d,resetBossFx2d,bossDeath2d} from './boss-fx2d.js';
import {introOf,calmMotion,deathOf,DEATH} from './boss-read.js';
import {settings} from './settings.js';

const images=new Map();
function sprite(path){
 if(!images.has(path)){
  const img=new Image();images.set(path,img);
  if(/\.jpe?g$/i.test(path)){
   // JPEG hulls have a white field; cut it out once so the ship floats.
   img.onload=()=>{try{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.drawImage(img,0,0);const d=x.getImageData(0,0,c.width,c.height),px=d.data;for(let i=0;i<px.length;i+=4)if(px[i]>235&&px[i+1]>235&&px[i+2]>235)px[i+3]=0;x.putImageData(d,0,0);images.set(path,Object.assign(c,{complete:true,naturalWidth:c.width}));}catch{}};
  }
  img.src=path;
 }
 return images.get(path);
}
function draw(ctx,path,x,y,w,h){const img=sprite(path);if(img.complete&&img.naturalWidth)ctx.drawImage(img,x,y,w,h);}

let pressure=0,lastFrame=0,still;
export function resetCanvasBudget(){
 pressure=lastFrame=0;resetBossFx2d();
 document.body.classList.remove('abyss-strained');
}
export function render2d(canvas,state,shipImage,now=performance.now()){
 // Alternating 16 and 90 ms frames are still a sustained overload.
 const elapsed=now-lastFrame;
 pressure=elapsed>450?0:Math.max(0,pressure+(elapsed>34?Math.min(125,elapsed):-elapsed*.65));
 if(pressure>1000&&!document.body.classList.contains('abyss-strained'))document.body.classList.add('abyss-strained');
 lastFrame=now;
 const ctx=canvas.getContext('2d');
 const rect=canvas.getBoundingClientRect();
 // Bound fill rate on a struggling large fallback without blurring DOM text.
 const budget=document.body.classList.contains('abyss-strained')?570000:1296000;
 const scale=Math.min(1,Math.sqrt(budget/Math.max(1,rect.width*rect.height)));
 const w=Math.max(1,Math.round(rect.width*scale)),h=Math.max(1,Math.round(rect.height*scale));
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 ctx.setTransform(1,0,0,1,0,0);if(state.stage===1)tunnel(ctx,w,h,now);
 else if(useSky(state.stage)||state.stage===2){
  const skyMap=sky(state.stage);
  const ratio=Math.max(w/skyMap.width,h/skyMap.height);
  const sw=skyMap.width*ratio,sh=skyMap.height*ratio;
  ctx.drawImage(skyMap,(w-sw)/2,(h-sh)*.37,sw,sh);
 }else ctx.clearRect(0,0,w,h);
 const view=fitFlightViewport(w,h);
 ctx.save();ctx.setTransform(view.scale,0,0,view.scale,view.x,view.y);
 if(state.stage!==1){ctx.fillStyle='rgba(4,6,14,.26)';ctx.fillRect(-view.x/view.scale,-view.y/view.scale,w/view.scale,h/view.scale);}
 ctx.beginPath();ctx.rect(0,0,WIDTH,HEIGHT);ctx.clip();
 // After the kill another module (finale.js) hands a shrinking stand-in for the boss: it is not drawn.
 // The death is drawn from the rules' own record of the hit (bossDeath2d, directive D-6).
 const b=state.boss&&state.boss.dying===undefined?state.boss:null,dead=deathOf(state);
 const hole=b?.kind==='graviton'?b:null,closing=dead?.kind==='graviton'&&dead.age<DEATH.breakAt*60?Math.max(.001,dead.age/(DEATH.breakAt*60)):0;
 const core=hole?{x:hole.x+hole.width/2,y:hole.y+hole.height/2,radius:126}:closing?{x:dead.x,y:dead.y,radius:126*(1-closing**2*.98)}:state.core;
 if(core&&!core.warning)drawLens(ctx,core,now,WIDTH);
 if(state.hazard==='burn'){const g=ctx.createLinearGradient(WIDTH*.82,0,WIDTH,0);g.addColorStop(0,'rgba(255,90,20,0)');g.addColorStop(1,'rgba(255,90,20,.45)');ctx.fillStyle=g;ctx.fillRect(WIDTH*.82,0,WIDTH*.18,HEIGHT);}
 for(const c of state.shards||[]){
  const r=c.sheet?56:33;
  ctx.drawImage(shardArt(),c.x+c.width/2-r,c.y+c.height/2-r,2*r,2*r);
 }
 still??=matchMedia('(prefers-reduced-motion: reduce)');
 const calm=calmMotion(settings,still);
 for(const e of state.enemies||[]){
  // A suicide drone: a red ring, and the hull blinks three times a second (steady with reduced motion).
  if(e.blink){
   ctx.strokeStyle='#ff3a2a';ctx.lineWidth=4;ctx.beginPath();ctx.arc(e.x+e.width/2,e.y+e.height/2,e.width*.62,0,Math.PI*2);ctx.stroke();
   if(!calm&&Math.floor(now/167)%2)ctx.globalAlpha=.45;
  }
  draw(ctx,'/Sprites/'+e.asset,e.x,e.y,e.width,e.height);ctx.globalAlpha=1;
 }
 for(const u of state.powerups||[])draw(ctx,(POWERUP_ART[u.kind]||POWERUP_ART.ammo),u.x,u.y,u.width,u.height);
 for(const b of state.bullets||[]){
  if(!b.kind||b.kind==='blaster'){ctx.drawImage(tracerArt(),b.x+b.width/2-24,b.y+b.height/2-32,48,80);continue;}
  ctx.fillStyle=hex(weaponColor(b.kind,b.level)[1]);if(b.kind==='plasma'){ctx.beginPath();ctx.arc(b.x+b.width/2,b.y+b.height/2,b.width/2,0,Math.PI*2);ctx.fill();}else ctx.fillRect(b.x,b.y,b.width,b.height);}
 ctx.fillStyle='#ffd34a';for(const m of state.missiles||[])ctx.fillRect(m.x,m.y,m.width,m.height);
 for(const b of state.enemyBullets||[]){
  if(b.kind&&hostileKind2d(ctx,b,state.tick))continue;
  ctx.save();ctx.translate(b.x+b.width/2,b.y+b.height/2);
  ctx.rotate(Math.atan2(b.vy||0,b.vx||0)+Math.PI/2);
  ctx.drawImage(hostileArt(),-18,-36,36,82);ctx.restore();
 }
 const p=state.player;
 if(state.beam&&p){const g=ctx.createLinearGradient(state.beam.x-state.beam.width/2,0,state.beam.x+state.beam.width/2,0);g.addColorStop(0,'rgba(255,60,120,0)');g.addColorStop(.5,'rgba(255,230,240,.95)');g.addColorStop(1,'rgba(255,60,120,0)');ctx.fillStyle=g;ctx.fillRect(state.beam.x-state.beam.width/2,0,state.beam.width,p.y);}
 // A v13 boss: its rings, hazards, lanes and marks come from boss-fx2d.js.
 const v13=bossField2d(ctx,b===state.boss?state:{...state,boss:null},now,calm);
 if(!v13&&b?.pulse){
  const age=state.tick-b.pulse.at
  const x=b.x+b.width/2,y=b.y+b.height/2
  ctx.save()
  if(b.pulse.mode==='ring'&&age>=0&&age<=92){
   const r=132+10*age,a=Math.acos(79/r)
   ctx.lineWidth=16;ctx.strokeStyle='#ffab4a';ctx.shadowColor='#ff4000';ctx.shadowBlur=17
   for(const angle of [0,Math.PI]){
    ctx.beginPath();ctx.arc(x,y,r,angle-a,angle+a);ctx.stroke()
   }
  }else if(b.pulse.mode==='well'&&age>=0&&age<48){
   ctx.fillStyle='#ff7a26a0'
   for(const lane of b.pulse.lanes)ctx.fillRect(lane-45,0,90,HEIGHT)
  }
  ctx.restore()
 }
 if(!v13&&b?.warning){
  ctx.fillStyle='rgba(255,117,51,.31)';ctx.strokeStyle='#ffcf74';ctx.lineWidth=3;
  for(const x of b.warning.lanes){ctx.fillRect(x-35,0,70,HEIGHT);ctx.strokeRect(x-35,0,70,HEIGHT);}
 }
 if(b?.major){
  ctx.save();ctx.lineWidth=6;
  for(const [i,seg] of b.segments.entries()){
   const r=40-i*6;ctx.strokeStyle=b.echo?'#fdc054':'#78cdff';ctx.fillStyle='#0e204a';
   ctx.beginPath();ctx.arc(seg.x,seg.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.drawImage(sentinelArt(b.kind),seg.x-r*.8,seg.y-r*.8,r*1.6,r*1.6);
  }
  if(!v13)for(const n of b.nodes)if(n.hp){
   ctx.strokeStyle='#ffbf67';ctx.beginPath();ctx.arc(n.x+23,n.y+23,23,0,Math.PI*2);ctx.stroke();
   ctx.fillStyle='#f4c857';ctx.fillRect(n.x+10,n.y+10,26,26);ctx.fillRect(n.x,n.y-9,46*n.hp/12,4);
  }
  if(!v13&&!hole&&(b.open||b.guarded||b.warning?.mode==='well')){
   ctx.strokeStyle=b.open?'#44ffdb':b.guarded?'#b989ff':'#ff9442';
   ctx.beginPath();ctx.ellipse(b.x+b.width/2,b.y+b.height/2,b.width*.63,b.height*.6,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
 }
 if(v13)bossMood2d(ctx,b,state.tick,now,calm);
 if(!b)bossIntro2d(ctx,introOf(state.encounter,state.tick,state.stage),calm);
 if(b){
  const art=!hole&&state.encounter&&sentinelArt(b.kind);
  // Cloaked: shots pass through, so the hull is drawn as a ghost.
  if(b.cloaked&&!b.decoys)ctx.globalAlpha=calm?.4:.32+.1*Math.sin(now*.008);
  if(art)ctx.drawImage(art,b.x,b.y,b.width,b.height);
  else if(!hole)draw(ctx,'/Sprites/'+b.art,b.x,b.y,b.width,b.height);
  ctx.globalAlpha=1;
  if(!hole&&!b.decoys){ctx.fillStyle='#111';ctx.fillRect(b.x,b.y-16,b.width,9);ctx.fillStyle=b.phase===3?'#ff3a2a':'#ffa02a';ctx.fillRect(b.x,b.y-16,b.width*b.hp/b.maxHP,9);bossNotches2d(ctx,b);}
  if(v13)bossParts2d(ctx,b,state.tick,now,calm);}
 if(dead)bossDeath2d(ctx,state,dead.kind!=='graviton'&&state.encounter?sentinelArt(dead.kind):null,now,calm);
 if(state.ally){
  const a=state.ally;draw(ctx,a.image,a.x,a.y,a.width,a.height);
  ctx.fillStyle='#55ffcb';
  ctx.fillRect(a.x+a.width/2-12,a.y+a.height+7,24,5);
  if(a.buffs?.shield||a.immuneSeconds){
   ctx.strokeStyle=a.immuneSeconds?'#ffe292':'#57ffdd';ctx.lineWidth=4;
   ctx.beginPath();ctx.arc(a.x+a.width/2,a.y+a.height/2,a.width*.72,0,Math.PI*2);ctx.stroke();
  }
  if(a.beam)ctx.fillRect(a.beam.x-a.beam.width/2,0,a.beam.width,a.y);
 }
 if(p&&!(p.hurt&&Math.floor(now/80)%2)){
  ctx.save();
  if(state.collapse){
   const x=p.x+p.width/2,y=p.y+p.height/2,k=state.collapse
   ctx.translate(x,y);ctx.rotate(9*k);ctx.scale(1-k,1-k);ctx.translate(-x,-y)
  }
  if(state.teleport){
   const x=p.x+p.width/2,y=p.y+p.height/2,k=state.teleport;
   ctx.translate(x,y);ctx.scale(Math.max(.01,1-k*2),1+k*2);ctx.translate(-x,-y);
   ctx.globalAlpha=1-k;
  }
  const size=p.width*.59,flame=state.departure?188:size*(1.53+.11*Math.sin(now*.032));
  const tail=p.y+p.height*.86;
  ctx.drawImage(jetArt(),p.x+(p.width-size)/2,tail-flame*.28,size,flame);
  draw(ctx,shipImage,p.x,p.y,p.width,p.height);ctx.restore();
  if(state.immuneSeconds||state.buffs?.shield){ctx.strokeStyle='rgba(110,200,255,.8)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x+p.width/2,p.y+p.height/2,p.width*.72,0,Math.PI*2);ctx.stroke();}
 }
 if(state.teleport&&p){
  const x=p.x+p.width/2,k=state.teleport;
  ctx.globalAlpha=1-k;ctx.strokeStyle='#76fff7';ctx.lineWidth=28*(1-k);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,p.y+p.height);ctx.stroke();
  ctx.globalAlpha=1;
 }
 shieldBurst2d(ctx,state,now);
 if(state.extract&&p){ctx.strokeStyle='rgba(120,255,220,.9)';ctx.lineWidth=5;ctx.beginPath();ctx.arc(p.x+p.width/2,p.y+p.height/2,p.width*.9,-Math.PI/2,-Math.PI/2+Math.PI*2*state.extract.progress);ctx.stroke();}
 ctx.restore();
}
