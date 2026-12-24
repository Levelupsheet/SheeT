import {send,shipSprite} from './authority-client.js';
import {motionFrame} from './render-motion.js';
import {updateBackground} from './levels.js';
import {createHud} from './hud.js';
import {playMatch} from './audio.js';
import {haptic} from './controls.js';

const $=id=>document.getElementById(id);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mode=$('wing-mode');
function setQueued(on){
 mode.setAttribute('aria-pressed',String(on));
 mode.textContent=on?'✓ Co-op queue':'Join co-op queue';
}
if(mode)mode.onclick=()=>setQueued(mode.getAttribute('aria-pressed')!=='true');

// One short line for a found match. peer {name, level, shipLevel, ship} is optional:
// older servers send only the stage.
export function peerLine(reply){
 const p=reply&&typeof reply.peer==='object'?reply.peer:null,parts=['Pilot found'];
 const count=v=>Number.isSafeInteger(v)&&v>0;
 if(p){
  const name=typeof p.name==='string'?p.name.replace(/\s+/g,' ').trim().slice(0,18).trim():'';
  if(name)parts.push(name);
  if(count(p.level))parts.push('Lv '+p.level);
  if(count(p.shipLevel))parts.push('Hull Lv '+p.shipLevel);
 }
 if(count(reply?.stage))parts.push('Stage '+reply.stage);
 return parts.join(' · ');
}

// Queued pilots extract automatically after a short, cancellable countdown. It is
// shortened when needed so joining, the 3 s warp and the hand-off fit in the
// server's 30 s offer window.
export const AUTO_EXTRACT_SECONDS=5;
export function autoExtractSeconds(offerAt,now,offerMs=30000){
 return Math.max(1,Math.min(AUTO_EXTRACT_SECONDS,Math.floor((offerAt+offerMs-9000-now)/1000)));
}

