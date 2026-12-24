import {drawPortal,primePortal} from './portal-art.js';
import {settings} from './settings.js';
import {stage3d} from './render3d.js';
import {fitFlightViewport} from './render-motion.js';
import {wormholeGate,touchingGate,endRace,wormholeOpen,TICK_HZ} from './abyss-simulation.js';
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
  const reply=await send({action:info.action||'planet',runId:info.runId,stage:info.stage,op:'raceExit'});
  remember(null);return reply.space;
 }catch(e){if([401,403,404,409].includes(e.status)){remember(null);return;}throw e;}
}

// The two full-screen jumps share this larger tunnel texture.
let cloud;
function vortex(){
 if(cloud)return cloud;
 const c=cloud=document.createElement('canvas');c.width=c.height=768;
 const g=c.getContext('2d');g.translate(384,384);
 const field=g.createRadialGradient(0,0,58,0,0,380);
 for(const [stop,color] of [[0,'#070323'],[.115,'#28279c'],[.14,'#ffffff'],[.165,'#63ffff'],[.27,'#4e63eecf'],[.48,'#732cc496'],[1,'#20157000']])field.addColorStop(stop,color);
 g.fillStyle=field;g.fillRect(-384,-384,768,768);g.globalCompositeOperation='lighter';
 let seed=16;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<1550;i++){
  const phi=i%7*.8976+rand()**2*.68,depth=rand(),r=105+depth**2*212;
  g.strokeStyle=i%3?'rgba(55,71,179,.12)':'rgba(91,46,167,.16)';
  g.lineWidth=.25+rand()**4*5;g.beginPath();
  for(let j=0;j<=14;j++){
   const d=r+j*2.6,a=phi+2.7*Math.log(d/100)+.045*Math.sin(d*.06+i);
   g.lineTo(d*Math.cos(a),d*Math.sin(a));
  }
  g.stroke();
 }
 return c;
}
export function wormholeOffer(enter){
 const gate=document.createElement('div'),disc=document.createElement('canvas');
 gate.className='race-gate';disc.className='rift';gate.hidden=disc.hidden=true;
 gate.setAttribute('role','status');document.body.append(gate,disc);
 let primed=false,lastPaint=-Infinity,sampleTick=-1,received=0;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 return {
  update(s,eligible){
   if(!primed&&s.encounter?.phase==='choice'){
    primed=true;primePortal();vortex();
    const link=document.createElement('link');link.rel='prefetch';link.href='/orbit/quantum.html';document.head.append(link);
   }
   disc.hidden=gate.hidden=!eligible||!wormholeOpen(s);
   if(!disc.hidden){
    const now=performance.now();
    if(s.tick!==sampleTick){sampleTick=s.tick;received=now;}
    // Fill the short gaps between server snapshots. The server alone
    // decides contact, including the 15-tick acknowledgement window.
    const tick=s.tick+Math.min(5,(now-received)*TICK_HZ/1000);
    const {x,y,radius}=wormholeGate(s,tick);
    if(disc.width!==448||(!reduced.matches&&now-lastPaint>=33)||disc.dataset.side!==String(s.encounter.gateSide)){
     disc.dataset.side=String(s.encounter.gateSide);
     drawPortal(disc,reduced.matches?0:tick/TICK_HZ,s.encounter.gateSide);
     lastPaint=now;
    }
    function point(x){
     if(stage3d.active)return stage3d.projectGate(x,y);
     const r=document.getElementById('gameCanvas').getBoundingClientRect(),v=fitFlightViewport(r.width,r.height);
     return [r.left+v.x+x*v.scale,r.top+v.y+y*v.scale];
    }
    const [left,top]=point(x);
    const size=Math.abs(point(x+radius)[0]-left)*448/125;
    Object.assign(disc.style,{left:left+'px',top:top+'px',width:size+'px'});
    const hit=touchingGate(s);
    const value=s.coop?(hit?'Waiting for wingmate':'Enter together to race'):'Fly through to race';
    if(gate.textContent!==value)gate.textContent=value;
    // Keep the invitation near the other instruments. The portal passes
    // through the playfield without ever intercepting pointer events.
    gate.style.setProperty('--side',x<360?'72%':'28%');
    if(!s.coop&&hit){disc.hidden=gate.hidden=true;enter();}
   }else if(eligible&&s.core?.sweep){
    gate.hidden=false;
    const warn='DANGER  /  BLACK HOLE '+(s.core.warning?(s.core.side===1?'FROM RIGHT':'FROM LEFT'):'· BREAK AWAY');
    if(gate.textContent!==warn)gate.textContent=warn;
   }
   gate.classList.toggle('danger',disc.hidden&&!!s.core?.sweep);
  },
  dispose(){gate.remove();disc.remove();}
 };
}

