// Only presentation. Authority owns the kill, the quiet interval and the pickup.
export function finale(){
 const skip=document.createElement('button'),calm=matchMedia('(prefers-reduced-motion: reduce)');
 skip.className='finish-skip';skip.textContent='Skip camera';skip.hidden=true;
 document.body.append(skip);
 let skipped=0,current=0;
 skip.onclick=()=>{skipped=current;skip.hidden=true;};
 function frame(v,route){
  const i=v.clear?.impact,age=v.tick-i?.tick;
  current=i?.tick;
  const focus=age>=0&&age<120&&current!==skipped&&!calm.matches&&!v.boss&&!v.departure;
  if(skip.hidden===focus)skip.hidden=!focus;
  let out=v;
  if(v.sheetShard)out={...out,shards:[...v.shards,{...v.sheetShard,sheet:true}]};
  if(focus){
   const k=Math.min(1,Math.max(0,(age-10)/62));
   const scale=1-k*k*(i.kind==='graviton'?.98:.48);
   const width=i.width*scale,height=i.height*scale;
   out={...out,focus:{...i,mix:Math.min(1,age/21,(120-age)/42)},
    boss:age<73?{...i,x:i.x-width/2,y:i.y-height/2,width,height,hp:0,maxHP:1,phase:3,dying:k}:null};
  }
  if(route){
   out={...out,approach:route};
   if(route.pass&&!calm.matches){
    const k=route.pass,p=v.player;
    out.player={...p,x:p.x+(360-p.width/2-p.x)*k-132*Math.sin(k*Math.PI),y:p.y-(p.y+p.height*2)*k*k};
    out.departure=k;
   }
  }
  return out;
 }
 return {frame,dispose:()=>skip.remove()};
}
