// Server-verified renderer. The server is authoritative; no scores, hit claims,
// RNG, elapsed time or coordinates are sent.
import {motionFrame,createShipMotion,damageShake,damageOffset,fitFlightViewport,flightTarget} from './render-motion.js';
import {updateFlightHud,updateFlightArmor} from './flight-hud.js';
import {renderFlightReport,updateFlightReceipt} from './practice-run.js';
import {rewardFlightsEnabled} from './shipSelector.js';
import {setLevel,resizePlayfield} from './state.js';
import {updateBackground} from './levels.js';
import {stage3d} from './render3d.js';
const W=720,H=1000;
const assets=new Map();
function sprite(name){if(!assets.has(name)){const img=new Image();img.src='/Sprites/'+name;assets.set(name,img);}return assets.get(name);}
function picture(ctx,name,o){const img=sprite(name);if(img.complete&&img.naturalWidth)ctx.drawImage(img,o.x,o.y,o.width,o.height);}
export const authorityPreviewAllowed=()=>rewardFlightsEnabled()||(location.hostname==='abyss-staging.sheethole.net'&&new URLSearchParams(location.search).get('authoritative')==='1');
async function send(input){
 const res=await fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(input.action==='claim'?6500:5000)});
 if(!res.ok){const error=new Error('Flight server unavailable ('+res.status+')');error.status=res.status;throw error;}
 return res.json();
}
export async function runAuthority(){
 if(!authorityPreviewAllowed())throw Error('Verified flights unavailable');
 const screen=document.getElementById('startScreen'),canvas=document.getElementById('gameCanvas'),ctx=canvas.getContext('2d'),fireButton=document.querySelector('[data-flight="Space"]'),controls=document.getElementById('flightControls');
 let state=await send({action:'start',requestId:crypto.randomUUID()}),sequence=state.sequence,done=false,stage=0,timer,raf,fire=false,target=null,pointer=null,keys=new Set(),ship=state.ship;
 // Decode commonly used sprites before the first enemy arrives. No game state is generated locally.
 for(const name of ['meteorBrown_small2.png','meteorBrown_big2.png','meteorGrey_med2.png','meteorGrey_small2.png','meteorGrey_big1.png','meteorBrown_med3.png','enemyGreen2.png','enemyBlack3.png','enemyBlack4.png','rogue-optimized.gif','laserRed01.png','laserGreen12.png','powerupBlue_bolt.png','powerupGreen_star.png'])sprite(name);
 let received=performance.now(),sample=motionFrame(state,state),shipMotion=createShipMotion(state.player,received),firePulse=false,shakeUntil=0;
 const timerText=document.getElementById('timerText'),ammoDisplay=document.getElementById('ammoDisplay'),healthBar=document.getElementById('healthBar');
 const listeners=[];function listen(el,event,fn,options){el.addEventListener(event,fn,options);listeners.push(()=>el.removeEventListener(event,fn,options));}
 function abandon(){
  if(state.status!=='active')return;
  const body=JSON.stringify({action:'abandon',runId:state.runId});
  try{if(navigator.sendBeacon?.('/api/sheet/authority',new Blob([body],{type:'application/json'})))return;}catch{}
  void fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
 }
 const finish=message=>{
  if(done)return;abandon();done=true;clearTimeout(timer);cancelAnimationFrame(raf);listeners.forEach(fn=>fn());document.body.classList.remove('playing');controls.hidden=true;
  const terminal=['completed','death','timeout'].includes(state.status);
  const report=renderFlightReport({level:state.stage,outcome:terminal?state.status:'interrupted',runId:state.runId,receipt:state.reward});
  const restart=report.querySelector('[data-restart]');
  if(terminal&&state.reward?.status==='pending'){
   restart.disabled=true;
   const retry=async()=>{
    restart.disabled=true;
    try{
     const next=await send({action:'claim',runId:state.runId});
     updateFlightReceipt(next.reward,state.runId);
     if(next.reward?.status!=='saved')throw Error('Pending');
     location.reload();
    }catch{
     report.querySelector('#run-save-status').textContent='SP saved for retry. Tap Restart to finish crediting.';
     restart.disabled=false;
    }
   };
   restart.textContent='Save SP & restart ↻';
   restart.addEventListener('click',e=>{e.stopPropagation();void retry();});
   restart.disabled=false;
  }
 };
 function moveTarget(event){const r=canvas.getBoundingClientRect();target=stage3d.toGame(event.clientX,event.clientY)||flightTarget(event.clientX-r.left,event.clientY-r.top,r.width,r.height);}
 function capture(event){event.preventDefault();event.stopImmediatePropagation();}
 listen(window,'keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','Space'].includes(e.code))return;capture(e);keys.add(e.code);if(e.code==='Space')firePulse=true;else target=null;},true);
 listen(window,'keyup',e=>{if(!keys.has(e.code))return;capture(e);keys.delete(e.code);},true);
 listen(canvas,'pointerdown',e=>{capture(e);pointer=e.pointerId;canvas.setPointerCapture(pointer);moveTarget(e);},true);
 listen(canvas,'pointermove',e=>{if(pointer===e.pointerId){capture(e);moveTarget(e);}},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,e=>{if(pointer===e.pointerId){capture(e);pointer=null;if(type!=='pointerup')target=null;}},true);
 listen(fireButton,'pointerdown',e=>{capture(e);fire=true;firePulse=true;fireButton.classList.add('is-firing');fireButton.setPointerCapture(e.pointerId);},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(fireButton,type,e=>{capture(e);fire=false;fireButton.classList.remove('is-firing');},true);
 listen(window,'blur',()=>{keys.clear();target=null;fire=false;firePulse=false;fireButton.classList.remove('is-firing');});
 listen(document,'visibilitychange',()=>{if(document.hidden)finish('Flight ended');});
 listen(window,'pagehide',()=>finish('Flight ended'));
 function input(){
  let dx=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA')),dy=Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW')),shoot=fire||firePulse||keys.has('Space');
  let aim=target;
  try{const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);if(pad){if(Math.abs(pad.axes[0])>.3){dx=Math.sign(pad.axes[0]);aim=null;}if(Math.abs(pad.axes[1])>.3){dy=Math.sign(pad.axes[1]);aim=null;}shoot=shoot||Boolean(pad.buttons[0]?.pressed||pad.buttons[7]?.pressed);}}catch{}
  return aim?{dx:0,dy:0,fire:shoot,target:aim}:{dx,dy,fire:shoot};
 }
 function render(now=performance.now()){
  if(done)return;
  const visual=sample(now-received),pilot=shipMotion.step(input(),now);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
  if(stage3d.active){
   // Same verified snapshot, drawn by the 3D stage. No state is produced here.
   if(stage!==state.stage){stage=state.stage;setLevel(stage);updateBackground();}
   stage3d.frame({width:W,height:H,stage:state.stage,upgraded:state.upgraded,
    player:{x:pilot.x,y:pilot.y,width:pilot.width,height:pilot.height,hp:state.player.hp,maxHP:state.player.maxHP,image:'/Sprites/playerShip'+ship.shipNum+'_'+ship.color+(ship.shipNum===1&&ship.color==='green'?'.jpg':'.png')},
    enemies:visual.enemies,bullets:visual.bullets,enemyBullets:visual.enemyBullets,powerups:visual.powerups,boss:visual.boss||null});
   raf=requestAnimationFrame(render);return;
  }
  const view=fitFlightViewport(canvas.width,canvas.height);
  if(view.x>2){ctx.fillStyle='#0b090c24';ctx.fillRect(0,0,view.x,canvas.height);ctx.fillRect(canvas.width-view.x,0,view.x,canvas.height);ctx.strokeStyle='#eeb87845';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(view.x,0);ctx.lineTo(view.x,canvas.height);ctx.moveTo(canvas.width-view.x,0);ctx.lineTo(canvas.width-view.x,canvas.height);ctx.stroke();}
  ctx.save();ctx.setTransform(view.scale,0,0,view.scale,view.x,view.y);ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
  if(stage!==state.stage){stage=state.stage;setLevel(stage);updateBackground();}
  for(const e of visual.enemies)picture(ctx,e.asset,e);
  for(const b of visual.bullets)picture(ctx,state.upgraded?'laserGreen12.png':'laserRed01.png',b);
  for(const b of visual.enemyBullets)picture(ctx,'laserGreen12.png',b);
  for(const u of visual.powerups)picture(ctx,u.kind==='ammo'?'powerupBlue_bolt.png':'powerupGreen_star.png',u);
  if(visual.boss){const b=visual.boss;picture(ctx,b.hp>=300?'enemyGreen5.png':b.hp>=200?'enemyBlue5.png':b.hp>=100?'enemyRed5.png':'enemyBlack5.png',b);ctx.fillStyle='#111';ctx.fillRect(b.x,b.y-15,b.width,10);ctx.fillStyle='#f80';ctx.fillRect(b.x,b.y-15,b.width*b.hp/300,10);}
  picture(ctx,'playerShip'+ship.shipNum+'_'+ship.color+(ship.shipNum===1&&ship.color==='green'?'.jpg':'.png'),{...pilot,x:pilot.x+damageOffset(now,shakeUntil)});
  ctx.restore();raf=requestAnimationFrame(render);
 }
 function updateHud(){
  updateFlightHud(state.score,state.stage);
  const time='Time: '+state.seconds,ammo='🔫 Ammo: '+state.ammo;
  if(timerText.textContent!==time)timerText.textContent=time;
  if(ammoDisplay.textContent!==ammo)ammoDisplay.textContent=ammo;
  updateFlightArmor(state.player.hp,state.player.maxHP);

 }
 async function poll(){
  if(done)return;const sentAt=performance.now();const payload={action:'input',runId:state.runId,sequence:sequence+1,input:input()};firePulse=false;
  try{let next;try{next=await send(payload);}catch(e){if(e.status===429)await new Promise(r=>setTimeout(r,80));next=await send(payload);}
   if(done)return;const arrived=performance.now();shakeUntil=damageShake(state.player.hp,next.player.hp,arrived,shakeUntil);sample=motionFrame(state,next,arrived-received,sample(arrived-received));received=arrived;state=next;sequence=state.sequence;shipMotion.accept(state.player,arrived);updateHud();
   if(state.status!=='active'){finish(state.status==='completed'?'Boss defeated!':state.status==='death'?'Game over':state.status==='timeout'?'Time expired':'Flight abandoned');return;}
   timer=setTimeout(poll,Math.max(0,75-(performance.now()-sentAt)));
  }catch{finish('Flight connection interrupted');}
 }
 if(!ship||state.status!=='active')throw Error('No active confirmed ship');
 if(document.hidden){finish('Flight ended');return;}
 document.body.classList.add('playing');screen.style.display='none';controls.hidden=false;resizePlayfield();render();timer=setTimeout(poll,0);
}
