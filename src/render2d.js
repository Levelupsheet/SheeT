import {sentinelArt} from './sentinel-art.js';
// Fallback renderer for devices without WebGL. Draws the same public flight state
// the 3D stage receives, in world coordinates fitted to the canvas.
import {shardArt} from './shard-art.js';
import {sky,useSky} from './starfield.js';
import {WIDTH,HEIGHT,stageAt} from './abyss-simulation.js';
import {fitFlightViewport} from './render-motion.js';
import {POWERUP_ART,weaponColor,hex} from './powerup-art.js';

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

let slowSince=0,lastFrame=0;
export function render2d(canvas,state,shipImage,now=performance.now()){
 if(now-lastFrame>35 && now-lastFrame<300){
  if(!slowSince)slowSince=now;
  if(now-slowSince>1200&&!document.body.classList.contains('abyss-strained'))document.body.classList.add('abyss-strained');
 }else if(now-lastFrame<24||now-lastFrame>300)slowSince=0;
 lastFrame=now;
 const ctx=canvas.getContext('2d');
 const rect=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
 const view=fitFlightViewport(w,h);
 ctx.save();ctx.setTransform(view.scale,0,0,view.scale,view.x,view.y);
 if(useSky(state.stage))ctx.drawImage(sky(state.stage),0,0,WIDTH,HEIGHT);
 ctx.fillStyle='rgba(4,6,14,.35)';ctx.fillRect(0,0,WIDTH,HEIGHT);
 ctx.beginPath();ctx.rect(0,0,WIDTH,HEIGHT);ctx.clip();
 const hole=state.boss?.kind==='graviton'?state.boss:null;
 const core=hole?{x:hole.x+hole.width/2,y:hole.y+hole.height/2,radius:158}:state.core;
 if(core){
  const {x,y,radius:r}=core;
  ctx.save();ctx.translate(x,y);
  const glow=ctx.createRadialGradient(0,0,0,0,0,r*1.84);
  for(const [k,c] of [[0,'#000004'],[.315,'#000004'],[.328,'#fffdda'],[.354,'#ffac62'],[.46,'#f367244e'],[.78,'#bd4d202b'],[1,'#ff5a2200']])glow.addColorStop(k,c);
  ctx.fillStyle=glow;ctx.fillRect(-2*r,-2*r,4*r,4*r);
  ctx.rotate(-.18);
  for(let i=0;i<62;i++){
   const radius=r*(.694+i*.018),angle=now*.001*(1.92/(1+i*.019))+i*2.399;
   ctx.strokeStyle=i<8?'#fffadc':i<19?'#ffb450':i<44?'#ff813b':'#c04a24';
   ctx.globalAlpha=(1-i/62)*(.45+.28*Math.sin(i*26));
   ctx.lineWidth=1.6+2*Math.cos(i*5)**2;
   ctx.beginPath();
   ctx.ellipse(0,0,radius,radius*.217,0,0,Math.PI);
   ctx.stroke();
   ctx.beginPath();
   ctx.ellipse(0,0,radius,radius*.217,0,angle,angle+.6+i*.012);
   ctx.stroke();
   if(i<22){
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.ellipse(0,0,radius*1.25,r*(.63+i*.007),0,Math.PI,Math.PI*2);
    ctx.stroke();
   }
  }
  ctx.restore();
 }
 if(state.hazard==='burn'){const g=ctx.createLinearGradient(WIDTH*.82,0,WIDTH,0);g.addColorStop(0,'rgba(255,90,20,0)');g.addColorStop(1,'rgba(255,90,20,.45)');ctx.fillStyle=g;ctx.fillRect(WIDTH*.82,0,WIDTH*.18,HEIGHT);}
 for(const c of state.shards||[])ctx.drawImage(shardArt(),c.x+c.width/2-33,c.y+c.height/2-33,66,66);
 for(const e of state.enemies||[])draw(ctx,'/Sprites/'+e.asset,e.x,e.y,e.width,e.height);
 for(const u of state.powerups||[])draw(ctx,'/Sprites/'+(POWERUP_ART[u.kind]||POWERUP_ART.ammo),u.x,u.y,u.width,u.height);
 for(const b of state.bullets||[]){ctx.fillStyle=hex(weaponColor(b.kind,b.level)[1]);if(b.kind==='plasma'){ctx.beginPath();ctx.arc(b.x+b.width/2,b.y+b.height/2,b.width/2,0,Math.PI*2);ctx.fill();}else ctx.fillRect(b.x,b.y,b.width,b.height);}
 ctx.fillStyle='#ffd34a';for(const m of state.missiles||[])ctx.fillRect(m.x,m.y,m.width,m.height);
 ctx.fillStyle='#ff4ad8';for(const b of state.enemyBullets||[]){ctx.beginPath();ctx.arc(b.x+b.width/2,b.y+b.height/2,b.width*.7,0,Math.PI*2);ctx.fill();}
 const p=state.player;
 if(state.beam&&p){const g=ctx.createLinearGradient(state.beam.x-state.beam.width/2,0,state.beam.x+state.beam.width/2,0);g.addColorStop(0,'rgba(255,60,120,0)');g.addColorStop(.5,'rgba(255,230,240,.95)');g.addColorStop(1,'rgba(255,60,120,0)');ctx.fillStyle=g;ctx.fillRect(state.beam.x-state.beam.width/2,0,state.beam.width,p.y);}
 const b=state.boss;
 if(b?.warning){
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
  for(const n of b.nodes)if(n.hp){
   ctx.strokeStyle='#ffbf67';ctx.beginPath();ctx.arc(n.x+23,n.y+23,23,0,Math.PI*2);ctx.stroke();
   ctx.fillStyle='#f4c857';ctx.fillRect(n.x+10,n.y+10,26,26);ctx.fillRect(n.x,n.y-9,46*n.hp/12,4);
  }
  if(!hole&&(b.open||b.guarded||b.warning?.mode==='well')){
   ctx.strokeStyle=b.open?'#44ffdb':b.guarded?'#b989ff':'#ff9442';
   ctx.beginPath();ctx.ellipse(b.x+b.width/2,b.y+b.height/2,b.width*.63,b.height*.6,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
 }
 if(b){
  const art=!hole&&state.encounter&&sentinelArt(b.kind);
  if(art)ctx.drawImage(art,b.x,b.y,b.width,b.height);
  else if(!hole)draw(ctx,'/Sprites/'+b.art,b.x,b.y,b.width,b.height);
  ctx.fillStyle='#111';ctx.fillRect(b.x,b.y-16,b.width,9);ctx.fillStyle=b.phase===3?'#ff3a2a':'#ffa02a';ctx.fillRect(b.x,b.y-16,b.width*b.hp/b.maxHP,9);}
 if(state.ally){
  const a=state.ally;draw(ctx,a.image,a.x,a.y,a.width,a.height);
  ctx.fillStyle='#55ffcb';
  ctx.fillRect(a.x+a.width/2-12,a.y+a.height+7,24,5);
  if(a.beam)ctx.fillRect(a.beam.x-a.beam.width/2,0,a.beam.width,a.y);
 }
 if(state.departure&&p){
  const g=ctx.createLinearGradient(0,p.y+p.height,0,p.y+p.height+145);
  g.addColorStop(0,'#bcffff');g.addColorStop(1,'#189afe00');ctx.fillStyle=g;
  for(const k of [.25,.75])ctx.fillRect(p.x+p.width*k-5,p.y+p.height-6,10,150);
 }
 if(p&&!(p.hurt&&Math.floor(now/80)%2)){
  ctx.save();
  const tint=state.level>=10?'#ffe197':({blue:'#4ce7ff',orange:'#ff9738',purple:'#ca73ff'})[state.color];
  if(tint){ctx.shadowColor=tint;ctx.shadowBlur=13;}
  draw(ctx,shipImage,p.x,p.y,p.width,p.height);ctx.restore();
  if(state.immuneSeconds||state.buffs?.shield){ctx.strokeStyle='rgba(110,200,255,.8)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x+p.width/2,p.y+p.height/2,p.width*.72,0,Math.PI*2);ctx.stroke();}
 }
 if(state.extract&&p){ctx.strokeStyle='rgba(120,255,220,.9)';ctx.lineWidth=5;ctx.beginPath();ctx.arc(p.x+p.width/2,p.y+p.height/2,p.width*.9,-Math.PI/2,-Math.PI/2+Math.PI*2*state.extract.progress);ctx.stroke();}
 ctx.restore();
}
