import {WIDTH,HEIGHT} from './abyss-simulation.js';

// Read-only tactical view. The main renderer and touch layouts never depend on it.
export function scanner(){
 const desktop=matchMedia('(min-width: 960px) and (min-height: 555px) and (pointer: fine)');
 const chart=document.getElementById('contacts');
 const kills=document.getElementById('hud-kills'),shots=document.getElementById('hud-shots');
 let next=0,ctx;
 return s=>{
  if(!desktop.matches||!chart)return;
  const now=performance.now();
  if(now<next)return;
  next=now+125;
  ctx??=chart.getContext('2d');
  if(!ctx)return;
  const c=ctx;
  const x=o=>120+((o.x+o.width/2)/WIDTH-.5)*106;
  const y=o=>10+(o.y+o.height/2)/HEIGHT*178;
  c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,240,198);
  c.strokeStyle='#4eacc248';c.lineWidth=.8;
  c.beginPath();
  for(const r of [24,53,84]){c.moveTo(120+r,99);c.arc(120,99,r,0,Math.PI*2);}
  c.moveTo(120,2);c.lineTo(120,196);c.moveTo(19,99);c.lineTo(221,99);
  for(const i of [-1,1]){
   c.moveTo(120+i*53,188);c.lineTo(120+i*53,10);
   c.moveTo(120,99);c.lineTo(120+i*60,25);
  }
  c.stroke();
  c.strokeStyle='#93eafa';
  for(const i of [-1,1])for(const j of [-1,1]){
   c.beginPath();c.moveTo(120+i*93,99+j*6);c.lineTo(120+i*93,99+j*16);c.stroke();
  }
  c.fillStyle='#ffb165';
  for(const a of s.enemies||[]){c.beginPath();c.arc(x(a),y(a),Math.min(5,2+a.width/55),0,Math.PI*2);c.fill();}
  if(s.boss){c.strokeStyle='#ff685a';c.lineWidth=2;c.beginPath();c.arc(x(s.boss),y(s.boss),8,0,Math.PI*2);c.stroke();}
  c.fillStyle='#51ceff';
  for(const a of s.shards||[])c.fillRect(x(a)-2,y(a)-2,4,4);
  for(const a of [s.player,s.ally]){
   if(!a)continue;
   const px=x(a),py=y(a);
   c.fillStyle=a===s.player?'#e8fcff':'#64ffbe';
   c.beginPath();c.moveTo(px,py-7);c.lineTo(px+6,py+5);c.lineTo(px,py+2);c.lineTo(px-6,py+5);c.fill();
  }
  if(kills.textContent!==String(s.kills))kills.textContent=s.kills;
  if(shots.textContent!==String(s.shots))shots.textContent=s.shots;
 };
}
