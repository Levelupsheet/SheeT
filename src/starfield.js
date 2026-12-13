// One reusable sky texture. The stage seed keeps a checkpoint's sky consistent.
export const useSky=n=>n===3||n===4||n===7||n>=8;
let surface,previous;
export function sky(n){
 if(previous===n&&surface)return surface;
 if(!surface){surface=document.createElement('canvas');surface.width=720;surface.height=1024;}
 const c=surface.getContext('2d',{alpha:false});
 let seed=Math.imul(n,2654435761)>>>0;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const hue=(202+n*137)%360;
 c.fillStyle='#030818';c.fillRect(0,0,720,1024);
 c.save();c.globalCompositeOperation='lighter';
 // Turbulent dust bands and cold foreground stars.
 for(let i=0;i<95;i++){
  const y=rand()*1100,x=360+225*Math.sin(y*.006+n)+(rand()-.5)*290,r=40+rand()*190;
  const dust=c.createRadialGradient(x,y,0,x,y,r);
  dust.addColorStop(0,'hsla('+(hue+rand()*65)+',88%,46%,.105)');
  dust.addColorStop(1,'rgba(0,0,0,0)');
  c.fillStyle=dust;c.fillRect(x-r,y-r,2*r,2*r);
 }
 for(let i=0;i<950;i++){
  const x=rand()*720,y=rand()*1024,r=rand()**7*1.65+.5;
  c.fillStyle=i%3?'#aad8ff':'#ffdda9';c.globalAlpha=.2+rand()*.65;c.fillRect(x,y,r,r);
  if(r>2){c.globalAlpha=.24;c.fillRect(x-4,y,10,1);c.fillRect(x,y-4,1,10);}
 }
 c.restore();
 if(n!==3){
  c.save();c.translate(n%2?155:565,220+rand()*410);c.rotate(rand()*1.8-.9);
  const r=80+rand()*155;
  const ring=start=>{
   for(let i=0;i<14;i++){
    c.strokeStyle='hsla('+hue+',65%,76%,'+(i%3?.13:.32)+')';c.lineWidth=i%3?2:4;
    c.beginPath();c.ellipse(0,0,r*(1.25+i*.055),r*(.23+i*.009),0,start,start+Math.PI);c.stroke();
   }
  };
  if(n%3)ring(Math.PI);
  const planet=c.createRadialGradient(r*.25,r*.26,0,0,0,r);
  planet.addColorStop(0,'#020310');planet.addColorStop(.76,'#090e26');
  planet.addColorStop(.97,'hsl('+hue+',57%,33%)');planet.addColorStop(1,'hsl('+hue+',90%,78%)');
  c.fillStyle=planet;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
  if(n%3)ring(0);c.restore();
 }
 previous=n;return surface;
}
