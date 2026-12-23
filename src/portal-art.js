// The race entrance is a luminous throat with a distant exit. Bake the gas
// once. Animate the depth layers independently without another WebGL context.
let gas,stream;
const tau=2*Math.PI;
function sheet(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export function primePortal(){
 if(gas)return;
 gas=sheet(512,512);stream=sheet(384,640);
 const g=gas.getContext('2d'),d=stream.getContext('2d');
 let seed=729;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 g.translate(256,256);
 const halo=g.createRadialGradient(0,0,5,0,0,251);
 for(const [at,c] of [[0,'#fff'],[.035,'#43ecff'],[.1,'#3241bf'],[.16,'#0e083b'],[.26,'#180b57'],[.4,'#1746ad'],[.53,'#39cafa'],[.57,'#c1ffff'],[.6,'#0398efbb'],[.74,'#4840f85c'],[1,'#3b19a000']])halo.addColorStop(at,c);
 g.fillStyle=halo;g.fillRect(-256,-256,512,512);
 g.globalCompositeOperation='lighter';
 // A spiral follows logarithmic depth. Vary each arm's width and roll
 // instead of repeating concentric circles at the mouth.
 for(let i=0;i<1350;i++){
  const a=i%9*tau/9+rand()**2*.85,start=14+rand()*157;
  const length=13+rand()*54;
  g.beginPath();
  const warm=i%4===0;
  g.strokeStyle=warm?'#c96dff':'#36eaff';
  g.globalAlpha=.04+rand()**4*.45;
  g.lineWidth=.35+rand()**4*4;
  for(let j=0;j<=14;j++){
   const r=start+j*length/14,angle=a+2.3*Math.log(r/80)+Math.sin(r*.068+i)*.027;
   g.lineTo(r*Math.cos(angle),r*Math.sin(angle));
  }
  g.stroke();
 }
 d.translate(192,640);
 for(let i=0;i<90;i++){
  const x=(rand()-.5)*210,y=-130-rand()*500;
  const trail=d.createLinearGradient(0,y,0,0);
  trail.addColorStop(0,'#4860ff00');trail.addColorStop(.68,i%3?'#47eaff35':'#a371ff30');trail.addColorStop(1,'#dfffff03');
  d.strokeStyle=trail;d.lineWidth=1+rand()**3*8;
  d.beginPath();d.moveTo(x*.6,y);d.quadraticCurveTo(x*1.6,-200,x,0);d.stroke();
 }
}

export function drawPortal(c,t,side){
 primePortal();
 if(!c.width||c.width!==448){c.width=448;c.height=832;}
 const g=c.getContext('2d');
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);
 g.translate(224,608);
 g.save();g.rotate(.068*side);
 g.drawImage(stream,-140,-580,280,580);
 for(let i=0;i<42;i++){
  const f=(i*.618+t*.97)%1;
  const x=Math.sin(i*17)*(66+i%49);
  g.strokeStyle=i%3?'#adffff':'#aca1ff';
  g.globalAlpha=(1-f)*.8;g.lineWidth=1+i%3*.6;
  g.beginPath();g.moveTo(x,-74-f*460);g.lineTo(x*.99,-89-f*473);g.stroke();
 }
 g.restore();
 g.rotate(-.24*side);g.scale(1,.88);
 g.save();g.rotate(-t*1.02);
 g.drawImage(gas,-219,-219,438,438);g.restore();
 g.globalCompositeOperation='lighter';
 for(let j=0;j<3;j++){
  const u=(j/3+t*.43)%1,r=27+u*u*180;
  g.save();g.translate(-12*(1-u),-11*(1-u));g.rotate(t*.55+j*2);
  g.globalAlpha=.48*Math.sin(u*Math.PI);
  g.drawImage(gas,-r,-r,r*2,r*2);g.restore();
 }
 for(let i=0;i<84;i++){
  const f=(i*.618+t*.57)%1,a=i*2.4-t*.38+f*1.55,r=16+f*f*173;
  g.globalAlpha=.84*Math.sin(f*Math.PI);g.lineWidth=1+(i%3)*.5;
  g.strokeStyle=i%4?'#c0ffff':'#df9fff';
  g.beginPath();g.moveTo(r*Math.cos(a),r*Math.sin(a));
  g.lineTo((r+f*17)*Math.cos(a+.055),(r+f*17)*Math.sin(a+.055));g.stroke();
 }
 g.globalCompositeOperation='source-over';g.globalAlpha=1;
}
