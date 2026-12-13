import {send,shipSprite} from './authority-client.js';
import {motionFrame} from './render-motion.js';
import {updateBackground} from './levels.js';
import {createHud} from './hud.js';
import {playMatch} from './audio.js';
import {settings} from './settings.js';

const $=id=>document.getElementById(id);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mode=$('wing-mode');
if(mode)mode.onclick=()=>{
 const on=mode.getAttribute('aria-pressed')!=='true';
 mode.setAttribute('aria-pressed',String(on));
 mode.textContent=on?'✓ Co-op queue':'Join co-op queue';
};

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

// Waiting never pauses the solo simulation. A ticket is bound to both live runs.
export function matchmaking(session){
 const panel=$('wing-panel'),label=$('wing-label'),join=$('wing-join'),solo=$('wing-solo');
 const runId=session.state.runId;
 let searching=mode.getAttribute('aria-pressed')==='true',ticket,phase='',timer,stopped=false,generation=0,card='',alerted=false;
 const request=action=>send({action,runId,...(['accept','ready'].includes(action)?{ticket}:{})});
 function paint(text,button='',cancel=false){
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
  try{if(settings.haptics)navigator.vibrate?.([40,60,40,60,90]);}catch{}
 }
 function reset(text){
  generation++;clearTimeout(timer);searching=false;ticket=null;phase='';card='';alerted=false;matchAlert(false);
  paint(text,'Join queue');
 }
 async function poll(action='queue'){
  const id=++generation;clearTimeout(timer);
  try{
   const reply=await request(action);
   if(stopped||id!==generation)return;
   phase=reply.phase;ticket=reply.ticket;
   if(reply.peer||!card)card=peerLine(reply);
   if(phase==='closed'){reset('Match ended');return;}
   if(phase==='extract'){
    paint('Wing ready · Extracting');
    session.extractForWing();return;
   }
   if(phase==='offer'){
    paint(card,'Extract & join',true);
    if(!alerted){alerted=true;matchAlert(true);}
   }
   else if(phase==='accepted')paint(card.replace('Pilot found','Waiting for'), '',true);
   else paint(session.state.loot<20?'Searching · Need 20 ◆':'Searching for pilot','',true);
   timer=setTimeout(()=>poll(),phase==='search'?1600:650);
  }catch{if(!stopped&&id===generation)reset('Queue offline');}
 }
 panel.hidden=false;
 if(session.state.coop){
  paint('Wing connected');
  return {update(s){
   const p=s.wing?.player;
   const text=p?'Wingmate · Armor '+p.hp+'/'+p.maxHP:'Wingmate left · Solo';
   if(label.textContent!==text)label.textContent=text;
  },stop(){panel.hidden=true;}};
 }
 solo.onclick=()=>{if(mode.getAttribute('aria-pressed')==='true')mode.click();void request('leave').catch(()=>{});reset('Solo');};
 join.onclick=()=>{
  if(!searching){searching=true;paint('Searching for pilot','',true);void poll();}
  else if(phase==='offer'){paint('Linking pilots');void poll('accept');}
 };
 if(searching){paint('Searching for pilot','',true);void poll();}
 else reset('Solo');
 return {stop(state){
  stopped=true;clearTimeout(timer);panel.hidden=true;join.onclick=solo.onclick=null;
  join.classList.remove('is-match');document.body.classList.remove('wing-match');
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
