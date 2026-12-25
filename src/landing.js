// The browser retains only a recovery handle. All verified state lives on the flight service.
import {readApproach} from './destination.js';
import {missionHull} from './mission.js';
import {loadShipImage} from './ship-image.js';
import {send,shipSprite} from './authority-client.js';
import {playExtractCharge,playExtractDone,playKill,playShard} from './audio.js';
import {approach,LANDING_SECONDS,LANDING_MS} from './approach.js';
import {settings} from './settings.js';
import {storedPilot,pilotFor} from './pilots.js';
import {pageMeter,adopt} from './frame-meter.js';
import {calm as still,shotMs} from './seam.js';
const handle='abyss-expedition-v1';
const enabled=import.meta.env?.VITE_ABYSS_PLANET==='1';
const remember=value=>{try{if(value)sessionStorage.setItem(handle,JSON.stringify(value));else sessionStorage.removeItem(handle);}catch{}};
// The server's receipt for the last planet visit ({shards,items,loot}), for the flight report.
let visitReceipt=null;
export function takeVisitReceipt(){const receipt=visitReceipt;visitReceipt=null;return receipt;}
// Display only. The server validates the session, run and stage on resume.
export function pendingOfferStage(){
 if(!enabled)return 0;
 try{
  const route=JSON.parse(sessionStorage.getItem(handle));
  return route?.op==='offer'&&route.runId&&Number.isSafeInteger(route.stage)&&route.stage>0?route.stage:0;
 }catch{return 0;}
}
export function holdOffer(s){
 if(!enabled||s.coop||s.extract||!s.encounter?.nextStage||s.encounter.phase!=='choice'||s.resumedOffer)return false;
 remember({action:'planet',runId:s.runId,stage:s.encounter.cleared,op:'offer'});
 return true;
}
export async function recoverVisit(fresh=false){
 if(!enabled)return;
 let info;
 try{info=JSON.parse(sessionStorage.getItem(handle));}catch{}
 if(!info?.runId)return;
 try{
  if(info.op==='offer'){
   if(fresh){remember(null);return;}
   const result=await send(info);remember(null);return result.space;
  }
  const v=await send({...info,op:'resume'});
  if(v.space?.runId===info.runId){remember(null);return v.space;}
  document.body.classList.add('planet-active');
  try{return await expedition(info,missionHull(v.ship),v.state.player.heavy?'warden':'scout');}
  finally{document.body.classList.remove('planet-active');}
 }catch(error){
  if([401,403,404,409].includes(error.status)){remember(null);return;}
  throw error;
 }
}
// `pilot` is the chosen pilot's id: the server builds that kit (directive V2.0 package C).
export async function takeOff(session,ship,stage,pilot,rise,prepare){
 const info={action:session.state.coop?'sortie':'planet',runId:session.state.runId,stage};
 if(info.runId){
  remember(info);
  try{
   const confirmed=await send({...info,op:'land',pilot});
   if(confirmed.space){remember(null);return confirmed.space;}
   ship=missionHull(confirmed.ship,session.state);
  }
  catch(error){
   // A lost response can follow a successful landing. Ask the server before resuming.
   try{const result=await send({...info,op:'abort'});remember(null);return result.space;}
   catch{if(error.status>=400&&error.status<500){remember(null);return session.state;}throw error;}
  }
 }
 playExtractCharge();
 return expedition(info,ship,pilot,rise(),prepare);
}
function planetAddress(info,ship,pilot){
 const loadout=pilotFor(pilot).loadout;
 const url=new URL('/orbit/planet.html',location.origin);
 for(const [k,v] of Object.entries({stage:info.stage,hull:ship.shipNum,paint:ship.color,pilot,loadout,run:info.runId}))if(v)url.searchParams.set(k,v);
 if(info.action==='sortie')url.searchParams.set('wing','1')
 if(import.meta.env?.VITE_ABYSS_PWA==='1')url.searchParams.set('rotate','1');
 if(import.meta.env?.VITE_ABYSS_CHASE==='0')url.searchParams.set('ground','classic');
 if(new URLSearchParams(location.search).get('backend')==='webgl')url.searchParams.set('backend','webgl');
 url.searchParams.set('graphics',settings.quality);
 // This host covers the join with a glow and says when the planet is on screen (k9-shown).
 url.searchParams.set('join','1');
 return url;
}
function planetFrame(){
 const frame=document.createElement('iframe');
 frame.title='Planetary expedition';frame.allow='gamepad; fullscreen';frame.className='planet-surface';
 frame.style.visibility='hidden';
 return frame;
}
// The stage loader's first user (directive 5.2): while the planet is still approaching, its page is
// opened out of sight and builds, uploads and compiles its scene. Accepting the landing then finds
// it ready; declining removes it. One warm planet at a time.
let warmPlanet=null;
export function coolPlanet(){
 if(!warmPlanet)return;
 const {frame}=warmPlanet;warmPlanet=null;
 adopt(frame.contentWindow);frame.remove();
}
export function prewarmPlanet(session,ship,stage,loadout){
 if(!enabled||!ship)return;
 const s=session.state,info={action:s.coop?'sortie':'planet',runId:s.runId,stage};
 const key=planetAddress(info,ship,loadout).href;
 if(warmPlanet?.key===key)return;
 coolPlanet();
 const frame=planetFrame(),url=new URL(key);
 url.searchParams.set('warm','1');
 // Keep any debug flag, so the frame-time gate can read the planet's record.
 if(new URLSearchParams(location.search).get('debug')==='1')url.searchParams.set('debug','1');
 // Inert: a page loading out of sight must not take the keyboard from the flight.
 frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;frame.inert=true;frame.style.pointerEvents='none';
 frame.onerror=()=>{if(warmPlanet?.frame===frame)coolPlanet();};
 warmPlanet={frame,key};
 pageMeter().mark('load:planet-host:start');
 frame.src=url.href;document.body.append(frame);
}
// The join between flight and planet (directive E-1 step 3 and 4, section 5.2): the atmosphere's
// glow spreads over the frame as the ship leaves, holds for as long as the planet needs, and
// lifts off the planet's first frames. It is drawn and moved by the compositor only (opacity and
// transform), so it keeps moving while the main thread is busy underneath it.
// The terrain picture of the planet ahead, for the stage's warm-up behind the hub. Null when
// landings are off or the page cannot be read in time; the approach then builds it as before.
// The landing glow's first appearance costs the compositor a frame gap (117 ms measured at the
// start of the dive: its gradients and masks are rastered for the first time). Shown once, all
// but transparent, behind the launch, that cost is paid before the flight is on screen.
let glowPrimed=false;
function primeGlow(){
 if(glowPrimed||!globalThis.document?.body)return;
 glowPrimed=true;
 const glow=document.createElement('div');
 glow.className='planet-dive region-0 primer';glow.setAttribute('aria-hidden','true');glow.innerHTML='<i></i><i></i>';
 document.body.append(glow);setTimeout(()=>glow.remove(),320);
}
export async function approachMap(){
 if(!enabled)return null;
 primeGlow();
 try{
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),1500);
  try{const r=await fetch('/orbit/planet.html',{signal:stop.signal});return r.ok&&!r.redirected?readApproach(await r.text()).terrain||null:null;}
  finally{clearTimeout(timer);}
 }catch{return null;}
}
function atmosphere(stage){
 const glow=document.createElement('div');
 glow.className='planet-dive region-'+((Math.max(1,stage)-1)%3);
 glow.setAttribute('aria-hidden','true');
 glow.innerHTML='<i></i><i></i>';
 document.body.append(glow);
 // E-1 step 3: the glow spreads over the last third of the dive, after the camera has gone down
 // with the ship. Reduced motion: a short cross-fade and nothing else.
 const calm=still(),dive=shotMs('dive',calm);
 if(calm)glow.classList.add('calm');
 const rise=glow.animate([{opacity:0},{opacity:1}],{duration:calm?200:Math.round(dive*.34),delay:calm?0:Math.round(dive*.6),fill:'forwards',easing:'ease-in'});
 return {
  covered:rise.finished.catch(()=>{}),
  lift(){
   // Reduced motion: the planet page skips its film and takes about half a second to draw the ground
   // after it is shown (measured: dark until then), so the glow holds over that and then fades.
   const fade=glow.animate([{opacity:1},{opacity:0}],{duration:calm?260:620,delay:calm?400:0,fill:'both',easing:'ease-out'});
   fade.finished.then(()=>glow.remove(),()=>glow.remove());
  },
  remove(){glow.remove();}
 };
}
function expedition(info,ship,loadout,rising=Promise.resolve(),prepare){
 return new Promise((resolve,reject)=>{
  const url=planetAddress(info,ship,loadout);
  // A planet warmed for exactly this landing is entered; anything else is dropped.
  const warm=warmPlanet?.key===url.href?warmPlanet:null;
  if(warm)warmPlanet=null;else coolPlanet();
  const frame=warm?.frame||planetFrame();
  if(warm){frame.removeAttribute('aria-hidden');frame.removeAttribute('tabindex');frame.inert=false;frame.style.pointerEvents='';frame.onerror=null;}
  let settled=false,prepared=false;
  const glow=atmosphere(info.stage);
  async function ready(ticket){
   if(typeof ticket!=='string'||ticket.length>80)return;
   let ok=true;
   try{
    await rising;
    if(settled)return;
    // Recovery may open from a different hangar selection.
    if(!prepare)await loadShipImage(new Image(),shipSprite(ship));
    // Already drawn under the landing glow; only a recovered visit prepares here.
    if(!settled&&!prepared){prepare?.();prepared=true;}
   }catch{ok=false;}
   if(!settled)frame.contentWindow.postMessage({type:'k9-prepared',ticket,ok},location.origin);
  }
  function close(space,error){
   if(settled)return;
   settled=true;clearTimeout(timer);window.removeEventListener('message',receive);
   if(!shown)glow.remove();
   adopt(frame.contentWindow);
   if(prepared&&!error){
    // The planet's last frame dissolves over the flight, which is already drawing the ship's
    // rise underneath (E-7). Reduced motion keeps the dissolve and drops the camera move.
    frame.style.pointerEvents='none'
    const fade=frame.animate([{opacity:1},{opacity:0}],{duration:still()?220:420,fill:'forwards',easing:'ease-in'})
    fade.finished.then(()=>frame.remove(),()=>frame.remove())
   }else frame.remove();
   if(error){reject(error);return;}
   remember(null);playExtractDone();resolve(space);
  }
  async function rollback(){
   if(settled)return;
   try{close(info.runId?(await send({...info,op:'abort'})).space:null);}
   catch(error){close(null,error);}
  }
  function receive(e){
   if(e.source!==frame.contentWindow||e.origin!==location.origin)return;
   switch(e.data?.type){
    case 'k9-prepare':void ready(e.data.ticket);break;
    case 'k9-hit':playKill(true);break;
    case 'k9-shard':playShard();break;
    case 'k9-inbound':playExtractCharge();break;
    case 'k9-ready':clearTimeout(timer);break;
    case 'k9-loaded':loaded=true;reveal();break;
    case 'k9-entry':playExtractDone();break;
    case 'k9-ascent':playExtractCharge();break;
    case 'k9-space':
     if(info.runId&&e.data.space?.runId!==info.runId)return;
     if(e.data.receipt&&typeof e.data.receipt==='object')visitReceipt=e.data.receipt;
     close(e.data.space);break;
   }
  }
  let risen=false,loaded=false,shown=false;
  const reveal=()=>{if(settled||shown||!risen||!loaded)return;shown=true;frame.style.visibility='visible';frame.focus();glow.lift();
   frame.contentWindow?.postMessage({type:'k9-shown'},location.origin);
   pageMeter().mark('cover:flight-planet:end');pageMeter().mark('cut:planet-reveal:start');
   // The picture now belongs to the planet; the cut is over once the glow has lifted off it.
   setTimeout(()=>pageMeter().mark('cut:planet-reveal:end'),700);};
  const timer=setTimeout(rollback,20000);
  // Fetch the entry page and dependency graph during the existing extraction rise.
  // The planet stays hidden until it has loaded, so its loading card is never seen: the flight's
  // last frame holds instead. A planet page that never reports (an older build, or a failure
  // that needs its own retry screen) is shown after four seconds regardless.
  Promise.all([rising,glow.covered]).then(()=>{
   if(settled)return;
   pageMeter().mark('cut:flight-planet:end');pageMeter().mark('cover:flight-planet:start');
   // Under the glow nothing of the flight can be seen: draw the stage the pilot will return to
   // now, so that work (a new backdrop, new programs) is not waiting at the cut back.
   if(prepare&&!prepared){pageMeter().mark('load:flight-return:start');try{prepare();prepared=true;}catch{}pageMeter().mark('load:flight-return:end');}
   // A warm planet takes the landing only now. Its last programs link under the glow, where the
   // compositor is the only thing moving, not during the ship's rise on this thread.
   // Its frame is shown from here, under the glow, which is opaque and covers the screen: the
   // browser composites only a frame that is visible, and the planet paints every state of its HUD
   // once before it says it has loaded, so the reveal has nothing left to paint. `shown` tells the
   // planet so; it answers with k9-loaded as before.
   if(warm){frame.style.visibility='visible';frame.contentWindow.postMessage({type:'k9-enter',shown:true},location.origin);}
   risen=true;reveal();setTimeout(()=>{loaded=true;reveal();},4000);
  },rollback);

  window.addEventListener('message',receive);frame.onerror=rollback;
  if(!warm){frame.src=url.href;document.body.append(frame);}
 });
}
async function preload(signal){
 const read=async path=>{
  const res=await fetch(path,{signal});
  if(!res.ok||res.redirected)throw Error('Missing landing asset');
  return res;
 };
 const html=await (await read('/orbit/planet.html')).text();
 const {scene,terrain:map}=readApproach(html);
 const assets=[...html.matchAll(/(?:src|href)="(\/orbit\/assets\/[\w.-]+)"/g)].map(m=>m[1]);
 if(!map||!assets.some(a=>a.endsWith('.js'))||!assets.some(a=>a.endsWith('.css')))throw Error('Unknown outpost');
 await Promise.all([...assets,map].map(async path=>{
  const result=await read(path);
  if(result.headers.get('content-type')?.includes('html')||!(await result.arrayBuffer()).byteLength)throw Error('Invalid landing asset');
 }));
 return {scene,map};
}
export function routes({land,advance,returnedStage,holding,warm}){
 const clock=approach(returnedStage);
 const prompt=document.createElement('section');
 prompt.className='planet-route';prompt.hidden=true;
 prompt.setAttribute('aria-label','Planetary approach');
 prompt.innerHTML=`
  <div class="arrival" role="status">
   <span class="kicker">Planet approaching</span>
   <h2></h2>
   <small></small>
  </div>
  <button type="button" aria-label="Cancel landing">
   <span>Cancel landing</span><kbd>C</kbd><strong></strong>
  </button>`;
 const button=prompt.querySelector('button'),time=button.querySelector('strong');
 document.body.append(prompt);
 let prev=0,held=false,skipStage=0,orbitOnly=false,stage=0;
 const label=button.querySelector('span');
 const hide=()=>{if(!prompt.hidden){prompt.hidden=true;document.body.classList.remove('approaching');}prev=0;};
 const globe=document.createElement('div');
 globe.className='kestrel-globe';
 globe.setAttribute('aria-hidden','true');
 let description,displayedLevel=0,motion,passStart=0,passing=false,asset='',checking,blocked=0,lastEvent='';
 function report(reason,level){
  const id=level+'/'+reason;
  if(id===lastEvent)return;
  lastEvent=id;window.dispatchEvent(new CustomEvent('abyss-route',{detail:{level,reason}}));
 }
 function describe(level){
  if(!description||displayedLevel===level)return;
  displayedLevel=level;
  const region=(level-1)%3;
  prompt.querySelector('h2').textContent=[description.title,'Rime III','Cinder VII'][region];
  prompt.querySelector('small').textContent=[description.brief,'Iceworks · Frost barrage · Marshal seal','Smelter · Pyre rush · Pyre heart'][region];
  globe.style.filter=['','hue-rotate(175deg) saturate(.76)','sepia(.65) saturate(2.3)'][region];
 }
 function load(level){
  checking=new AbortController();
  const timer=setTimeout(()=>checking?.abort(),8500);
  preload(checking.signal).then(({scene,map})=>{
   description=scene;describe(level);
   asset=map;globe.style.setProperty('--terrain','url('+map+')');
  },
   ()=>{blocked=level;report('unavailable',level);}).finally(()=>{clearTimeout(timer);checking=null;});
 }
 const reduced=()=>still();
 let diving=false;
 function clearPlanet(){
  motion?.cancel();motion=null;globe.remove();passing=false;diving=false;
 }
 // Landing declined or no longer on offer: the warm planet is not needed.
 const cool=()=>{warmed=0;coolPlanet();};
 let warmed=0;
 function approachPlanet(){
  if(motion){if(motion.playState==='paused')motion.play();return;}
  document.body.append(globe);
  motion=globe.animate([
   {transform:'translate(-12vw,12vh) scale(.26)',offset:0},
   {transform:'translate(-6vw,43vh) scale(.73)',offset:.34},
   {transform:'translate(0,51vh) scale(1)'}
  ],{duration:reduced()?0:LANDING_MS,fill:'forwards'});
 }
 function cancel(){
  if(prompt.hidden)return;
  clock.cancel();skipStage=stage;hide();cool();
  report('cancel',stage);if(orbitOnly){advance(false);return;}
  passing=true;passStart=Math.min(1,Number(motion.currentTime)/LANDING_MS);
  const transform=getComputedStyle(globe).transform;
  motion.cancel();
  motion=globe.animate([{transform},{transform:'translate(18vw,143vh) scale(2)'}],
   {duration:reduced()?0:900,fill:'forwards',easing:'ease-in'});
 }
 button.onclick=cancel;
 const key=e=>{
  if(prompt.hidden||e.repeat||!(e.code==='KeyC'||e.target===button&&e.code==='Space'))return;
  e.preventDefault();e.stopPropagation();cancel();
 };
 window.addEventListener('keydown',key,true);
 return {
  canHold:()=>!passing&&!holding()&&(!stage||stage!==skipStage),
  visual(active){
   if(!motion||prompt.hidden&&!passing&&!diving)return null;
   if(!active)globe.style.visibility='visible';
   // The dive: the planet stays where the count left it while the ship goes down to it.
   if(diving)return {disc:globe,map:asset,fraction:1,pass:0};
   const t=Number(motion.currentTime)||0;
   return {disc:globe,map:asset,fraction:passing?passStart:Math.min(1,t/LANDING_MS),pass:passing?Math.min(1,t/900):0};
  },
  pause(s){motion?.pause();clock.update(performance.now(),s,true,true);hide();},
  update(s,solo,paused,now,reserved=false){
   const e=s.encounter;
   if(s.touring&&s.wing&&e?.phase==='choice'&&!s.extract&&s.tick>=e.finishUntil&&!s.trip){
    if(skipStage===e.cleared){hide();return}
    stage=e.cleared;orbitOnly=true;prompt.hidden=false;prompt.classList.add('orbit-only')
    label.textContent='Skip team landing · '+Math.max(0,Math.ceil((e.finishUntil+480-s.tick)/60))+'s'
    button.setAttribute('aria-label','Skip team landing')
    return
   }
   if(enabled&&solo&&e&&!asset&&!checking&&(s.boss||e.phase==='choice')&&blocked!==s.stage)load(s.stage);
   if(e?.finishUntil>s.tick){hide();return;}
   if(enabled&&solo&&e?.phase==='choice'&&!asset&&!paused&&!s.extract&&!document.hidden&&skipStage!==e.cleared){
    stage=e.cleared;orbitOnly=true;prompt.hidden=false;prompt.classList.add('orbit-only');
    const title=blocked===s.stage?'Landing offline · Continue':'Loading planet · Continue';
    if(label.textContent!==title){label.textContent=title;button.setAttribute('aria-label',title);}
    return;
   }
   if(orbitOnly&&asset&&enabled&&solo&&e?.phase==='choice')hide();
   if(motion){
    if(!solo||s.encounter?.phase!=='choice'||s.encounter.cleared!==stage||s.extract||holding()||s.status!=='active')clearPlanet();
    else if(paused||document.hidden){motion.pause();hide();clock.update(now,s,true,true);return;}
    else if(passing){
     if(motion.playState==='paused')motion.play();
     if(motion.playState==='finished'){clearPlanet();advance(true);}
     return;
    }
   }
   const eligible=enabled&&solo;
   const visible=!prompt.hidden&&!orbitOnly&&stage===s.encounter?.cleared;
   // A search or reservation may end before either pilot accepts. Preserve
   // the solo countdown if this pilot hasn't seen a landing prompt yet.
   const queued=enabled&&!solo&&!s.coop&&!s.wing&&e?.phase==='choice'&&!visible;
   if(queued&&reserved){hide();return;}
   const offer=queued?null:clock.update(now,s,eligible,paused||document.hidden,visible);
   stage=s.encounter?.cleared;
   // Co-op follows the shared clock. When landing is unavailable a solo pilot
   // can still skip the remaining quiet interval or use the dock to extract.
   if(!offer){
    if(motion)clearPlanet();
    if(warmed)cool();
    if(!reserved&&s.encounter?.phase==='choice'&&!s.coop&&!s.wing&&s.encounter.cleared!==skipStage&&
       !s.extract&&!holding()&&!paused&&!document.hidden&&s.status==='active'){
     if(!orbitOnly||prompt.hidden){
      hide();orbitOnly=true;prompt.classList.add('orbit-only');
      label.textContent='Continue flight';button.setAttribute('aria-label','Continue flight');
      prompt.hidden=false;
     }
    }else hide();
    return;
   }
   // A deliberate extraction hold (including warp) takes precedence over descent.
   if(holding()){clock.update(now,s,true,true);hide();return;}
   if(!offer.seconds){
    // The planet is not taken away for the landing: it stays under the dive (E-1) and grows.
    report('land',stage);hide();warmed=0;
    if(motion&&!reduced()){
     diving=true;const transform=getComputedStyle(globe).transform;motion.cancel();
     motion=globe.animate([{transform},{transform:'translate(-8vw,58vh) scale(3.6)'}],{duration:shotMs('dive')*.8,delay:shotMs('dive')*.19,fill:'both',easing:'ease-in'});
    }else clearPlanet();
    void land(offer.stage,storedPilot().id);return;
   }
   if(prompt.hidden){
    describe(stage);report('approach',stage);approachPlanet();
    if(warmed!==stage){warmed=stage;warm?.(stage);}orbitOnly=false;prompt.classList.remove('orbit-only');label.textContent='Cancel landing';
    prompt.hidden=false;document.body.classList.add('approaching');
   }
   if(prev!==offer.seconds){
    prev=offer.seconds;time.textContent='T−0'+prev;
    button.setAttribute('aria-label','Cancel landing, '+prev+' seconds remaining');
    prompt.style.setProperty('--remaining',prev/LANDING_SECONDS);
   }
   let pressed=false;
   try{pressed=!!Array.from(navigator.getGamepads?.()||[]).find(Boolean)?.buttons?.[1]?.pressed;}catch{}
   if(pressed&&!held)cancel();
   held=pressed;
  },
  // Under the glow nothing of the approach can be seen any more.
  release(){if(diving)clearPlanet();},
  dispose(){checking?.abort();clearPlanet();cool();hide();window.removeEventListener('keydown',key,true);prompt.remove();}
 };
}
