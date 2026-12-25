import {drawPortal,primePortal} from './portal-art.js';
import {wormholeName,wormholeHue} from './wormhole-names.js';
import {calm as still,iris,irisOpen,irisShut} from './seam.js';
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
const calm=()=>still();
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
// The gate's gas and stream (portal-art.js) and the tunnel above are drawn on three canvases of
// their own at the route window, the moment the guardian dies. Their paints (a two-point gradient
// with eleven stops, one with seven, a stroke filled by a gradient) each had a program built for
// them in the browser's GPU process at that first use: frames of 100 and 270 ms with no long task
// (qa/v30, a trace of the flight). Called behind the launch (flight-prime.js), this uses the same
// three kinds of paint once, on one small canvas that is on the page for those frames (a corner,
// one hundredth opacity) and is then let go: the programs are kept by the browser, so the sheets
// themselves are still drawn at the route window, without the wait.
// The sheets are not drawn here. Drawn at the launch (tried: read back, and shown), they cost the
// planet's descent film a frame of 50 to 120 ms about 70 s later, in seven runs of seven.
// `pause` resolves on the next frame.
export async function primeWormholeArt(pause){
 const probe=document.createElement('canvas');probe.width=probe.height=320;
 probe.setAttribute('aria-hidden','true');
 probe.style.cssText='position:fixed;left:0;top:0;width:320px;height:320px;opacity:.01;pointer-events:none;z-index:2147483000';
 const g=probe.getContext('2d');
 if(!g)return;
 document.body.append(probe);
 const stops=n=>{const list=[];for(let i=0;i<n;i++)list.push([i/(n-1),i%2?'#43ecff':'#3241bf88']);return list;};
 const spiral=(count,style)=>{
  for(let i=0;i<count;i++){
   g.strokeStyle=style(i);g.globalAlpha=.2+.05*(i%5);g.lineWidth=.5+i%4;g.beginPath();
   for(let j=0;j<=14;j++){const r=20+j*8,a=i+2.3*Math.log(r/80);g.lineTo(r*Math.cos(a),r*Math.sin(a));}
   g.stroke();
  }
  g.globalAlpha=1;
 };
 try{
  // As the gas and the tunnel: a ring-to-ring gradient over the whole sheet, then arms added to it.
  for(const count of [11,7]){
   g.setTransform(1,0,0,1,160,160);g.globalCompositeOperation='source-over';g.clearRect(-160,-160,320,320);
   const field=g.createRadialGradient(0,0,count,0,0,158);
   for(const [at,color] of stops(count))field.addColorStop(at,color);
   g.fillStyle=field;g.fillRect(-160,-160,320,320);
   g.globalCompositeOperation='lighter';spiral(24,i=>i%4?'#36eaff':'#c96dff');
   await pause();await pause();
  }
  // As the stream: curved trails, each stroked with its own fade.
  g.setTransform(1,0,0,1,160,320);g.globalCompositeOperation='source-over';g.clearRect(-160,-320,320,320);
  for(let i=0;i<24;i++){
   const x=(i-12)*9,y=-60-i*9,trail=g.createLinearGradient(0,y,0,0);
   trail.addColorStop(0,'#4860ff00');trail.addColorStop(.68,i%3?'#47eaff35':'#a371ff30');trail.addColorStop(1,'#dfffff03');
   g.strokeStyle=trail;g.lineWidth=1+i%8;g.beginPath();g.moveTo(x*.6,y);g.quadraticCurveTo(x*1.6,-100,x,0);g.stroke();
  }
  await pause();await pause();
 }finally{probe.remove();probe.width=probe.height=0;}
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
 let primed=false,lastPaint=-Infinity,sampleTick=-1,received=0,hue=0;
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
    if(hue!==s.stage){hue=s.stage;disc.style.setProperty('--hue',wormholeHue(s.stage)+'deg');}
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
    // The mouth stays on the field while the ship turns into it (follow); only its label leaves.
    if(!s.coop&&hit){gate.hidden=true;enter();}
   }else if(eligible&&s.core?.sweep){
    gate.hidden=false;
    const warn='DANGER  /  BLACK HOLE '+(s.core.warning?(s.core.side===1?'FROM RIGHT':'FROM LEFT'):'· BREAK AWAY');
    if(gate.textContent!==warn)gate.textContent=warn;
   }
   gate.classList.toggle('danger',disc.hidden&&!!s.core?.sweep);
  },
  // The entry shot: keep the mouth where the moving camera now sees it. Null takes it away.
  follow(s){
   if(!s){disc.hidden=true;return;}
   let mouth;
   try{mouth=wormholeGate(s,s.tick);}catch{disc.hidden=true;return;}
   const at=stage3d.active?stage3d.projectGate(mouth.x,mouth.y):null,edge=at&&stage3d.projectGate(mouth.x+mouth.radius,mouth.y);
   if(!at)return;
   disc.hidden=false;
   Object.assign(disc.style,{left:at[0]+'px',top:at[1]+'px',width:Math.abs(edge[0]-at[0])*448/125+'px'});
  },
  dispose(){gate.remove();disc.remove();}
 };
}

