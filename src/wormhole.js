import {drawPortal,primePortal} from './portal-art.js';
import {wormholeName} from './wormhole-names.js';
import {settings} from './settings.js';
import {stage3d} from './render3d.js';
import {fitFlightViewport} from './render-motion.js';
import {wormholeGate,touchingGate,endRace,wormholeOpen,TICK_HZ,GATE_OPENING} from './abyss-simulation.js';
import {send} from './authority-client.js';
import {SKIP,placed,finishFacts} from './race-result.js';
import {adopt} from './frame-meter.js';
// Styles load in the built page only (Vite sets import.meta.env): node tests import this module,
// some with a stand-in document. The sheet is a same-origin file, so the page's CSP allows it.
if(import.meta.env)import('./flight-v13.css').catch(()=>{});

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
// Fetch the race's page, scripts and styles while the pilot is still flying toward the gate,
// so entering the wormhole waits on the graphics card and not on the network. Nothing runs here.
let warmed=false;
async function warmRace(){
 if(warmed)return;warmed=true;
 try{
  const page='/orbit/quantum.html',r=await fetch(page,{credentials:'same-origin'});
  if(!r.ok)return;
  const doc=new DOMParser().parseFromString(await r.text(),'text/html');
  for(const n of doc.querySelectorAll('script[type=module][src],link[rel=modulepreload][href],link[rel=stylesheet][href]')){
   const url=new URL(n.getAttribute('src')||n.getAttribute('href'),new URL(page,location.href));
   if(url.origin!==location.origin)continue;
   const link=document.createElement('link'),style=n.getAttribute('rel')==='stylesheet';
   link.rel=style?'preload':'modulepreload';if(style)link.as='style';
   if(n.hasAttribute('crossorigin'))link.crossOrigin='anonymous';
   link.href=url.href;document.head.append(link);
  }
 }catch{}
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
    void warmRace();
   }
   disc.hidden=gate.hidden=!eligible||!wormholeOpen(s);
   if(!disc.hidden){
    const now=performance.now();
    if(s.tick!==sampleTick){sampleTick=s.tick;received=now;}
    // Fill the short gaps between server snapshots. The server alone
    // decides contact, including the 15-tick acknowledgement window.
    const tick=s.tick+Math.min(5,(now-received)*TICK_HZ/1000);
    const mouth=wormholeGate(s,tick),{x,y,radius}=mouth;
    // Shut for its first second (gate.opening): small and dim, growing until it can be entered.
    const shut=!!mouth.opening,k=shut?1-mouth.opensIn/GATE_OPENING:1,grow=reduced.matches?1:.3+.7*k*k*(3-2*k);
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
    const size=Math.abs(point(x+radius)[0]-left)*448/125*grow;
    disc.classList.toggle('opening',shut);gate.classList.toggle('opening',shut);
    Object.assign(disc.style,{left:left+'px',top:top+'px',width:size+'px'});
    const hit=touchingGate(s);
    const value=shut?'Opening · it cannot be entered yet':s.coop?(hit?'Waiting for wingmate':'Enter together to race'):'Fly in to race · skip up to 90% of this wave';
    if(gate.textContent!==value)gate.textContent=value;
    // How long the mouth stays open, drawn by the style sheet so a screen reader is not told every second.
    // While it is shut the count has not started: gate.opensIn, not the seconds to wormholeUntil.
    const open=shut?'opens in '+Math.max(1,Math.ceil(mouth.opensIn/TICK_HZ))+'s':Math.max(0,Math.ceil(((s.encounter.wormholeUntil||0)-s.tick)/TICK_HZ))+'s';
    if(gate.dataset.left!==open)gate.dataset.left=open;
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

// The finish is called over the last frame of the race before the tunnel takes over.
function finishCard(rank,data,stage){
 const card=document.createElement('section'),facts=finishFacts(rank,data);
 card.className='race-finish';card.setAttribute('role','status');
 card.innerHTML='<div><small>FINISH</small><strong></strong><span></span><em></em></div>';
 card.querySelector('strong').textContent=placed(rank);
 card.querySelector('span').textContent=['of 6',facts.time,facts.gap].filter(Boolean).join(' · ');
 card.querySelector('em').textContent=SKIP[rank]+'% of the Stage '+stage+' wave skipped';
 card.dataset.place=rank;
 document.body.append(card);
 return {close(){card.remove();}};
}

function tunnel(title,note='',kicker=''){
 const screen=document.createElement('section');
 screen.className='race-tunnel';
 screen.innerHTML='<canvas></canvas><div><small></small><strong></strong><em></em></div>';
 const text=screen.querySelector('strong'),c=screen.querySelector('canvas'),g=c.getContext('2d');
 text.textContent=title;
 {const top=screen.querySelector('small');top.textContent=kicker;top.hidden=!kicker;}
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
 return {close(){cancelAnimationFrame(raf);screen.remove();},
  say(title,note=''){text.textContent=title;line.textContent=note;line.hidden=!note;}};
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
 frame.title='Wormhole race';frame.className='planet-surface';frame.allow='gamepad; fullscreen';
 // The tunnel carries the stage and the name of the wormhole that opened on it.
 let screen=tunnel(wormholeName(s.stage),'','Stage '+s.stage),seq=0,queue=Promise.resolve(),timer,closed=false;
 const started=performance.now();
 // The race page names the version of its race rules; it is passed on only to a server that
 // named its own at the start, so this page still works against a server from before the tag.
 let grid,rules,stale=false;
 const tag=()=>grid?.rules&&rules?{rules}:{};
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
  async function leave(rank,data){
   if(closed)return;
   closed=true;clearTimeout(timer);removeEventListener('message',message);adopt(frame.contentWindow);
   const lost=()=>stale?tunnel('The game was updated','Reload the page to race this wormhole · the wave resumes where you left it'):tunnel('Returning to orbit','No finish · the wave resumes where you left it');
   const home=r=>tunnel('Finished '+placed(r)+' of 6',SKIP[r]+'% of the Stage '+s.stage+' wave skipped');
   // A finish is called over the last frame of the race, then the tunnel carries it home.
   let card=rank?finishCard(rank,data,s.stage):null;
   screen.close();
   if(!card){frame.remove();screen=lost();}
   try{
    const shown=wait(card?(calm()?1100:1700):(calm()?700:1700));
    try{await queue;}catch{rank=0;}
    await shown;
    frame.remove();
    if(card){card.close();card=null;screen=rank?home(rank):lost();await wait(calm()?300:500);}
    if(verified){
     let result=await request(rank?'raceFinish':'raceExit',tag());
     // The place awarded is the server's. Say so if it differs from the one called at the line.
     if(rank&&result.rank&&result.rank!==rank&&!result.waiting){rank=result.rank;screen.say('Finished '+placed(rank)+' of 6',SKIP[rank]+'% of the Stage '+s.stage+' wave skipped');await wait(900);}
     if(result.waiting){screen.close();screen=tunnel('Waiting for wingmate · P'+rank)}
     while(result.waiting){await wait(750);result=await request('raceFinish',tag())}
     remember(null);resolve(result);
    }else{
     endRace(session.sim,!!rank,rank);
     resolve({finished:!!rank,rank});
    }
   }catch(e){reject(e);}
   finally{card?.close();frame.remove();screen.close();}
  }
  function message(e){
   if(closed||e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.type!=='quantum-flight')return;
   const {event,drive,rank}=e.data;
   if(typeof e.data.rules==='string'&&/^[a-z0-9-]{1,40}$/.test(e.data.rules))rules=e.data.rules;
   if(event==='ready'){
    clearTimeout(timer);
    timer=setTimeout(()=>leave(0),600000);
    setTimeout(()=>{if(!closed){screen.close();frame.contentWindow?.focus();frame.contentWindow?.postMessage({type:"quantum-go"},location.origin);}},Math.max(0,1500-performance.now()+started));
   }else if(event==='drive'&&verified){
    const n=++seq;
    queue=queue.then(async()=>{
     const snapshot=await request('raceInput',{seq:n,drive,...tag()})
     if(snapshot.space&&!closed){leave(0);return}
     if(snapshot.cars&&!closed)frame.contentWindow?.postMessage({type:'wing-grid',snapshot},location.origin)
    });
    queue.catch(e=>{stale=e?.reason==='race-rules';leave(0);});
   }else if(event==='finish')leave(Number.isInteger(rank)&&rank>=1&&rank<=6?rank:0,e.data);
   else if(event==='exit')leave(0);
  }
  addEventListener('message',message);
  timer=setTimeout(()=>leave(0),45000);
  frame.onerror=()=>leave(0);
  frame.src='/orbit/quantum.html?'+new URLSearchParams({...(grid?.ships?{seat:grid.seat,ships:JSON.stringify(grid.ships)}:{}),flight:1,...(Number.isInteger(grid?.layout)?{layout:grid.layout}:{}),graphics:settings.quality,stage:s.stage,hull:hull.shipNum,paint:hull.color});
  document.body.append(frame);
 });
}
