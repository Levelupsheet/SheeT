// Fallback renderer for devices without WebGL. Draws the same public flight state
// the 3D stage receives, in world coordinates fitted to the canvas.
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

export function render2d(canvas,state,shipImage,now=performance.now()){
 const ctx=canvas.getContext('2d');
 const rect=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
 const view=fitFlightViewport(w,h);
 ctx.save();ctx.setTransform(view.scale,0,0,view.scale,view.x,view.y);
 if(useSky(state.stage))ctx.drawImage(sky(state.stage),0,0,WIDTH,HEIGHT);
 ctx.fillStyle='rgba(4,6,14,.35)';ctx.fillRect(0,0,WIDTH,HEIGHT);
 ctx.beginPath();ctx.rect(0,0,WIDTH,HEIGHT);ctx.clip();
 if(state.hazard==='core'){
  const r=stageAt(state.stage).radius;
  ctx.save();ctx.translate(WIDTH/2,HEIGHT/2);
  const g=ctx.createRadialGradient(0,0,0,0,0,r);
  for(const [k,c] of [[0,'black'],[.6,'black'],[.65,'#fff6ca'],[.7,'#ff7433'],[1,'#ff441122']])g.addColorStop(k,c);
  ctx.fillStyle=g;ctx.strokeStyle='#ffc072';ctx.lineWidth=3;
  ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.scale(1.45,.35);ctx.beginPath();ctx.ellipse(0,0,r,r,0,now*.001,now*.001+5);ctx.stroke();ctx.restore();
 }
 if(state.hazard==='burn'){const g=ctx.createLinearGradient(WIDTH*.82,0,WIDTH,0);g.addColorStop(0,'rgba(255,90,20,0)');g.addColorStop(1,'rgba(255,90,20,.45)');ctx.fillStyle=g;ctx.fillRect(WIDTH*.82,0,WIDTH*.18,HEIGHT);}
 for(const c of state.shards||[]){ctx.save();ctx.translate(c.x+c.width/2,c.y+c.height/2);ctx.strokeStyle='#76ffff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,24+2*Math.sin(now/180),0,Math.PI*2);ctx.stroke();ctx.scale(1.6,1.6);ctx.fillStyle='#7ff3ff';ctx.shadowColor='#7ff3ff';ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,0);ctx.lineTo(0,12);ctx.lineTo(-8,0);ctx.closePath();ctx.fill();ctx.restore();}
 for(const e of state.enemies||[])draw(ctx,'/Sprites/'+e.asset,e.x,e.y,e.width,e.height);
 for(const u of state.powerups||[])draw(ctx,'/Sprites/'+(POWERUP_ART[u.kind]||POWERUP_ART.ammo),u.x,u.y,u.width,u.height);
 for(const b of state.bullets||[]){ctx.fillStyle=hex(weaponColor(b.kind,b.level)[1]);if(b.kind==='plasma'){ctx.beginPath();ctx.arc(b.x+b.width/2,b.y+b.height/2,b.width/2,0,Math.PI*2);ctx.fill();}else ctx.fillRect(b.x,b.y,b.width,b.height);}
 ctx.fillStyle='#ffd34a';for(const m of state.missiles||[])ctx.fillRect(m.x,m.y,m.width,m.height);
 ctx.fillStyle='#ff4ad8';for(const b of state.enemyBullets||[]){ctx.beginPath();ctx.arc(b.x+b.width/2,b.y+b.height/2,b.width*.7,0,Math.PI*2);ctx.fill();}
 const p=state.player;
 if(state.beam&&p){const g=ctx.createLinearGradient(state.beam.x-state.beam.width/2,0,state.beam.x+state.beam.width/2,0);g.addColorStop(0,'rgba(255,60,120,0)');g.addColorStop(.5,'rgba(255,230,240,.95)');g.addColorStop(1,'rgba(255,60,120,0)');ctx.fillStyle=g;ctx.fillRect(state.beam.x-state.beam.width/2,0,state.beam.width,p.y);}
 const b=state.boss;
 if(b){draw(ctx,'/Sprites/'+b.art,b.x,b.y,b.width,b.height);
  ctx.fillStyle='#111';ctx.fillRect(b.x,b.y-16,b.width,9);ctx.fillStyle=b.phase===3?'#ff3a2a':'#ffa02a';ctx.fillRect(b.x,b.y-16,b.width*b.hp/b.maxHP,9);}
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