// Waiting never pauses the solo simulation. A ticket is bound to both live runs.
let hinted=null;   // the flight whose queue invitation has been shown
export function matchmaking(session){
 const panel=$('wing-panel'),label=$('wing-label'),join=$('wing-join'),solo=$('wing-solo');
 const runId=session.state.runId;
 let searching=mode.getAttribute('aria-pressed')==='true',ticket,phase='',timer,stopped=false,generation=0,card='',alerted=false,offerAt=0,auto=null,wingReady=false,extracting=false,locked=false;
 const request=action=>send({action,runId,...(['accept','ready'].includes(action)?{ticket}:{})});
 let promptTimer;
 function paint(text,button='',cancel=false){
  clearTimeout(promptTimer);panel.classList.remove('queue-hint');
  panel.hidden=false;
  if(label.textContent!==text)label.textContent=text;
  join.hidden=!button;join.textContent=button;solo.hidden=!cancel;
  panel.dataset.phase=phase;
 }
 // Match found: the join button and the dock's Extract button glow and pulse,
 // with a chime and a buzz. CSS drops the pulse under prefers-reduced-motion.
 function matchAlert(on){
  join.classList.toggle('is-match',on);document.body.classList.toggle('wing-match',on);
  if(!on)return;
  playMatch();
  haptic([40,60,40,60,90]);
 }
 function reset(text){
  generation++;clearTimeout(timer);stopAuto();searching=false;ticket=null;phase='';card='';alerted=false;offerAt=0;wingReady=extracting=locked=false;matchAlert(false);
  setQueued(false);
  paint(text,'Join queue');
  if(text==='Solo'){
   // The invitation is shown once a flight. Coming back from a planet or a race it would
   // stack on the wormhole label and the toasts; the pause menu always has it.
   const fresh=hinted!==session.state.runId;hinted=session.state.runId;
   if(!fresh){panel.hidden=true;return;}
   panel.classList.add('queue-hint');
   promptTimer=setTimeout(()=>{panel.hidden=true;panel.classList.remove('queue-hint');},4500);
  }
 }
 // Countdown: 'Extract & join · 5'. Stay solo, or X, cancels; Extract & join skips it.
 function startAuto(done){
  if(auto||stopped)return;
  auto={until:Date.now()+autoExtractSeconds(offerAt||Date.now(),Date.now())*1000,done,clock:setInterval(()=>tickAuto(),200)};
  window.addEventListener('keydown',onKey,true);
  tickAuto();
 }
 function stopAuto(){
  if(!auto)return;
  clearInterval(auto.clock);auto=null;window.removeEventListener('keydown',onKey,true);delete panel.dataset.auto;solo.textContent='Stay solo';
  if(!join.hidden&&join.textContent.startsWith('Extract & join'))join.textContent='Extract & join';
 }
 function tickAuto(){
  if(!auto)return;
  const left=Math.ceil((auto.until-Date.now())/1000);
  if(left<=0){const done=auto.done;stopAuto();done();return;}
  const text='Extract & join · '+left;
  if(join.textContent!==text)join.textContent=text;
  join.hidden=false;solo.hidden=false;if(solo.textContent!=='Cancel · X')solo.textContent='Cancel · X';
  panel.dataset.auto=String(left);
 }
 function onKey(e){if(e.code==='KeyX'&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();solo.onclick?.();}}
 function acceptNow(){stopAuto();paint('Linking pilots');void poll('accept');}
 function extractNow(force=false){
  stopAuto();
  if(extracting||!wingReady||(!force&&session.state.extractReady===false))return;
  extracting=true;clearTimeout(timer);generation++;
  paint('Wing ready · Extracting');
  session.extractForWing();
 }
 const reserved=()=>Boolean(ticket)&&['forming','offer','accepted','extract'].includes(phase);
 async function poll(action='queue',retry=0){
  const id=++generation;clearTimeout(timer);
  try{
   const reply=await request(action);
   if(stopped||id!==generation)return;
   phase=reply.phase;ticket=reply.ticket;
   if(reply.peer||!card)card=peerLine(reply);
   if(phase==='closed'){reset('Match ended');return;}
   if(phase==='forming'){
    paint(card+' · '+(session.state.extractReady?'Waiting for wingmate':session.state.loot<20?'Collect '+(20-session.state.loot)+' ◆':'Clear your stage'),'',true);
   }
   else if(phase==='extract'){
    // Both pilots joined: extract now. If extraction was still locked, update()
    // runs the countdown once it unlocks.
    if(!wingReady){wingReady=true;locked=session.state.extractReady===false;}
    if(!locked){extractNow();if(extracting)return;locked=true;}
    if(!auto)paint(card+' · Extract when ready','',true);
   }
   else if(phase==='offer'){
    if(!offerAt)offerAt=Date.now();
    if(!auto)paint(card,'Extract & join',true);else label.textContent=card;
    if(!alerted){alerted=true;matchAlert(true);if(searching)startAuto(acceptNow);}
   }
   else if(phase==='accepted'){stopAuto();paint(card.replace('Pilot found','Waiting for'), '',true);}
   else paint(session.state.loot<20?'Searching · Need 20 ◆':'Searching for pilot','',true);
   timer=setTimeout(()=>poll(),phase==='search'?1600:phase==='forming'?1000:650);
  }catch(error){
   if(stopped||id!==generation)return;
   if(retry<2&&(!error.status||error.status===429||error.status>=500)){
    if(!auto)paint('Reconnecting to queue','',true);
    timer=setTimeout(()=>poll(action,retry+1),350*(retry+1));
    return;
   }
   void request('leave').catch(()=>{});
   reset(error.status===401?'Sign in again':'Queue offline');
  }
 }
 panel.hidden=false;
 if(session.state.coop){
  setQueued(false);
  phase='joined';paint('Wing connected');
  return {update(s){
   const p=s.wing?.player;
   const w=s.wing;
   const shield=w?.buffs?.shield&&w.shieldHits?' · Shield ×'+w.shieldHits:'';
   const attack=w?.weapon?.kind&&w.weapon.kind!=='blaster'?' · '+w.weapon.kind+' '+w.weapon.level:'';
   const text=p?'Wingmate · Armor '+p.hp+'/'+p.maxHP+shield+attack:'Wingmate left · Solo';
   if(label.textContent!==text)label.textContent=text;
  },stop(){panel.hidden=true;}};
 }
 solo.onclick=()=>{void request('leave').catch(()=>{});reset('Solo');};
 join.onclick=()=>{
  if(!searching){searching=true;setQueued(true);paint('Searching for pilot','',true);void poll();}
  else if(phase==='offer')acceptNow();
  else if(phase==='extract')extractNow(true);
 };
 if(searching){paint('Searching for pilot','',true);void poll();}
 else reset('Solo');
 return {reserved,toggle(){if(extracting)return;if(searching)solo.onclick();else join.onclick();},searching:()=>searching,update(s){
  // Matched while extraction was still locked: count down once it unlocks.
  if(wingReady&&!extracting&&!auto&&s.extractReady&&!stopped){paint(card,'Extract & join',true);startAuto(()=>extractNow(true));}
 },stop(state){
  clearTimeout(promptTimer);panel.classList.remove('queue-hint');stopAuto();stopped=true;clearTimeout(timer);panel.hidden=true;join.onclick=solo.onclick=null;
  join.classList.remove('is-match');document.body.classList.remove('wing-match');
  setQueued(false);
  if(state.status==='extracted'&&ticket&&['extract','accepted'].includes(phase))return request;
  if(searching)void request('leave').catch(()=>{});
 }};
}

