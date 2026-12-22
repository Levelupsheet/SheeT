import {endRace,wormholeOpen} from './abyss-simulation.js';
import {send} from './authority-client.js';

const checkpoint='abyss-quantum-return';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const remember=info=>{try{if(info)sessionStorage.setItem(checkpoint,JSON.stringify(info));else sessionStorage.removeItem(checkpoint);}catch{}};
export async function recoverRace(){
 let info;
 try{info=JSON.parse(sessionStorage.getItem(checkpoint));}catch{}
 if(!info?.runId)return;
 try{
  const reply=await send({action:'planet',runId:info.runId,stage:info.stage,op:'raceExit'});
  remember(null);return reply.space;
 }catch(e){if([401,403,404,409].includes(e.status)){remember(null);return;}throw e;}
}

export function wormholeOffer(enter){
 const gate=document.createElement('button');
 gate.type='button';gate.className='race-gate';gate.hidden=true;
 gate.innerHTML='<i aria-hidden="true"></i><span>Enter wormhole <b></b><small>Race 1 lap · Advance to 90%</small></span>';
 const label=gate.querySelector('b'),detail=gate.querySelector('small');
 document.body.append(gate);
 let pressed=false;
 const choose=()=>{if(!gate.hidden){gate.hidden=true;enter();}};
 gate.onclick=choose;
 const key=e=>{if(!gate.hidden&&e.code==='KeyR'&&!e.repeat){e.preventDefault();choose();}};
 window.addEventListener('keydown',key);
 return {
  update(s,eligible){
   gate.hidden=!eligible||!wormholeOpen(s);
   if(gate.hidden)return;
   const value=Math.ceil((s.encounter.wormholeUntil-s.tick)/60)+'s';
   if(label.textContent!==value){
    label.textContent=value;
    detail.textContent='Stage '+s.stage+' · 1 lap to 90%';
   }
   let down=false;
   try{down=Array.from(navigator.getGamepads?.()||[]).some(p=>p?.buttons[2]?.pressed);}catch{}
   if(down&&!pressed)choose();
   pressed=down;
  },
  dispose(){gate.remove();window.removeEventListener('keydown',key);}
 };
}

// A portal with a vanishing point, rotating spiral arms and depth-sorted
// filament rings. Only drawn while changing scenes.
function tunnel(title){
 const screen=document.createElement('section');
 screen.className='race-tunnel';
 screen.innerHTML='<canvas></canvas><div><small>QUANTUM SHEET</small><strong></strong></div>';
 const text=screen.querySelector('strong'),c=screen.querySelector('canvas'),g=c.getContext('2d');
 text.textContent=title;
 document.body.append(screen);
 let raf;
 function paint(t){
  const scale=Math.min(1.5,1200/Math.max(innerWidth,innerHeight));
  const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  g.setTransform(1,0,0,1,w*.5,h*.44);
  g.fillStyle='#030414';g.fillRect(-w,-h,w*2,h*2);
  const r=Math.min(w,h)*.105;
  g.globalCompositeOperation='lighter';
  for(let j=0;j<46;j++){
   const z=1-((j/46+t*.00043)%1),a=z*3.5+t*.00048;
   const radius=r/(z+.016);
   g.lineWidth=Math.min(6,1.3/z);
   g.strokeStyle=j%4?'rgba(69,60,209,.46)':'rgba(46,224,255,.73)';
   g.beginPath();g.ellipse(0,0,radius,radius*.86,a,0,Math.PI*2);g.stroke();
   for(let i=0;i<11;i++){
    const phi=i*2.399+j*7.7+a;
    g.beginPath();g.moveTo(Math.cos(phi)*radius,Math.sin(phi)*radius);
    g.lineTo(Math.cos(phi+.07)*radius*1.31,Math.sin(phi+.07)*radius*1.31);g.stroke();
   }
  }
  g.globalCompositeOperation='source-over';
  if(!calm())raf=requestAnimationFrame(paint);
 }
 paint(0);
 return {close(){cancelAnimationFrame(raf);screen.remove();}};
}

export async function raceTrip(session,hull){
 const s=session.state,info={action:'planet',runId:s.runId,stage:s.stage};
 const verified=!!s.runId;
 const request=async(op,extra={})=>{
  for(let attempt=0;;attempt++){
   try{return await send({...info,op,...extra});}
   catch(e){if(attempt||e.status&&e.status<500&&e.status!==429)throw e;await wait(150);}
  }
 };
 const frame=document.createElement('iframe');
 frame.title='Quantum SheeT · Wormhole race';frame.className='planet-surface';frame.allow='gamepad; fullscreen';
 let screen=tunnel('Entering the circuit'),seq=0,queue=Promise.resolve(),timer,closed=false;
 const started=performance.now();
 if(verified){
  remember(info);
  try{await request('raceStart');}
  catch(e){
   screen.close();
   if(e.status===409){remember(null);return {space:s,finished:false};}
   return {space:await recoverRace(),finished:false};
  }
 }
 return new Promise((resolve,reject)=>{
  async function leave(rank){
   if(closed)return;
   closed=true;clearTimeout(timer);removeEventListener('message',message);
   screen.close();frame.remove();
   screen=tunnel(rank?'Position '+rank+' / 6 · Returning to orbit':'Returning to orbit');
   try{
    try{await queue;}catch{rank=0;}
    await wait(calm()?200:1150);
    if(verified){
     const result=await request(rank?'raceFinish':'raceExit');
     remember(null);resolve(result);
    }else{
     endRace(session.sim,!!rank);
     resolve({finished:!!rank});
    }
   }catch(e){reject(e);}
   finally{screen.close();}
  }
  function message(e){
   if(closed||e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.type!=='quantum-flight')return;
   const {event,drive,rank}=e.data;
   if(event==='ready'){
    clearTimeout(timer);
    timer=setTimeout(()=>leave(0),600000);
    setTimeout(()=>{if(!closed){screen.close();frame.contentWindow?.focus();}},Math.max(0,1050-performance.now()+started));
   }else if(event==='drive'&&verified){
    const n=++seq;
    queue=queue.then(()=>request('raceInput',{seq:n,drive}));
    queue.catch(()=>leave(0));
   }else if(event==='finish')leave(rank);
   else if(event==='exit')leave(0);
  }
  addEventListener('message',message);
  timer=setTimeout(()=>leave(0),22000);
  frame.onerror=()=>leave(0);
  frame.src='/orbit/quantum.html?'+new URLSearchParams({flight:1,stage:s.stage,hull:hull.shipNum,paint:hull.color});
  document.body.append(frame);
 });
}
