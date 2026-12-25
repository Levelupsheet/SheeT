import {settings} from './settings.js';
import {storedPilot} from './pilots.js';
import {raceTrip,wormholeOffer} from './wormhole.js';
// Live flights use only server snapshots.
import {TICK_HZ,WIDTH,HEIGHT,MODULES,stageAt} from './abyss-simulation.js';

import {matchmaking,rendezvous,wingVisuals,offerSpectate} from './wing.js';
import {stage3d} from './render3d.js';
import {missionHull} from './mission.js';
import {render2d,resetCanvasBudget} from './render2d.js';
import {createControls,haptic} from './controls.js';
import {createHud} from './hud.js';
import {hitSide} from './flight-v13-hud.js';
import {DEATH,deathOf} from './boss-read.js';
import * as audio from './audio.js';
import {updateBackground} from './levels.js';
import {createVerifiedSession,send} from './authority-client.js';
import {renderFlightReport,updateFlightReceipt,closeFlightReport} from './practice-run.js';

import {openSheet,paintRecords} from './menus.js';
import {pageMeter} from './frame-meter.js';
import {finale} from './finale.js';
import {routes,takeOff,holdOffer,recoverVisit,takeVisitReceipt,prewarmPlanet} from './landing.js';
import {calm,shot,shotMs,smooth,barsIn,barsOut} from './seam.js';
import {GLOBE_REST} from './kestrel.js';
import {fitFlightViewport} from './render-motion.js';
import {wormholeGate} from './abyss-simulation.js';
import {localSession} from './local-session.js';
import {cloudGuest,refreshAccount,showBalance,getGuestShip} from './shipSelector.js';

