// One flight, local or verified. Local guest flights run the shared simulation in
// the browser at a fixed 60 Hz; verified flights render the server's snapshots.
// Both drive the same renderer, HUD, sound and report.
import {TICK_HZ,WIDTH,HEIGHT,TERMINAL,STAGES} from './abyss-simulation.js';
import {localSession} from './local-session.js';
import {stage3d} from './render3d.js';
import {render2d} from './render2d.js';
import {createControls,haptic} from './controls.js';
import {createHud} from './hud.js';
import * as audio from './audio.js';
import {updateBackground} from './levels.js';
import {createVerifiedSession} from './authority-client.js';
import {renderFlightReport,updateFlightReceipt,closeFlightReport} from './practice-run.js';
import {recordFlight} from './settings.js';
import {openSheet,paintRecords} from './menus.js';
import {refreshAccount,showBalance} from './shipSelector.js';

const $=id=>document.getElementById(id);
// Backdrop theme for each stage (the five stage films plus the boss core look).
export const THEME=[0,1,2,3,2,4,5,5,3,4,6];
let current=null;
export const flightActive=()=>Boolean(current);
// Local development only: lets the test harness read (and, for unrewarded guest
// flights, set up) the running flight. Never active on a deployed host.
if(typeof location!=='undefined'&&['127.0.0.1','localhost'].includes(location.hostname))globalThis.__abyss={get state(){return current?.session?.state;},get sim(){return current?.session?.sim;}};