// What a finishing place is worth: that share of the wave's quota is skipped.
const SKIP=[0,90,75,60,45,30,15];
const placed=rank=>['','1st','2nd','3rd','4th','5th','6th'][rank]||'';

function tunnel(title,note=''){
 const screen=document.createElement('section');
 screen.className='race-tunnel';
 screen.innerHTML='<canvas></canvas><div><small>QUANTUM SHEET</small><strong></strong><em></em></div>';
 const text=screen.querySelector('strong'),c=screen.querySelector('canvas'),g=c.getContext('2d');
 text.textContent=title;
 const line=screen.querySelector('em');line.textContent=note;line.hidden=!note;
 document.body.append(screen);
 let raf;
 function paint(t){
  const scale=Math.min(1.5,1200/Math.max(innerWidth,innerHeight));
  const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  g.setTransform(1,0,0,1,w*.5,h*.44);
  g.fillStyle='#030414';g.fillRect(-w,-h,w*2,h*2);
  const r=Math.min(w,h)*.09;
  for(let j=0;j<3;j++){
   const u=(j/3+t*.00028)%1,size=r*(3.2+u*u*15);
   g.save();g.rotate(-t*.00038-j*.71);
   g.globalAlpha=j===0?.94:.44*Math.sin(u*Math.PI);
   g.drawImage(vortex(),-size,-size,size*2,size*2);g.restore();
   g.globalCompositeOperation='lighter';
  }
  for(let j=0;j<128;j++){
   const u=(j*.617+t*.00058)%1,a=j*2.4-t*.0002,d=r*(1.4+u*u*9);
   g.strokeStyle=j%3?'#788cff88':'#abffffaa';
   g.lineWidth=u*1.8;g.beginPath();g.moveTo(Math.cos(a)*d,Math.sin(a)*d);
   g.lineTo(Math.cos(a+.012)*d*(1+u*.26),Math.sin(a+.012)*d*(1+u*.26));g.stroke();
  }
  g.globalCompositeOperation='source-over';
  if(!calm())raf=requestAnimationFrame(paint);
 }
 paint(0);
 return {close(){cancelAnimationFrame(raf);screen.remove();}};
}

export async function raceTrip(session,hull){
 const s=session.state,info={action:s.coop?'sortie':'planet',runId:s.runId,stage:s.stage};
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
 let grid;
 if(verified){
  remember(info);
  try{
   grid=await request('raceStart');
   if(grid.space){screen.close();remember(null);return grid;}
  }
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
   screen=rank?tunnel('Finished '+placed(rank)+' of 6',SKIP[rank]+'% of the Stage '+s.stage+' wave skipped'):tunnel('Returning to orbit','No finish · the wave resumes where you left it');
   try{
    try{await queue;}catch{rank=0;}
    await wait(calm()?700:1700);
    if(verified){
     let result=await request(rank?'raceFinish':'raceExit');
     if(result.waiting){screen.close();screen=tunnel('Waiting for wingmate · P'+rank)}
     while(result.waiting){await wait(750);result=await request('raceFinish')}
     remember(null);resolve(result);
    }else{
     endRace(session.sim,!!rank,rank);
     resolve({finished:!!rank,rank});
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
    setTimeout(()=>{if(!closed){screen.close();frame.contentWindow?.focus();frame.contentWindow?.postMessage({type:"quantum-go"},location.origin);}},Math.max(0,1050-performance.now()+started));
   }else if(event==='drive'&&verified){
    const n=++seq;
    queue=queue.then(async()=>{
     const snapshot=await request('raceInput',{seq:n,drive})
     if(snapshot.space&&!closed){leave(0);return}
     if(snapshot.cars&&!closed)frame.contentWindow?.postMessage({type:'wing-grid',snapshot},location.origin)
    });
    queue.catch(()=>leave(0));
   }else if(event==='finish')leave(rank);
   else if(event==='exit')leave(0);
  }
  addEventListener('message',message);
  timer=setTimeout(()=>leave(0),45000);
  frame.onerror=()=>leave(0);
  frame.src='/orbit/quantum.html?'+new URLSearchParams({...(grid?.ships?{seat:grid.seat,ships:JSON.stringify(grid.ships)}:{}),flight:1,graphics:settings.quality,stage:s.stage,hull:hull.shipNum,paint:hull.color});
  document.body.append(frame);
 });
}
