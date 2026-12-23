// Render the static pressure doors once. The transparent flight canvas
// above them owns the turntable and the animated hull.
export function paintDock(){
 const room=document.getElementById('holo-bay')
 if(!room||!room.prepend)return
 const canvas=document.createElement('canvas')
 canvas.className='dock-wall';canvas.setAttribute('aria-hidden','true')
 canvas.width=1080;canvas.height=600
 const d=canvas.getContext('2d')
 if(!d)return
 let seed=51
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function panel(x,y,w,h,paint){d.fillStyle=paint;d.fillRect(x,y,w,h)}
 function halo(x,y,r,color){
  const g=d.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,'#03102200')
  panel(x-r,y-r,r*2,r*2,g)
 }
 const dusk=d.createLinearGradient(0,0,0,600)
 ;['#02051b','#12376c','#6c5696','#ffa578','#231939','#030a1c'].forEach((color,i)=>dusk.addColorStop(i/5,color))
 panel(0,0,1080,600,dusk)
 for(let i=0;i<540;i++)panel(rnd()*1080,rnd()*340,1+rnd()*2,1.8,'#acf7ffad')
 halo(720,310,154,'#ffd599')
 for(let x=0;x<1080;x+=15){
  const y=356-rnd()**4*130
  panel(x,y,20,412-y,'#101836')
  for(let j=y+4;j<380;j+=6)panel(x+2,j,9,2,rnd()<.4?'#89d7ff':'#22284b')
 }
 panel(0,393,1080,207,'#091225')
 d.translate(540,0)
 for(const side of [-1,1]){
  d.save();d.scale(side,1)
  for(let i=0;i<17;i++){
   d.strokeStyle='#22435b';d.lineWidth=2;d.beginPath();d.moveTo(i*23,393);d.lineTo(i*103,600);d.stroke()
   panel(0,393+i*i*.8,540,1+i*.15,'#284564')
  }
  for(let i=0;i<3;i++){
   d.save();d.translate(0,248);d.scale(1+i*.29,1+i*.29);d.translate(0,-248)
   const metal=d.createLinearGradient(255,0,367,0)
   ;['#0a1025','#5d738b','#132439','#1e3451','#040918','#14213e'].forEach((c,j)=>metal.addColorStop(j/5,c))
   for(const [width,c] of [[132,'#030814'],[113,metal],[78,'#070f1b'],[60,metal],[18,'#020916'],[5,i===1?'#ffa04a':'#88f7ff']]){
    d.beginPath();d.moveTo(431,513);d.lineTo(311,382);d.lineTo(311,116);d.lineTo(203,25);d.lineTo(-1,25)
    d.strokeStyle=c;d.lineWidth=width;d.stroke()
   }
   for(let j=0;j<7;j++){
    const y=138+j*33
    panel(318,y,46,29,metal);panel(322,y+4,36,4,'#060915');panel(324,y+4,12,3,'#ff9442')
    if(j%3===0){halo(310,y,64,'#40c4ff86');panel(292,y,11,20,'#bcfaff')}
   }
   d.restore()
  }
  d.restore()
 }
 halo(0,374,363,'#2264a8cd')
 for(const [rx,ry,c] of [[320,68,'#111d34'],[303,61,'#56809b'],[292,57,'#0a1324'],[239,47,'#65ecfa'],[232,45,'#0f2842']]){
  d.beginPath();d.ellipse(0,417,rx,ry,0,0,Math.PI*2);d.fillStyle=c;d.fill()
 }
 room.prepend(canvas)
}