const $=id=>document.getElementById(id);
// Backdrop theme for each stage (the five stage films plus the boss core look).
export const THEME=[0,1,2,3,2,4,5,5,3,4,6,2,5,4,6];
const themeFor=n=>THEME[1+(n-1)%14];
let current=null;
export const flightActive=()=>Boolean(current);
export async function startFlight(fresh=false,joined=null){

 if(current)return;
 const onlineGuest=cloudGuest(),guest=joined||onlineGuest?null:getGuestShip();
 const canvas=$('gameCanvas'),hud=createHud();
 const flight={paused:false,done:false,raf:0,prev:null,view:null,session:null,started:performance.now(),lastSecond:0,bossWarned:0,visits:[],races:[]};
 current=flight;
 // Frame times and transition marks for the gate (directive 5.1). Published on a debug or test page only.
 const timing=pageMeter(import.meta.env?.MODE==='test'||undefined);
 // A cut back into flight is over once the flight has drawn for half a second.
 let resumed=0,cutBack='';
 const cutOver=cut=>{cutBack=cut;resumed=performance.now()+500;};
 const controls=createControls({canvas,fireButton:$('fireButton'),extractButton:$('extractButton'),
  blocked:()=>!flight.session||flight.done||flight.paused||flight.planet||flight.holdingOffer,
  onDisconnect:()=>{if(guest)togglePause(true);},
  onExtractHold:()=>{audio.playClick();},onPause:()=>{if(flight.session&&(!flight.paused||$('pauseMenu').open))togglePause();}});
 // Every server session of this flight is attached here, so a lost connection always takes the same path.
 function attach(state,extra={}){
  return createVerifiedSession(send=>controls.input(send),{...extra,joined:state,onTerminal:s=>finish(s),onLost:s=>{if(!reconnect(s))void finish({...s,status:'interrupted'});}});
 }
 try{
  flight.session=guest?localSession(guest,()=>controls.input(true)):await attach(joined,{fresh});
 }catch(error){controls.dispose();current=null;throw error;}
 if(flight.done)return;
 // Pauses left on this flight, as the server counts them. Undefined: this server gives none.
 flight.holds=Number.isSafeInteger(flight.session.state.holds)?flight.session.state.holds:undefined;
 const hull=missionHull(guest||flight.session.ship,flight.session.state);
 $('startScreen').style.display='none';
 document.body.classList.add('playing');
 if(!guest)document.body.classList.add('verified-flight');
 // The instruments arrive in sequence at launch, as they do after every seam.
 hud.show();hud.arrive();
 const queue=()=>guest||onlineGuest?{stop(){}}:matchmaking(flight.session);
 let match=queue();
 const initial=flight.session.state.stage;
 updateBackground(themeFor(initial),initial);
 if(joined?.coop)hud.banner('Co-op · Stage '+initial,stageAt(initial).name,'','win');
 else hud.stage(initial,!!flight.session.state.encounter);
 audio.playStage();
 const pauseButton=$('hud-pause');
 const onPause=()=>togglePause();pauseButton.addEventListener('click',onPause);
 let recoveredStage=joined?.resumedOffer?joined.encounter?.cleared:0;
 const onHidden=async()=>{
  if(flight.planet||flight.done)return;
  if(!document.hidden){
   if(!flight.holdingOffer||flight.restoring)return;
   flight.restoring=true;
   try{
    const joined=await recoverVisit();
    if(flight.done)return;
    if(!joined?.resumedOffer)throw Error('Expired route');
    flight.session=await attach(joined);
    recoveredStage=joined.encounter.cleared;
    match=queue();
    flight.prev=null;flight.holdingOffer=false;flight.restoring=false;flight.raf=requestAnimationFrame(loop);
   }catch{void finish({...flight.session.state,status:'interrupted'});}
   return;
  }
  if(guest){togglePause(true);return;}
  if(flight.session.state.coop){controls.release();audio.stopHum();return;}
  if(flight.held||suspendOffer()||hold('away'))return;
  // No pause to spend: the server ends a flight it stops hearing from.
  flight.lostWhy=flight.holds===0?'pauses':'hidden';
  void finish({...flight.session.state,status:'interrupted'});
 };
 // --- Pause and resume. A solo flight is frozen on the server while the page is hidden,
 // while the pause menu is open, or while a stalled connection comes back. The server
 // counts the pauses and the seconds (HOLD_* in Ondapulse- server/abyss-authority.js);
 // the numbers here only tell the pilot what to expect.
 const HOLD_MS=90000,RECONNECT_MS=20000;
 const pausable=()=>!guest&&flight.session.mode==='verified'&&!flight.session.state.coop&&!flight.planet&&!flight.holdingOffer&&flight.holds>0;
 function freeze(state){
  cancelAnimationFrame(flight.raf);match.stop(state);route.pause(state);controls.release();audio.stopHum();timing.reset();
  flight.paused=true;document.body.classList.add('flight-paused');
  clearInterval(flight.holdClock);
  flight.holdClock=setInterval(()=>{
   if(!flight.held||flight.done){clearInterval(flight.holdClock);return;}
   if(Date.now()>flight.held.until&&!flight.resuming){
    flight.lostWhy=flight.held.why==='connection'?'connection':'away';
    void finish({...flight.session.state,status:'interrupted'});
   }else paintHeld();
  },500);
 }
 function hold(why){
  if(flight.held||flight.done||!pausable())return false;
  const state=flight.session.state;
  flight.held={why,until:Date.now()+HOLD_MS};flight.holds--;
  flight.session.hold();freeze(state);paintHeld();
  return true;
 }
 // The connection dropped. The server keeps a flight with a pause left for a short while.
 function reconnect(state){
  if(flight.done||flight.held||flight.planet||guest||state.coop||!(flight.holds>0))return false;
  flight.held={why:'connection',until:Date.now()+RECONNECT_MS};
  freeze(state);paintHeld();void resume();
  return true;
 }
 function paintHeld(){
  const h=flight.held;if(!h||flight.done)return;
  const left=Math.max(0,Math.ceil((h.until-Date.now())/1000)),clock=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  const link=h.why==='connection';
  $('pause-kicker').textContent=link?'Connection lost':'Flight paused';
  $('pause-title').textContent=link?'Reconnecting…':flight.resuming?'Resuming…':'Paused';
  $('pause-note').textContent=link?'Your flight is held for '+clock+' and carries on by itself when the connection is back.':
   'Your flight is frozen. Resume within '+clock+'. '+(flight.holds===1?'1 pause':flight.holds+' pauses')+' left after this one.';
  $('flight-rate').hidden=true;
  const again=pauseMenu.querySelector('[data-pause="resume"]'),queue=$('pause-queue');
  if(again){again.hidden=link;again.disabled=!!flight.resuming;}
  if(queue)queue.hidden=true;
  if(!pauseMenu.open&&!$('settingsSheet')?.open&&!$('codexSheet')?.open)openSheet('pauseMenu');
 }
 // Ask to resume until the server answers. The network of a phone that just woke can take a moment.
 async function rejoin(runId,until){
  for(let wait=350;;wait=Math.min(2500,wait*1.6)){
   try{return await send({action:'resume',runId});}
   catch(e){
    if(flight.done||(e.status&&e.status<500&&e.status!==429)||Date.now()+wait>until)throw e;
    await new Promise(r=>setTimeout(r,wait));
   }
  }
 }
 async function resume(){
  const h=flight.held;
  if(!h||flight.resuming||flight.done)return;
  flight.resuming=true;paintHeld();
  const ended=()=>{flight.lostWhy=h.why==='connection'?'connection':'away';void finish({...flight.session.state,status:'interrupted'});};
  try{
   const state=await rejoin(flight.session.state.runId,h.why==='connection'?h.until:Math.max(h.until,Date.now()+8000));
   if(flight.done)return;
   if(state.status!=='active'){ended();return;}
   if(Number.isSafeInteger(state.holds))flight.holds=state.holds;
   flight.session=await attach(state);
   if(flight.done)return;
   match=queue();
   clearInterval(flight.holdClock);flight.held=null;flight.prev=null;flight.paused=false;
   const again=pauseMenu.querySelector('[data-pause="resume"]');if(again){again.hidden=false;again.disabled=false;}
   if(pauseMenu.open)pauseMenu.close();
   document.body.classList.remove('flight-paused');
   if(h.why==='connection')hud.toast('Reconnected','#7fffe0','Flight continues');
   flight.raf=requestAnimationFrame(loop);
  }catch{if(!flight.done)ended();}
  finally{flight.resuming=false;}
 }
 function suspendOffer(){
  if(flight.holdingOffer)return true;
  const s=flight.session.state;
  if(guest||recoveredStage===s.encounter?.cleared||match.searching?.()||flight.session.loaner||
     !route.canHold()||!holdOffer(s))return false;
  flight.holdingOffer=true;cancelAnimationFrame(flight.raf);route.pause(s);
  match.stop(s);flight.session.suspend();controls.release();audio.stopHum();
  return true;
 }
 document.addEventListener('visibilitychange',onHidden);
 // A reload can dispatch pagehide before visibilitychange. Preserve only the safe solo route.
 // A paused flight survives the page being kept for a return (back-forward cache); a real unload ends it.
 const onLeave=e=>{if(flight.held&&e?.persisted)return;if(!flight.done&&!flight.planet&&!suspendOffer())finish({...flight.session.state,status:'abandoned'},{silent:true});};
 window.addEventListener('pagehide',onLeave);
 const pauseMenu=$('pauseMenu');
 const onPauseAction=event=>{
  const action=event.target.closest('[data-pause]')?.dataset.pause;if(!action)return;
  audio.playClick();
  if(action==='resume')togglePause(false);
  else if(action==='queue'&&!flight.held){togglePause(false);match.toggle?.();}
  else if(action==='settings'){pauseMenu.close();openSheet('settingsSheet');$('settingsSheet').addEventListener('close',()=>{if(flight.paused&&!flight.done)openSheet('pauseMenu');},{once:true});}
  else if(action==='codex'){pauseMenu.close();openSheet('codexSheet');$('codexSheet').addEventListener('close',()=>{if(flight.paused&&!flight.done)openSheet('pauseMenu');},{once:true});}

  else if(action==='abandon'){pauseMenu.close();finish({...flight.session.state,status:'abandoned'});}
  else if(action==='universe'){pauseMenu.close();finish({...flight.session.state,status:'abandoned'},{silent:true});location.assign($('universe-return').href);}
 };
 pauseMenu.addEventListener('click',onPauseAction);
 const onCancel=event=>{event.preventDefault();togglePause(false);};
 pauseMenu.addEventListener('cancel',onCancel);

 function togglePause(force){
  if(flight.done||flight.planet)return;
  const want=force??!flight.paused;
  // A solo flight with a pause left is really paused: the server freezes it until Resume.
  if(flight.held){if(!want)void resume();return;}
  if(want&&hold('menu'))return;
  $('pause-kicker').textContent=guest||onlineGuest&&flight.holds===undefined?'Guest flight':'Flight menu';$('pause-title').textContent='Menu';
  $('pause-note').textContent=guest?'Solo flight paused.':flight.holds===0&&!flight.session.state.coop?'No pauses left on this flight. It keeps running while this menu is open.':'Your live flight keeps running while this menu is open.';
  {const again=pauseMenu.querySelector('[data-pause="resume"]');if(again){again.hidden=false;again.disabled=false;}}
  if(want){
   const report=$('flight-rate');
   const display=stage3d.active?$('gameCanvas3d'):canvas;
   report.textContent=timing.read(stage3d.active?'3D WebGL':'Canvas',display?display.width+'×'+display.height:'');
   report.hidden=!report.textContent;
  }
  timing.reset();
  if(want){route.pause(flight.session.state);const queue=$('pause-queue');if(queue){queue.hidden=!match.toggle;queue.textContent=match.searching?.()?'Leave co-op queue':'Join co-op queue';}flight.paused=true;controls.release();audio.stopHum();openSheet('pauseMenu');document.body.classList.add('flight-paused');}
  else{flight.paused=false;pauseMenu.open&&pauseMenu.close();document.body.classList.remove('flight-paused');}
 }
 function feedback(a,b){
  if(!a)return;
  if(b.player.hp<a.player.hp){audio.playShieldDown();haptic(b.player.hp/b.player.maxHP<=.35?[40,30,40]:30);hud.hit(hitSide(a));}
  else if(b.shieldHits<a.shieldHits){audio.playShieldUp();haptic(12);}
  // A stored charge fired, by itself at half hull or from the button.
  if(b.shieldUp&&b.shieldUp.seq!==a.shieldUp?.seq){hud.shieldUp(!!b.shieldUp.auto);audio.playShieldUp();haptic([20,30,20]);}
  if(b.pickup&&b.pickup.seq!==a.pickup?.seq){
   // Nothing is announced over the extraction warp.
   if(!b.extract)hud.pickup(b.pickup.kind,b.pickup.level);audio.playPickup(b.pickup.kind);haptic(14);
   if(b.pickup.kind==='nova'){audio.playNova();haptic([30,30,70]);}
  }
  if(!b.ammo&&a.ammo)hud.toast('Out of ammo','#ffbc7b','Reserve reload within 1 s');
  if(b.sheetPickup&&b.sheetPickup!==a.sheetPickup)hud.toast('+1 Sheet Shard','#ffdc91','Unsecured · Extract to bank');
  if(b.clear?.impact&&b.clear.seq!==a.clear?.seq)audio.playKill(true);
  if(b.shardSeq>a.shardSeq)audio.playShard();
  if(b.kills>a.kills)audio.playKill(b.kills-a.kills>2);
  if(b.shots>a.shots&&!b.beam){const k=b.weapon.kind;(k==='spread'?audio.playSpread:k==='plasma'?audio.playPlasma:audio.playLaser)();}
  if(b.beam)audio.startHum(1+(b.beam.level-1)*.25);else audio.stopHum();
  if(b.missiles.length>a.missiles.length)audio.playMissile();
  // The boss's death (directive D-6): the kill is heard at once, the boom lands with the one flash, and
  // the reward is announced when its light reaches the ship (the renderers draw that from the same clock).
  if(b.chrono&&!a.chrono)flight.reward={seq:b.clear?.seq,show(){hud.banner('Graviton Warden defeated','Time dilation','Clock −20% · Hostile motion −28%','reward');}};
  else if(b.clear&&b.clear.seq!==a.clear?.seq&&b.clear.kind==='boss'&&b.status==='active'){
   const kicker=!guest&&!flight.session.loaner&&b.gear+b.bossesDown<=MODULES.length?'Extract for gear':'Cache',title=({immune:'Aegis ready',warp:'Instant warp ready',bonus:guest?'Bonus cache':'+75 hull XP'})[b.clear.prize];
   flight.reward={seq:b.clear.seq,show(){hud.banner(kicker,title,'','reward');}};
  }
  const dying=deathOf(b),before=deathOf(a),was=dying&&before?.seq===dying.seq?before.age:-1;
  if(dying&&was<Math.round(DEATH.flash*TICK_HZ)&&dying.age>=Math.round(DEATH.flash*TICK_HZ)&&dying.age<60){audio.playNova();haptic([30,30,70]);}
  if(flight.reward&&(!dying||dying.seq!==flight.reward.seq||dying.age>=Math.round(DEATH.reward*TICK_HZ))){
   const reward=flight.reward;flight.reward=null;
   if(b.status==='active'){reward.show();audio.playExtractDone();haptic([60,40,90]);}
  }
  if(b.stage!==a.stage){
   updateBackground(themeFor(b.stage),b.stage);
   const delay=!b.encounter&&b.clear?.kind==='boss'?2700:0;
   setTimeout(()=>{
    if(flight.done||flight.planet||flight.session.state.stage!==b.stage||b.encounter?.phase==='choice')return;
    if(!b.encounter?.wormholeUntil)hud.stage(b.stage,!!b.encounter);
    audio.playStage();
    if(b.encounter?b.stage%4===0:stageAt(b.stage).boss){audio.playBossWarning();haptic([80,60,80]);}
   },delay);
  }
  if(b.encounter&&b.encounter.phase!==a.encounter?.phase){
   if(b.boss){hud.toast(b.boss.name,'#ffbc7b',b.boss.kind==='graviton'?'Keep clear to protect your clock':'Dodge the marked lanes','boss');audio.playBossWarning();}
   if(b.encounter.phase==='recovery')hud.toast('Major incoming','#ffdc91','HP +2 · Ammo restored');

  }
  if(b.boss&&a.boss&&b.boss.phase>a.boss.phase){
   hud.toast(b.boss.name,'#ffbc7b','Phase '+b.boss.phase,'boss');haptic(40);
  }
  if(b.extract&&!a.extract){audio.playExtractCharge();hud.toast('Extraction warp charging','#7fffe0','Survive 3 seconds');}
  if(b.seconds<a.seconds&&b.seconds<=10&&b.seconds>0)audio.playDenied();
 }
 const finishCamera=finale();
 function present(v,now,image=flight.session.image){
  v=wingVisuals(v);
  const instruments=v;v=finishCamera.frame(v,route.visual(stage3d.active));
  const theme=themeFor(v.stage),stage=stageAt(v.stage);
  // A shot that plays over live flight (the rise from a planet, the burst out of a wormhole) is
  // centred on the ship, wherever the pilot has taken it.
  if(flight.shot&&!v.shot&&v.player){
   const live=flight.shot.at(now);
   if(live)v={...v,shot:{...live,x:v.player.x+v.player.width/2,y:v.player.y+v.player.height/2}};else flight.shot=null;
  }
  if(stage3d.active){
   stage3d.frame({...v,width:WIDTH,height:HEIGHT,stage:theme,hullLevel:v.level,level:v.stage,
    player:v.player&&{...v.player,image,bars:false,time:v.seconds},
    core:v.core,
    burnX:v.hazard==='burn'?WIDTH*.82:undefined});
  }else render2d(canvas,v,image,now);
  if(!flight.done&&!flight.planet){hud.update(instruments,match.reserved?.());match.update?.(instruments);}
 }
 function rise(state,teleport=false){
   const start=performance.now(),p=state.player;
   return new Promise(resolve=>{
    const rise=now=>{
     const k=Math.min(1,(now-start)/(matchMedia('(prefers-reduced-motion: reduce)').matches?250:1050));
     const jump=teleport?Math.max(0,(k-.32)/.68):0;
     present({...state,extract:teleport?{progress:1-k}:null,beam:null,departure:k,teleport:jump,
      player:{...p,hurt:false,y:p.y-(p.y+p.height*3)*(teleport?jump**3:k*k)}},now);
     timing.sample(now,stage3d.counters?.());
     if(k<1)requestAnimationFrame(rise);else resolve();
    };
    requestAnimationFrame(rise);
   });
 }
 // A field point on the screen, in CSS pixels, through whichever renderer is drawing.
 function screenPoint(x,y){
  if(stage3d.active)return stage3d.projectGate(x,y);
  const r=canvas.getBoundingClientRect(),fit=fitFlightViewport(r.width,r.height);
  return [r.left+fit.x+x*fit.scale,r.top+fit.y+y*fit.scale];
 }
 // Draw a held state for the length of a shot: the seam's own frames, between two stretches of play.
 function stageShot(state,ms,until=null){
  // One take at a time: a later one (or the end of the flight) ends this one, and its promise still settles.
  const start=performance.now(),take=flight.take=(flight.take||0)+1;
  return new Promise(resolve=>{
   const frame=now=>{
    if(take!==flight.take||until?.done){resolve();return;}
    present(typeof state==='function'?state(Math.min(1,(now-start)/ms),now):state,now);
    timing.sample(now,stage3d.counters?.());
    if(now-start<ms&&!until?.done)flight.seam=requestAnimationFrame(frame);else resolve();
   };
   flight.seam=requestAnimationFrame(frame);
  });
 }
 // E-1, the dive: the ship rolls and noses down at the planet's limb, the camera tilts forward and
 // drops behind it, and the planet (there all through the approach) swings up to fill the frame.
 // The 3D stage plays the shot; the canvas renderer moves the ship itself. Still when motion is reduced.
 function dive(state){
  const p=state.player,still=calm(),cx=p.x+p.width/2,cy=p.y+p.height/2;
  const dx=cx-GLOBE_REST.x,dy=cy-GLOBE_REST.y,far=Math.hypot(dx,dy)||1,reach=GLOBE_REST.radius*.42;
  const to={x:GLOBE_REST.x+dx/far*reach,y:GLOBE_REST.y+dy/far*reach},side=cx<GLOBE_REST.x?1:-1;
  barsIn();
  return stageShot(k=>{
   const flat=still||stage3d.active?0:smooth((k-.19)/.62);
   return {...state,extract:null,beam:null,clear:null,departure:still||stage3d.active?undefined:k,shot:still?null:{kind:'dive',k,x:to.x,y:to.y,side},
    player:{...p,hurt:false,x:p.x+(to.x-cx)*flat,y:p.y+(to.y-cy)*flat}};
  },shotMs('dive',still));
 }
 // E-7 and G-7: the field is drawn again from the moment the other page starts to leave, with the
 // ship rising into it (or bursting out of the far mouth), until the session is back and play resumes.
 function arrive(kind,state){
  flight.shot=shot(kind,{side:state.player&&state.player.x+state.player.width/2<WIDTH/2?1:-1});
  const until={done:false};
  void stageShot(state,60000,until);
  return ()=>{until.done=true;};
 }
 const route=routes({
  // The planet builds out of sight while it approaches; that stretch is judged on its own.
  warm:stage=>{if(flight.session.loaner)return;timing.mark('play:flight:end');timing.mark('play:approach:start');prewarmPlanet(flight.session,hull,stage,storedPilot().id);},
  land,returnedStage:!joined?.resumedOffer&&joined?.encounter?.phase==='choice'?joined.encounter.cleared:0,
  holding:()=>controls.extracting()||$('extractButton').classList.contains('is-holding'),
  advance:canceled=>{flight.session.proceed?.();if(canceled)hud.toast('Landing canceled','#8be5ff','Continuing in orbit');}
 });
 async function land(stage,kit){
  if(flight.done||flight.planet||flight.paused||match.searching?.())return;
  const s=flight.session.state;
  if(s.encounter?.phase!=='choice'||s.encounter.cleared!==stage||s.coop&&s.trip!=='ground'||s.extract)return;
  timing.reset();timing.mark('play:approach:end');timing.mark('cut:flight-planet:start');flight.planet=true;cancelAnimationFrame(flight.raf);controls.release();audio.stopHum();void hud.leave();
  match.stop(s);flight.session.suspend?.();
  document.body.classList.add('planet-active');
  try{
   takeVisitReceipt();
   const destination=s.encounter.nextStage||s.stage;
   // The field the pilot returns to: the next stage's backdrop, the fight's leftovers gone.
   const returning={...s,stage:destination,clear:null,boss:null,enemies:[],enemyBullets:[],bullets:[],missiles:[],approach:null};
   const restored=await takeOff(flight.session,hull,stage,kit,()=>dive(s),()=>{
    route.release();hud.hide();barsOut();
    resetCanvasBudget();stage3d.prepareReturn(WIDTH,HEIGHT);
    updateBackground(themeFor(destination),destination);
    // Under the glow: draw the stage the pilot returns to, and the ship's rise at its first and
    // its last pose, so the return's first frames build nothing (E-7). Neither simulation runs.
    const now=performance.now(),p=s.player,at={x:p.x+p.width/2,y:p.y+p.height/2,side:1};
    if(!calm())present({...returning,shot:{kind:'rise',k:0,...at}},now);
    present(returning,now);
   });
   // The planet's last frame is dissolving: the ship is already rising into the field under it.
   const settle=arrive('rise',returning);
   const visit=takeVisitReceipt();
   if(visit)flight.visits.push(visit);
   if(guest){flight.session.frame(performance.now(),true);flight.session.proceed();}
   else{
    if(!restored)throw Error('Missing flight checkpoint');
    flight.session=await attach(restored);
    recoveredStage=0;
    match=queue();
   }
   // Refit if the screen moved during the ascent. First tick owns input.
   settle();resetCanvasBudget();stage3d.prepareReturn(WIDTH,HEIGHT);
   flight.prev=null;controls.release();hud.show();hud.arrive();
   const next=guest?s.encounter.nextStage||s.stage:flight.session.state.stage;
   updateBackground(themeFor(next),next);hud.toast('Orbit restored','#72fff3','Stage '+next);cutOver('cut:planet-flight');flight.raf=requestAnimationFrame(loop);
  }catch{cancelAnimationFrame(flight.seam);flight.shot=null;void finish({...s,status:'interrupted'});}
  finally{barsOut();flight.planet=false;document.body.classList.remove('planet-active');}
 }
 const enterCircuit=async()=>{
  if(flight.done||flight.paused||flight.planet||controls.extracting()||match.searching?.())return;
  const session=flight.session,entered=session.state;
  flight.planet=true;cancelAnimationFrame(flight.raf);controls.release();audio.stopHum();void hud.leave();
  match.stop(session.state);session.suspend?.();timing.reset();timing.mark('play:flight:end');timing.mark('cover:flight-race:start');
  document.body.classList.add('planet-active');audio.playExtractCharge();
  try{
   // G-1, the entry: the ship turns into the mouth and the camera follows it in, while the tunnel
   // grows out of that same mouth. The gate stays on screen until the tunnel has covered it.
   let mouth=null;
   try{mouth=wormholeGate(entered,entered.tick);}catch{}
   const still=calm(),p=entered.player;
   const origin=mouth&&p?screenPoint(mouth.x,mouth.y):null;
   const trip=raceTrip(session,hull,{origin});
   trip.catch(()=>{});
   if(mouth&&p){
    const side=mouth.x>p.x+p.width/2?1:-1;
    await stageShot(k=>{gate.follow(entered);return {...entered,beam:null,shot:still?null:{kind:'gate',k,x:mouth.x,y:mouth.y,side}};},shotMs('gate',still));
   }
   gate.follow(null);hud.hide();
   const {space,finished,rank,teamRank,cover}=await trip;
   if(finished&&rank)flight.races.push(teamRank||rank);
   if(guest)session.resync();
   else{
    flight.session=await attach(space);
    match=queue();
   }
   resetCanvasBudget();stage3d.prepareReturn(WIDTH,HEIGHT);
   flight.prev=null;controls.release();hud.show();hud.arrive();audio.playExtractDone();
   hud.toast(finished?'Circuit complete':'Orbit restored','#96ffff',finished?'P'+rank+' · '+(105-(teamRank||rank)*15)+'% to boss':'Flight resumed');
   timing.mark('cover:race-flight:end');timing.mark('cut:race-flight:start');cutOver('cut:race-flight');
   // G-7, the way out: the ship bursts from the far mouth, the camera rises and rotates into the
   // flight view, and the mouth collapses behind the ship. The tunnel leaves once the field has drawn.
   const kind=finished?'exit':'exitShort',now=flight.session.state.player||p;
   flight.shot=shot(kind,{side:now&&now.x+now.width/2<WIDTH/2?1:-1});
   flight.raf=requestAnimationFrame(at=>{
    loop(at);
    const q=flight.session.state.player;
    cover?.open(q?screenPoint(q.x+q.width/2,q.y+q.height/2):null,shotMs(kind)*.55);
   });
  }catch{cancelAnimationFrame(flight.seam);flight.shot=null;void finish({...session.state,status:'interrupted'});}
  finally{flight.planet=false;document.body.classList.remove('planet-active');}
 };
 const gate=wormholeOffer(enterCircuit);
 function loop(now){
  if(flight.done||flight.planet)return;
  flight.raf=requestAnimationFrame(loop);
  controls.pollMenu();
  const v=flight.session.frame(now,flight.paused);
  if(guest&&flight.paused)return;
  if(flight.hadGL!==stage3d.active)timing.reset();
  if(!flight.paused&&!document.hidden)timing.sample(now,stage3d.counters?.());
  if(resumed&&now>=resumed){resumed=0;timing.mark(cutBack+':end',now);timing.mark('play:flight:start',now);}
  if(flight.hadGL&&!stage3d.active)hud.toast('Lightweight graphics','#7fffe0','Flight continues');
  flight.hadGL=stage3d.active;
  if(guest&&v.status!=='active'){void finish(v);return;}
  const authoritative=flight.session.state;
  if(authoritative.trip==='ground'){void land(authoritative.stage,storedPilot().id);return}
  if(authoritative.trip==='race'){void enterCircuit();return}
  feedback(flight.prev,authoritative);flight.prev=authoritative;
  // Set the approach state before the first instrument paint. The server's
  // longer route window must never overlap the four-second descent clock.
  route.update(authoritative,!flight.session.loaner&&!match.searching?.()&&!authoritative.wing,flight.paused,performance.now(),match.reserved?.());
  gate.update(authoritative,import.meta.env.VITE_ABYSS_PLANET==='1'&&!flight.paused&&!flight.planet&&!flight.session.loaner&&(!authoritative.coop||authoritative.touring)&&!match.searching?.()&&!controls.extracting());
  if(!flight.planet)present(v,now);
 }
 async function finish(state,{silent=false}={}){
  if(flight.done)return;flight.done=true;current=null;gate.dispose();route.dispose();finishCamera.dispose();
  timing.mark('play:flight:end');
  const transfer=match.stop(state);
  cancelAnimationFrame(flight.raf);controls.dispose();audio.stopHum();
  // A paused run's feed is already stopped; tell the server it is over instead of leaving it to time out.
  clearInterval(flight.holdClock);
  if(flight.held){flight.held=null;flight.session.leave?.();}else flight.session.stop();
  pauseButton.removeEventListener('click',onPause);document.removeEventListener('visibilitychange',onHidden);window.removeEventListener('pagehide',onLeave);
  pauseMenu.removeEventListener('click',onPauseAction);pauseMenu.removeEventListener('cancel',onCancel);
  for(const id of ['settingsSheet','codexSheet'])if($(id)?.open)$(id).close();
  if(pauseMenu.open)pauseMenu.close();document.body.classList.remove('flight-paused','verified-flight','abyss-strained');
  if(silent)return;
  const outcome=state.status==='active'?'abandoned':state.status;
  if(outcome==='extracted'||outcome==='completed'){audio.playExtractDone();haptic([40,30,120]);}
  else if(outcome==='death'){audio.playKill(true);haptic([90,50,140]);}
  flight.take=(flight.take||0)+1;flight.shot=null;
  if(outcome==='extracted'&&state.player){
   hud.hide();
   await rise(state,true);
  }else if((outcome==='death'||outcome==='completed')&&state.player&&!document.hidden){
   // The loss of the ship is a shot (D-6 on the flight side): the instruments leave, the hull breaks
   // up where it was hit and the camera closes on the wreck while the field darkens into the debrief.
   // The field keeps drawing for the whole of it; before, one frame was held for a second.
   const lost=outcome==='death',still=calm(),p=state.player,at={x:p.x+p.width/2,y:p.y+p.height/2,side:p.x+p.width/2<WIDTH/2?1:-1};
   void hud.leave();
   if(lost)document.body.classList.add('flight-lost');
   await stageShot(k=>({...state,status:outcome,beam:null,shot:lost&&!still?{kind:'death',k,...at}:null}),lost?shotMs('death',still):1100);
   setTimeout(()=>document.body.classList.remove('flight-lost'),600);
  }else{
   if(stage3d.active&&state.player)present({...state,status:outcome},performance.now());
   await new Promise(r=>setTimeout(r,250));
  }
  hud.hide();$('dock').hidden=true;
  document.body.classList.remove('playing');stage3d.idle();updateBackground(1);
  const modules=!guest&&outcome==='extracted'&&!flight.session.loaner?MODULES.slice(state.gear,state.gear+state.bossesDown):[];
  // A singularity takes the hull itself (state.collapse); the server marks it destroyed.
  const stats={destroyed:(!!state.collapse||!!state.encounter&&!state.encounter.repairable)&&!flight.session.loaner&&outcome==='death',guest:Boolean(guest||onlineGuest),onlineGuest,modules,bonus:guest?0:state.bonus,score:state.score,loot:state.loot,lootLost:outcome==='death'||outcome==='abandoned'||outcome==='interrupted'?state.loot:state.lootLost||0,kills:state.kills,shots:state.shots,hits:state.hits,
   // With guardians, every fallen guardian and boss is one clear; the view carries the count on its last clear.
   bossesDown:state.encounter?Math.max(state.clear?.seq||0,state.bossesDown||0):state.bossesDown,
   // The whole sortie on the pilot's clock: flight, planets and races. Combat ticks alone left out most of it.
   seconds:Math.max(Math.round((state.tick||0)/TICK_HZ),Math.round((performance.now()-flight.started)/1000)),
   visits:flight.visits,races:flight.races,bossLoot:state.bossLoot||null,
   // The server's route through the sortie, when it sends one: the debrief draws it.
   trail:Array.isArray(state.trail)?state.trail:undefined,
   // The server keeps hull wear, not the hit points of the moment, and only when it settles the flight.
   hull:state.player&&!guest&&!flight.session.loaner?{wear:state.wear||0,max:state.player.maxHP}:null,
   reason:flight.lostWhy||null};
  const records=null;
  paintRecords();
  const runId=flight.session.mode==='verified'?state.runId:null;
  const report=renderFlightReport({level:state.stage,outcome,runId,receipt:state.reward||null,stats,records});
  if(transfer){
   report.hidden=true;
   const next=await rendezvous(transfer);
   if(next){
    if(state.reward?.status==='saved')showBalance(state.reward.balance);
    try{await startFlight(false,next);return;}
    catch{document.body.classList.remove('playing');}
   }
   report.hidden=false;
   const note=document.createElement('p');note.className='run-records';
   note.textContent='Co-op transfer ended · Solo extraction saved';
   report.querySelector('.run-actions').before(note);
  }
  if(state.status==='death'&&state.wing){
   offerSpectate(report,state,present,async()=>{
    document.body.classList.remove('playing');stage3d.idle();updateBackground(1);
    await refreshAccount();closeFlightReport();
   },themeFor);
  }
  wireReport(report,flight.session,state);
 }
 timing.mark('play:flight:start');flight.raf=requestAnimationFrame(loop);
}