// G-7: the finish is called in the game's display face over a picture that is still moving: first
// the race's own run to the exit, then the tunnel home. It never sits on a frozen frame.
function finishCard(rank,data,stage){
 const card=document.createElement('section');
 card.className='race-finish';card.setAttribute('role','status');
 card.style.setProperty('--hue',wormholeHue(stage)+'deg');
 card.innerHTML='<div><small>FINISH</small><strong></strong><span></span><em></em></div>';
 const say=place=>{
  // The time is the race's own clock at the line, in the race HUD's format (race-result.js).
  const facts=finishFacts(place,place===rank?data:{time:data?.time});
  card.querySelector('strong').textContent=placed(place);
  card.querySelector('span').textContent=['of 6',facts.time,facts.gap].filter(Boolean).join(' · ');
  card.querySelector('em').textContent=SKIP[place]+'% of the Stage '+stage+' wave skipped';
  card.dataset.place=place;
 };
 say(rank);
 document.body.append(card);
 return {say,note(text){card.querySelector('em').textContent=text;},
  // The card lifts off as the ship bursts from the far mouth.
  leave(){
   if(!card.isConnected)return;
   const out=card.animate(calm()?[{opacity:1},{opacity:0}]:[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-18px) scale(1.04)'}],{duration:calm()?160:260,easing:'ease-in',fill:'forwards'});
   out.finished.then(()=>card.remove(),()=>card.remove());
  },
  close(){card.remove();}};
}

// The tunnel is the loader and the shot (G-1): it grows out of the gate's mouth, carries the stage
// and the wormhole's name in that wormhole's colours, shows the load as the light at its far end
// coming closer, and opens onto the race when the race is ready. Its motion while a page loads is
// the compositor's (transform and opacity): the main thread is busy then. Never a text card.
function tunnel(title,note='',kicker='',{stage=0,origin=null,delay=0,fade=0,under=false}={}){
 const screen=document.createElement('section');
 screen.className='race-tunnel';
 screen.innerHTML='<span class="view"><canvas></canvas></span><span class="over"><i class="far" aria-hidden="true"></i><div><small></small><strong></strong><em></em></div></span>';
 const words=screen.querySelector('div'),text=screen.querySelector('strong'),c=screen.querySelector('canvas'),g=c.getContext('2d'),far=screen.querySelector('.far');
 if(stage)screen.style.setProperty('--hue',wormholeHue(stage)+'deg');
 text.textContent=title;words.hidden=!title&&!note&&!kicker;
 {const top=screen.querySelector('small');top.textContent=kicker;top.hidden=!kicker;}
 const line=screen.querySelector('em');line.textContent=note;line.hidden=!note;
 if(calm())screen.classList.add('calm');
 if(origin)screen.classList.add('entry');
 // The tunnel home passes under the finish card, which stays readable until the far mouth opens.
 if(under)screen.classList.add('under');
 document.body.append(screen);
 // In: out of the mouth the ship flew into (a circle opening from that point), or a short fade.
 let arrived=Promise.resolve();
 // A round mouth at a point of the screen. With motion on, the tunnel's box is a disc about the
 // middle of the view from the moment it is made, wide enough to hold the whole view, with the
 // picture held in place inside it; a mouth is that disc scaled about the point (it stays round and
 // closes on the point). Only transforms move, so the compositor carries it (an animated clip-path is
 // repainted on the main thread at every frame), and nothing is laid out again when a mouth starts
 // Only the canvas is held in place (it is a texture: enlarging it inside the disc costs nothing);
 // the far light and the words ride with the disc, because enlarging them made the compositor draw
 // them again at each new size (three gaps of 50 to 83 ms in one collapse, measured).
 const view=screen.querySelector('.view'),over=screen.querySelector('.over');
 let fit=null;
 function aim(point){
  if(!fit)return;
  const {w,h,reach}=fit,x=Math.round(point?point[0]:w*.5),y=Math.round(point?point[1]:h*.44);
  screen.style.transformOrigin=(reach-w/2+x)+'px '+(reach-h/2+y)+'px';view.style.transformOrigin=x+'px '+y+'px';
 }
 function lay(){
  const w=document.documentElement.clientWidth,h=document.documentElement.clientHeight,reach=Math.ceil(Math.hypot(w,h)/2)+2,s=screen.style;
  fit={w,h,reach};
  s.left=w/2-reach+'px';s.top=h/2-reach+'px';s.right=s.bottom='auto';s.width=s.height=reach*2+'px';s.borderRadius='50%';
  for(const v of [view.style,over.style]){v.left=reach-w/2+'px';v.top=reach-h/2+'px';v.right=v.bottom='auto';v.width=w+'px';v.height=h+'px';}
  aim(null);
 }
 if(!calm()){lay();addEventListener('resize',lay);}
 if(origin&&!calm()){
  const open=iris(irisOpen),timing={duration:440,delay,fill:'backwards'},free=()=>aim(null);
  aim(origin);
  view.animate(open.picture,timing);
  screen.animate([{opacity:.5},{opacity:1,offset:.4},{opacity:1}],timing);
  arrived=screen.animate(open.disc,timing).finished.catch(()=>{}).then(free);
 }else if(origin||fade){
  arrived=screen.animate([{opacity:0},{opacity:1}],{duration:fade||200,delay,fill:'backwards'}).finished.catch(()=>{});
 }
 let raf,gone=false,level=.22,approach=null;
 // The load, in the tunnel's own motion: the far light comes closer at each step the race reports
 // and creeps between them, so it is never still and never a number.
 function progress(to){
  if(gone||to<=level)return;
  let from=level;
  if(approach){
   const t=approach.effect?.getComputedTiming?.().progress;
   if(typeof t==='number')from=approach.from+(approach.to-approach.from)*(1-(1-t)**2);
   approach.run.cancel();
  }
  level=to;
  const run=far.animate([{transform:'scale('+from+')',easing:'cubic-bezier(.33,1,.68,1)'},{transform:'scale('+to+')'}],{duration:to>=1?320:3600,fill:'both'});
  approach={run,from,to,effect:run.effect};
 }
 function paint(t){
  const scale=Math.min(1.5,1200/Math.max(innerWidth,innerHeight));
  const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  g.setTransform(1,0,0,1,w*.5,h*.44);
  g.fillStyle='#030414';g.fillRect(-w,-h,w*2,h*2);
  const r=Math.min(w,h)*.09;
  // The ground of the picture is two copies of the vortex half a turn of the loop apart, each at
  // full strength in the middle of its growth and at nothing where it starts again, so the loop has
  // no seam (one copy at constant strength jumped from its largest to its smallest every 3.6 s).
  for(let j=-1;j<3;j++){
   const u=((j<0?.5:j/3)+t*.00028)%1,size=r*(3.2+u*u*15);
   g.save();g.rotate(-t*.00038-(j<0?1.9:j*.71));
   g.globalAlpha=j<1?.94*Math.sin(u*Math.PI)**2:.44*Math.sin(u*Math.PI);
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
  if(!calm()&&!gone)raf=requestAnimationFrame(paint);
 }
 paint(0);progress(.5);
 const close=()=>{gone=true;cancelAnimationFrame(raf);removeEventListener('resize',lay);screen.remove();};
 const leave=(frames,ms)=>{
  if(gone)return Promise.resolve();
  screen.style.pointerEvents='none';
  const out=screen.animate(frames,{duration:ms,fill:'forwards'});
  return out.finished.then(close,close);
 };
 return {close,arrived,progress,
  say(title,note=''){text.textContent=title;line.textContent=note;line.hidden=!note;words.hidden=false;},
  // The far end opens: the camera goes through the light on to whatever is underneath.
  open(){return leave(calm()?[{opacity:1},{opacity:0}]:[{transform:'scale(1)',opacity:1,easing:'cubic-bezier(.6,0,.9,.4)'},{transform:'scale(3.4)',opacity:0}],calm()?220:420);},
  // The mouth collapses behind the ship: the tunnel shrinks to a point where the ship came out.
  collapse(point,ms=700){
   if(calm()||!point||!fit)return leave([{opacity:1},{opacity:0}],220);
   aim(point);
   const shut=iris(irisShut);
   view.animate(shut.picture,{duration:ms,fill:'forwards'});
   over.animate([{opacity:1},{opacity:0}],{duration:ms*.3,fill:'forwards'});
   screen.animate([{opacity:1},{opacity:1,offset:.78},{opacity:.6}],{duration:ms,fill:'forwards'});
   return leave(shut.disc,ms);
  }};
}

export async function raceTrip(session,hull,{origin=null}={}){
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
 // The tunnel carries the stage and the name of the wormhole that opened on it. It grows out of
 // the gate while the flight plays the ship's turn into it (ENTRY_MS of the entry shot).
 const ENTRY_MS=origin&&!calm()?300:0;
 let screen=tunnel(wormholeName(s.stage),'','Stage '+s.stage,{stage:s.stage,origin,delay:ENTRY_MS}),seq=0,queue=Promise.resolve(),timer,closed=false;
 const started=performance.now();
 // The race page is opened once the tunnel covers the field: its start-up holds this thread, and
 // the entry shot must not stall under it.
 const covered=origin?Promise.all([screen.arrived,wait(ENTRY_MS+460)]):Promise.resolve();
 // The race page names the version of its race rules; it is passed on only to a server that
 // named its own at the start, so this page still works against a server from before the tag.
 let grid,rules,stale=false;
 const tag=()=>grid?.rules&&rules?{rules}:{};
 if(verified){
  remember(info);
  try{
   grid=await request('raceStart');
   if(grid.space){await covered;remember(null);return {...grid,cover:{open:point=>screen.collapse(point)}};}
  }
  catch(e){
   await covered;
   const cover={open:point=>screen.collapse(point)};
   if(e.status===409){remember(null);return {space:s,finished:false,cover};}
   try{return {space:await recoverRace(),finished:false,cover};}catch(error){screen.close();throw error;}
  }
 }
 await covered;
 return new Promise((resolve,reject)=>{
  async function leave(rank,data){
   if(closed)return;
   closed=true;clearTimeout(timer);removeEventListener('message',message);adopt(frame.contentWindow);
   // G-7. A finish: the card, over the race still flying to its exit and then over the tunnel home.
   // No finish: the short form, one line saying the wave resumes where it was left.
   const card=rank?finishCard(rank,data,s.stage):null;
   const entry=screen;
   const home=card?tunnel('','','',{stage:s.stage,fade:calm()?200:360,delay:calm()?500:820,under:true}):
    stale?tunnel('The game was updated','Reload the page to race this wormhole · the wave resumes where you left it','',{stage:s.stage,fade:200}):
    tunnel('Returning to orbit','No finish · the wave resumes where you left it','',{stage:s.stage,fade:200});
   screen=home;home.progress(.8);
   let handed=false;
   try{
    // The race's page goes once the tunnel home has covered it.
    home.arrived.then(()=>{entry.close();frame.remove();});
    const shown=wait(card?(calm()?1100:1500):stale?1700:(calm()?600:900));
    try{await queue;}catch{rank=0;card?.note('Not recorded · the wave resumes where you left it');}
    let result;
    if(verified){
     result=await request(rank?'raceFinish':'raceExit',tag());
     // The place awarded is the server's. Say so if it differs from the one called at the line.
     if(card&&rank&&result.rank&&result.rank!==rank&&!result.waiting){rank=result.rank;card.say(rank);await wait(900);}
     if(result.waiting)card?.note('Waiting for wingmate · P'+rank);
     while(result.waiting){await wait(750);result=await request('raceFinish',tag())}
     remember(null);
    }else{
     endRace(session.sim,!!rank,rank);
     result={finished:!!rank,rank};
    }
    await Promise.all([shown,home.arrived]);
    handed=true;
    // The flight takes the picture back: it opens this cover once its field has drawn.
    resolve({...result,cover:{open(point,ms){card?.leave();home.progress(1);return home.collapse(point,ms);}}});
   }catch(e){reject(e);}
   finally{if(!handed){card?.close();frame.remove();entry.close();home.close();}}
  }
  function message(e){
   if(closed||e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.type!=='quantum-flight')return;
   const {event,drive,rank}=e.data;
   if(typeof e.data.rules==='string'&&/^[a-z0-9-]{1,40}$/.test(e.data.rules))rules=e.data.rules;
   if(event==='ready'){
    clearTimeout(timer);
    timer=setTimeout(()=>leave(0),600000);
    // A shot has a minimum length (1.5 s); then the far end opens on to the grid as it is released.
    setTimeout(()=>{if(!closed){screen.progress(1);void screen.open();frame.contentWindow?.focus();frame.contentWindow?.postMessage({type:"quantum-go"},location.origin);}},Math.max(0,1500-performance.now()+started));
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
  frame.onload=()=>screen.progress(.72);
  frame.src='/orbit/quantum.html?'+new URLSearchParams({...(grid?.ships?{seat:grid.seat,ships:JSON.stringify(grid.ships)}:{}),flight:1,...(Number.isInteger(grid?.layout)?{layout:grid.layout}:{}),graphics:settings.quality,stage:s.stage,hull:hull.shipNum,paint:hull.color});
  document.body.append(frame);
 });
}
