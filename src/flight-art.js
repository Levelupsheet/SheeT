// Small, shared, lazily baked sprites. No per-shot gradients or shadow passes.
// Coordinates and damage stay in the flight simulation.
function bake(w,h,paint){
 let surface;
 return ()=>{
  if(!surface){
   surface=document.createElement('canvas');surface.width=w;surface.height=h;
   const ctx=surface.getContext('2d');
   paint(ctx,w,h);
  }
  return surface;
 };
}
function halo(c,x,y,w,h,ramp){
 c.save();c.translate(x,y);c.scale(w,h);
 const g=c.createRadialGradient(0,0,0,0,0,1);
 for(const [t,color] of ramp)g.addColorStop(t,color);
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
export const tracerArt=bake(96,160,c=>{
 halo(c,48,66,48,65,[[0,'#d8ffff'],[.27,'#17dfffbb'],[.63,'#008bff49'],[1,'#004cff00']]);
 c.translate(48,0);
 // The indigo keyline is visible against bright stellar streaks and white-hot rings.
 for(const [w,top,end,col] of [[14,25,150,'#051636db'],[11,28,143,'#16e8ff'],[6,30,116,'#ffffff']]){
  const g=c.createLinearGradient(0,top,0,end);
  g.addColorStop(0,col);g.addColorStop(.51,col);g.addColorStop(1,'#1886ff00');
  c.fillStyle=g;c.beginPath();c.moveTo(0,top);
  c.bezierCurveTo(w*1.22,top+6,w,64,0,end);c.bezierCurveTo(-w,64,-w*1.22,top+6,0,top);c.fill();
 }
 halo(c,0,47,36,6,[[0,'#fff'],[.34,'#95ffffba'],[1,'#37daff00']]);
});
// Red-orange lance, dark keyline and two hot fins. Loot stays faceted cyan.
export const hostileArt=bake(64,148,c=>{
 halo(c,32,59,32,59,[[0,'#ffdf6c'],[.4,'#ff300099'],[1,'#ff210000']]);
 c.lineCap='round';c.lineJoin='round';
 for(const [w,col,y] of [[20,'#320516',124],[14,'#ff2914',120],[6,'#fff4ac',86]]){
  c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(32,31);c.lineTo(32,y);c.stroke();
 }
 c.strokeStyle='#ff561b';c.lineWidth=5;c.beginPath();c.moveTo(14,53);c.lineTo(32,24);c.lineTo(50,53);c.stroke();
});
export const jetArt=bake(96,164,c=>{
 halo(c,48,59,48,59,[[0,'white'],[.2,'#5cffff'],[.44,'#00bdff99'],[1,'#156bff00']]);
 halo(c,48,87,17,77,[[0,'#41e2ff'],[.5,'#189eff88'],[1,'#0022ff00']]);
 halo(c,48,56,10,35,[[0,'white'],[.5,'#cfffff'],[1,'#11ebff00']]);
});
function randomSource(){
 let seed=70231;
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
// Rear rim is lensed over the shadow. The approaching side of the foreground
// stream is brighter. Bake the filaments once and animate only the hot knots.
const lens=bake(960,640,c=>{
 const random=randomSource();
 c.translate(480,320);
 halo(c,0,0,472,318,[[0,'#ffb347'],[.37,'#ff7931a3'],[.69,'#ff401932'],[1,'#ff572200']]);
 halo(c,0,0,288,288,[[0,'#000006'],[.496,'#010006'],[.504,'#fffbda'],[.526,'#ffb05a'],[.57,'#f4572380'],[1,'#d6260000']]);
 for(let side=0;side<2;side++){
  if(side){
   halo(c,-148,28,295,94,[[0,'#fff6be'],[.4,'#ff9c439c'],[1,'#fa351000']]);
   halo(c,126,34,280,76,[[0,'#ff8a237d'],[1,'#ff351100']]);
  }
  c.globalCompositeOperation='lighter';
  for(let i=0;i<3650;i++){
   const t=random()**1.8,a=random()*Math.PI,r=162+263*t;
   const x=side?r:151+208*t,y=side?r*.207:152+81*t;
   const width=1+random()*3;
   c.lineWidth=width;
   c.globalAlpha=(1-t)**1.6*(.14+.86*a/Math.PI)*(.045+random()*.22)*(side?1:.52);
   c.strokeStyle=t<.11?'#ffd390':t<.42?'#ff832a':'#e6471d';
   const at=a+(side?0:Math.PI);
   c.beginPath();c.ellipse(0,side?1:0,x,y,0,at,at+.025+random()*.38);c.stroke();
  }
  c.globalCompositeOperation='source-over';c.globalAlpha=1;
  if(!side){c.beginPath();c.arc(0,0,143,0,2*Math.PI);c.fillStyle='#020007';c.fill();}
 }
});
export function drawLens(c,{x,y,radius},now){
 c.save();c.translate(x,y);c.rotate(-.21);c.scale(radius/250,radius/250);
 c.drawImage(lens(),-480,-320);
 c.globalCompositeOperation='lighter';
 for(let i=0;i<9;i++){
  const angle=(now*.00064*(1-i*.039)+i*2.41)%Math.PI;
  const r=170+i*18;
  c.lineWidth=2+i%3;c.strokeStyle='rgba(255,187,100,'+(.65*Math.sin(angle))+')';
  c.beginPath();c.ellipse(0,0,r,r*.207,0,angle,angle+.28);c.stroke();
 }
 c.restore();
}
const field=bake(960,960,c=>{
 const rnd=randomSource();
 c.fillStyle='#0b0b12';c.fillRect(0,0,960,960);
 halo(c,480,335,645,670,[[0,'#56301e'],[.42,'#26191a'],[1,'#0b0c13']]);
 for(let i=0;i<70;i++){
  const r=rnd()*154+32;
  halo(c,rnd()*960,rnd()*960,r,r*.8,[[0,i%2?'#e38f4a15':'#06061542'],[1,'#1d0c0500']]);
 }
 c.fillStyle='#ffcc9366';
 for(let i=0;i<1500;i++)c.fillRect(rnd()*960,rnd()*960,1,1);
});
const rnd=randomSource();
const rays=Array.from({length:180},(_,i)=>{
 const a=i*2.39996;
 return [Math.cos(a),Math.sin(a),rnd(),.22+rnd()*.32];
});
const ramp=['#d7885347','#ffbb7880','#ffdf99b8','#fff3c7cf'];
const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let backdrop;
export function tunnel(c,w,h,now){
 // Only resample the nebula when the viewport changes.
 if(!backdrop||w!==backdrop.width||h!==backdrop.height){
  backdrop??=document.createElement('canvas');
  backdrop.width=w;backdrop.height=h;
  backdrop.getContext('2d',{alpha:false}).drawImage(field(),0,0,w,h);
 }
 c.drawImage(backdrop,0,0);
 if(still?.matches)now=0;
 c.save();c.translate(w*.5,h*.35);
 const depth=Math.hypot(w,h)*.58;
 for(let k=0;k<4;k++){
  c.strokeStyle=ramp[k];c.lineWidth=.65+k*.41;c.beginPath();
  for(let i=k;i<rays.length;i+=4){
   const [x,y,phase,speed]=rays[i],z=(phase+now*.001*speed)%1;
   const d=depth*(.045+z*z);
   c.moveTo(d*x,d*y);c.lineTo(d*x*(1+.34*z),d*y*(1+.34*z));
  }
  c.stroke();
 }
 c.restore();
}