export async function rendezvous(request){
 const panel=$('transfer'),message=$('transfer-message'),cancel=$('transfer-cancel');
 let cancelled=false;
 message.textContent='Cargo secured · Waiting for wingmate';
 panel.hidden=false;cancel.disabled=false;
 cancel.onclick=()=>{cancelled=true;};
 try{
  for(let attempt=0;attempt<36&&!cancelled;attempt++){
   cancel.disabled=true;
   let reply;
   try{reply=await request('ready');}catch{reply=await request('ready');}
   if(reply.phase==='joined')return reply.state;
   if(reply.phase!=='waiting')break;
   message.textContent='Stage '+reply.stage+' · Waiting for wingmate';
   cancel.disabled=false;
   await wait(500);
  }
 }catch{/* A lost match still has a settled solo receipt. */}
 finally{panel.hidden=true;cancel.onclick=null;}
 void request('leave').catch(()=>{});
 return null;
}

export function wingVisuals(state){
 if(!state.wing)return state;
 const wing=state.wing;
 // The teammate has a separate projectile stream. Negative IDs prevent interpolation collisions.
 const merge=key=>state[key].concat(wing[key].map(e=>({...e,id:-e.id})));
 return {...state,ally:allyView(wing),bullets:merge('bullets'),missiles:merge('missiles')};
}
// What the renderer needs to dress the wingmate like the pilot. The server sends
// player (box, hp, hurt), beam and extract today; buffs, shieldHits, immuneSeconds
// and weapon are used when it also sends them, at wing level or inside player.
export function allyView(wing){
 const p=wing.player,pick=key=>wing[key]??p[key];
 const buffs=pick('buffs'),shieldHits=pick('shieldHits');
 return {...p,image:shipSprite(wing.ship),beam:wing.beam??null,extract:wing.extract??null,
  buffs:buffs?{...buffs,shield:shieldHits===0?0:buffs.shield}:null,shieldHits:shieldHits??null,
  immuneSeconds:pick('immuneSeconds')||0,weapon:pick('weapon')??null};
}

export function offerSpectate(report,state,draw,leave,themeFor){
 const button=document.createElement('button');
 button.className='primary';button.textContent='Spectate';
 report.querySelector('.run-actions').prepend(button);
 button.onclick=async()=>{
  button.disabled=true;
  const exit=$('watch-exit'),hud=createHud();
  let done=false,frame,previous,sample,at,level;
  function stop(){
   if(done)return;
   done=true;cancelAnimationFrame(frame);exit.hidden=true;exit.onclick=null;
   hud.hide();document.body.classList.remove('spectating');
   document.removeEventListener('visibilitychange',stop);
   leave();
  }
  function paint(now){
   if(done)return;
   if(sample)draw(sample(now-at),now,shipSprite(previous.ship));
   frame=requestAnimationFrame(paint);
  }
  // The wingmate's instruments, read only: the dock, pause and queue stay hidden.
  report.hidden=true;document.body.classList.add('playing','spectating');exit.hidden=false;exit.onclick=stop;
  exit.textContent='Watching wingmate   ↩ Hangar';hud.show();
  document.addEventListener('visibilitychange',stop);
  frame=requestAnimationFrame(paint);
  try{
   while(!done){
    const sentAt=performance.now();
    const result=await send({action:'watch',runId:state.runId});
    if(done||result.phase!=='watch')break;
    const next=result.state,now=performance.now();
    if(level!==next.stage){
     if(level)hud.stage(next.stage);
     level=next.stage;updateBackground(themeFor(level),level);
    }
    if(next.pickup&&next.pickup.seq!==previous?.pickup?.seq&&previous)hud.pickup(next.pickup.kind,next.pickup.level);
    hud.update(next);
    sample=motionFrame(previous||next,next,at?now-at:100);
    previous=next;at=now;
    // Ask again as soon as 75 ms have passed since the last request.
    await wait(Math.max(0,75-(performance.now()-sentAt)));
   }
  }catch{/* Return to the hangar when the peer disconnects. */}
  finally{stop();}
 };
}