export async function startFlight({verified=false,ship=null,practice=null}={}){
 if(current)return;
 const canvas=$('gameCanvas'),hud=createHud();
 const flight={paused:false,done:false,raf:0,prev:null,view:null,session:null,started:performance.now(),lastSecond:0,bossWarned:0};
 current=flight;
 const controls=createControls({canvas,fireButton:$('fireButton'),extractButton:$('extractButton'),
  onExtractHold:()=>{audio.playClick();},onPause:()=>togglePause()});
 try{
  flight.session=verified
   ?await createVerifiedSession(()=>controls.input(),{onTerminal:state=>finish(state),onLost:state=>finish({...state,status:'interrupted'})})
   :localSession(ship,()=>controls.input());
 }catch(error){controls.dispose();current=null;throw error;}
 if(flight.done)return;
 $('startScreen').style.display='none';
 document.body.classList.add('playing');document.body.classList.toggle('verified-flight',verified);
 hud.show();
 updateBackground(THEME[1]);
 hud.stage(1);audio.playStage();
 if(practice)setTimeout(()=>{if(!flight.done)hud.toast('Practice flight','#ffd29a','Flight server updating · no SP');},2700);
 const pauseButton=$('hud-pause');
 const onPause=()=>togglePause();pauseButton.addEventListener('click',onPause);
 const onHidden=()=>{if(!document.hidden)return;if(verified)finish({...flight.session.state,status:'interrupted'});else if(!flight.paused)togglePause(true);};
 document.addEventListener('visibilitychange',onHidden);
 const onLeave=()=>{if(!flight.done)finish({...flight.session.state,status:'abandoned'},{silent:true});};
 window.addEventListener('pagehide',onLeave);
 // A phone turned sideways cannot show the portrait playfield: hold the flight until it is upright.
 const sideways=matchMedia('(orientation:landscape) and (pointer:coarse) and (max-height:540px)');
 const onTurn=()=>{if(sideways.matches&&!verified&&!flight.paused)togglePause(true);};
 sideways.addEventListener?.('change',onTurn);
 const pauseMenu=$('pauseMenu');
 const onPauseAction=event=>{
  const action=event.target.closest('[data-pause]')?.dataset.pause;if(!action)return;
  audio.playClick();
  if(action==='resume')togglePause(false);
  else if(action==='settings'){pauseMenu.close();openSheet('settingsSheet');$('settingsSheet').addEventListener('close',()=>{if(flight.paused&&!flight.done)openSheet('pauseMenu');},{once:true});}
  else if(action==='codex'){pauseMenu.close();openSheet('codexSheet');$('codexSheet').addEventListener('close',()=>{if(flight.paused&&!flight.done)openSheet('pauseMenu');},{once:true});}
  else if(action==='abandon'){pauseMenu.close();finish({...flight.session.state,status:'abandoned'});}
  else if(action==='universe'){pauseMenu.close();finish({...flight.session.state,status:'abandoned'},{silent:true});location.assign($('universe-return').href);}
 };
 pauseMenu.addEventListener('click',onPauseAction);
 const onCancel=event=>{event.preventDefault();togglePause(false);};
 pauseMenu.addEventListener('cancel',onCancel);

 function togglePause(force){
  if(flight.done)return;
  const want=force??!flight.paused;
  $('pause-kicker').textContent=verified?'Flight menu':'Flight paused';$('pause-title').textContent=verified?'Menu':'Paused';
  $('pause-note').textContent=verified?'This flight is live on the server and keeps running while this menu is open.':'Your flight is frozen.';
  if(want){flight.paused=!verified;controls.release();audio.stopHum();openSheet('pauseMenu');document.body.classList.add('flight-paused');}
  else{flight.paused=false;pauseMenu.open&&pauseMenu.close();document.body.classList.remove('flight-paused');}
 }
 function feedback(a,b){
  if(!a)return;
  if(b.player.hp<a.player.hp){audio.playShieldDown();haptic(b.player.hp/b.player.maxHP<=.35?[40,30,40]:30);}
  else if(b.shieldHits<a.shieldHits){audio.playShieldUp();haptic(12);}
  if(b.pickup&&b.pickup.seq!==a.pickup?.seq){
   hud.pickup(b.pickup.kind,b.pickup.level);audio.playPickup(b.pickup.kind);haptic(14);
   if(b.pickup.kind==='nova'){audio.playNova();haptic([30,30,70]);}
  }
  if(b.shardSeq>a.shardSeq)audio.playShard();
  if(b.kills>a.kills)audio.playKill(b.kills-a.kills>2);
  if(b.shots>a.shots&&!b.beam){const k=b.weapon.kind;(k==='spread'?audio.playSpread:k==='plasma'?audio.playPlasma:audio.playLaser)();}
  if(b.beam)audio.startHum(1+(b.beam.level-1)*.25);else audio.stopHum();
  if(b.missiles.length>a.missiles.length)audio.playMissile();
  if(b.clear&&b.clear.seq!==a.clear?.seq&&b.clear.kind==='boss'&&b.status==='active'){hud.banner('Boss defeated',b.clear.name,'+30 seconds · collect the shards','win');audio.playExtractDone();haptic([60,40,90]);}
  if(b.stage!==a.stage){
   updateBackground(THEME[b.stage]);
   const delay=b.clear?.kind==='boss'?2700:0;
   setTimeout(()=>{if(flight.done)return;hud.stage(b.stage);audio.playStage();if(STAGES[b.stage].boss){setTimeout(()=>{if(!flight.done){hud.banner('Warning','Boss approaching',STAGES[b.stage].name,'boss');audio.playBossWarning();haptic([80,60,80]);}},2200);}},delay);
  }
  if(b.boss&&a.boss&&b.boss.phase>a.boss.phase){hud.toast(b.boss.phase===3?'Boss is enraged!':'Boss armor cracking',b.boss.phase===3?'#ff5a3a':'#ffb05a');haptic(40);}
  if(b.extract&&!a.extract){audio.playExtractCharge();hud.toast('Extraction warp charging','#7fffe0','Survive 3 seconds');}
  if(b.seconds<a.seconds&&b.seconds<=10&&b.seconds>0)audio.playDenied();
 }
 function present(v,now){
  const theme=THEME[v.stage],stage=STAGES[v.stage];
  if(stage3d.active){
   stage3d.frame({...v,width:WIDTH,height:HEIGHT,stage:theme,level:v.stage,
    player:{...v.player,image:flight.session.image,bars:true,time:v.seconds},
    core:stage.hazard==='core'?{x:WIDTH/2,y:HEIGHT/2,radius:stage.radius}:null,
    burnX:stage.hazard==='burn'?WIDTH*.82:undefined});
  }else render2d(canvas,v,flight.session.image,now);
  hud.update(v);
 }
 function loop(now){
  if(flight.done)return;
  flight.raf=requestAnimationFrame(loop);
  const v=flight.session.frame(now,flight.paused);
  present(v,now);
  const authoritative=flight.session.state;
  feedback(flight.prev,authoritative);flight.prev=authoritative;
  if(flight.session.mode==='local'&&TERMINAL.includes(authoritative.status))finish(authoritative);
 }
 async function finish(state,{silent=false}={}){
  if(flight.done)return;flight.done=true;current=null;
  cancelAnimationFrame(flight.raf);controls.dispose();audio.stopHum();flight.session.stop();
  pauseButton.removeEventListener('click',onPause);document.removeEventListener('visibilitychange',onHidden);window.removeEventListener('pagehide',onLeave);
  pauseMenu.removeEventListener('click',onPauseAction);pauseMenu.removeEventListener('cancel',onCancel);sideways.removeEventListener?.('change',onTurn);
  if(pauseMenu.open)pauseMenu.close();document.body.classList.remove('flight-paused','verified-flight');
  if(silent)return;
  const outcome=state.status==='active'?'abandoned':state.status;
  if(outcome==='extracted'||outcome==='completed'){audio.playExtractDone();haptic([40,30,120]);}
  else if(outcome==='death'){audio.playKill(true);haptic([90,50,140]);}
  if(stage3d.active&&state.player)stage3d.frame({...state,width:WIDTH,height:HEIGHT,stage:THEME[state.stage],level:state.stage,player:{...state.player,image:flight.session.image,bars:false},status:outcome});
  await new Promise(r=>setTimeout(r,outcome==='death'||outcome==='extracted'||outcome==='completed'?1100:250));
  hud.hide();$('dock').hidden=true;
  document.body.classList.remove('playing');stage3d.idle();
  const stats={score:state.score,loot:state.loot,lootLost:outcome==='death'||outcome==='abandoned'||outcome==='interrupted'?state.loot:0,kills:state.kills,shots:state.shots,hits:state.hits,bossesDown:state.bossesDown,seconds:Math.round((state.tick||0)/TICK_HZ)};
  const records=flight.session.mode==='local'?recordFlight({score:state.score,stage:state.stage,loot:state.loot,outcome}):null;
  paintRecords();
  const runId=flight.session.mode==='verified'?state.runId:null;
  const report=renderFlightReport({level:state.stage,outcome,runId,receipt:state.reward||null,stats,records,note:practice});
  wireReport(report,flight.session,state);
 }
 flight.raf=requestAnimationFrame(loop);
}

function wireReport(report,session,state){
 const again=report.querySelector('[data-action="again"]'),hangar=report.querySelector('[data-action="hangar"]');
 const leave=start=>{closeFlightReport();if(start)$('startButton').click();};
 // The hangar shows the server's balance: update it from the receipt, then re-read the account.
 const credited=reward=>{if(reward?.status==='saved')showBalance(reward.balance);};
 if(session.mode==='verified'){credited(state.reward);if(state.reward?.status!=='pending')void refreshAccount();}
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
  const go=async start=>{if(!await settled){settled=settle();await settled;}void refreshAccount();leave(start);};
  again.addEventListener('click',e=>{e.stopPropagation();audio.playClick();void go(true);});
  hangar.addEventListener('click',e=>{e.stopPropagation();audio.playClick();void go(false);});
  return;
 }
 again.addEventListener('click',e=>{e.stopPropagation();audio.playClick();leave(true);});
 hangar.addEventListener('click',e=>{e.stopPropagation();audio.playClick();leave(false);});
}