function wireReport(report,session,state){
 const again=report.querySelector('[data-action="again"]'),hangar=report.querySelector('[data-action="hangar"]');
 report.querySelector('[data-action="universe"]')?.addEventListener('click',e=>{e.stopPropagation();audio.playClick();location.assign($('universe-return').href);});
 if(state.encounter&&state.status==='death'&&!session.loaner&&(session.mode!=='verified'||!state.encounter.repairable)){
  again.hidden=true;
  hangar.textContent=session.mode==='verified'?'Change ship or roll again':'Hangar';
  hangar.focus();
 }else if(session.mode==='verified'&&state.status==='death'&&(!session.loaner||state.wing)){
  again.hidden=true;hangar.textContent=session.loaner?'Hangar':'Hangar · Repair';
  hangar.focus();
 }
 const leave=async start=>{
  again.disabled=hangar.disabled=true;
  if(session.mode==='verified'||state.encounter&&state.status==='death')await refreshAccount();
  closeFlightReport();
  if(start)$('startButton').click();
 };
 // Straight to what the flight earned: the faction sheet, or the repair button in the hangar.
 for(const button of report.querySelectorAll('.run-next button')){
  button.addEventListener('click',async e=>{
   e.stopPropagation();audio.playClick();
   for(const b of report.querySelectorAll('.run-next button'))b.disabled=true;
   await leave(false);
   const target=$(button.dataset.action==='deposit'?'faction-open':'quick-repair');
   if(!target||target.hidden)return;
   if(button.dataset.action==='deposit')target.click();
   else{target.scrollIntoView?.({block:'center'});target.classList.add('nudge');setTimeout(()=>target.classList.remove('nudge'),2400);}
  });
 }
 // The hangar shows the server's balance: update it from the receipt, then re-read the account.
 const credited=reward=>{if(reward?.status==='saved')showBalance(reward.balance);};
 if(session.mode==='verified'){credited(state.reward);}
 if(session.mode==='verified'&&state.reward?.status==='pending'){
  // The reward is safely queued on the server. Try to settle it now so the receipt
  // shows; if the ledger is slow, let the pilot go: it is credited on the next sync.
  const status=report.querySelector('#run-save-status');
  const settle=async()=>{
   again.disabled=hangar.disabled=true;
   try{const reward=await session.claim();updateFlightReceipt(reward,state.runId);if(reward?.status==='saved'){credited(reward);return true;}}
   catch{}finally{again.disabled=hangar.disabled=false;}
   status.textContent='SP is queued and will be credited to your account shortly.';return false;
  };
  let settled=settle();
  const go=async start=>{if(!await settled){settled=settle();await settled;}leave(start);};
  again.addEventListener('click',e=>{e.stopPropagation();audio.playClick();void go(true);});
  hangar.addEventListener('click',e=>{e.stopPropagation();audio.playClick();void go(false);});
  return;
 }
 again.addEventListener('click',e=>{e.stopPropagation();audio.playClick();leave(true);});
 hangar.addEventListener('click',e=>{e.stopPropagation();audio.playClick();leave(false);});
}
