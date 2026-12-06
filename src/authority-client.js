// Explicit staging-only renderer. The server is authoritative; no scores, hit claims,
// RNG, elapsed time or coordinates are sent.
import {renderFlightReport,updateFlightReceipt} from './practice-run.js';
import {rewardFlightsEnabled} from './shipSelector.js';
import {setLevel,resizePlayfield} from './state.js';
import {updateBackground} from './levels.js';
const W=720,H=1000;
const assets=new Map();
function sprite(name){if(!assets.has(name)){const img=new Image();img.src='/Sprites/'+name;assets.set(name,img);}return assets.get(name);}
function picture(ctx,name,o){const img=sprite(name);if(img.complete&&img.naturalWidth)ctx.drawImage(img,o.x,o.y,o.width,o.height);}
export const authorityPreviewAllowed=()=>rewardFlightsEnabled()||(location.hostname==='abyss-staging.sheethole.net'&&new URLSearchParams(location.search).get('authoritative')==='1');
async function send(input){
 const res=await fetch('/api/sheet/authority',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(input.action==='claim'?6500:5000)});
 if(!res.ok){const error=new Error('Staging server unavailable ('+res.status+')');error.status=res.status;throw error;}
 return res.json();
}
export async function runAuthority(){
 if(!authorityPreviewAllowed())throw Error('Verified flights unavailable');
 const screen=document.getElementById('startScreen'),canvas=document.getElementById('gameCanvas'),ctx=canvas.getContext('2d'),fireButton=document.querySelector('[data-flight="Space"]'),controls=document.getElementById('flightControls');
 let state=await send({action:'start',requestId:crypto.randomUUID()}),sequence=state.sequence,done=false,stage=0,timer,raf,fire=false,target=null,pointer=null,keys=new Set(),ship=state.ship;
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
 function moveTarget(event){const r=canvas.getBoundingClientRect();target={x:(event.clientX-r.left)*W/r.width,y:(event.clientY-r.top)*H/r.height};}
 function capture(event){event.preventDefault();event.stopImmediatePropagation();}
 listen(window,'keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','Space'].includes(e.code))return;capture(e);keys.add(e.code);target=null;},true);
 listen(window,'keyup',e=>{if(!keys.has(e.code))return;capture(e);keys.delete(e.code);},true);
 listen(canvas,'pointerdown',e=>{capture(e);pointer=e.pointerId;canvas.setPointerCapture(pointer);moveTarget(e);},true);
 listen(canvas,'pointermove',e=>{if(pointer===e.pointerId){capture(e);moveTarget(e);}},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,e=>{if(pointer===e.pointerId){capture(e);pointer=null;if(type!=='pointerup')target=null;}},true);
 listen(fireButton,'pointerdown',e=>{capture(e);fire=true;fireButton.setPointerCapture(e.pointerId);},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(fireButton,type,e=>{capture(e);fire=false;},true);
 listen(window,'blur',()=>{keys.clear();target=null;fire=false;});
 listen(document,'visibilitychange',()=>{if(document.hidden)finish('Staging run ended');});
 listen(window,'pagehide',()=>finish('Staging run ended'));
 function input(){
  let dx=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA')),dy=Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW')),shoot=fire||keys.has('Space');
  if(target){const x=target.x-state.player.x-state.player.width/2,y=target.y-state.player.y-state.player.height/2;dx=Math.abs(x)>35?Math.sign(x):0;dy=Math.abs(y)>35?Math.sign(y):0;}
  try{const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);if(pad){if(Math.abs(pad.axes[0])>.3)dx=Math.sign(pad.axes[0]);if(Math.abs(pad.axes[1])>.3)dy=Math.sign(pad.axes[1]);shoot=shoot||Boolean(pad.buttons[0]?.pressed||pad.buttons[7]?.pressed);}}catch{}
  return {dx,dy,fire:shoot};
 }
 function render(){
  if(done)return;
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  if(stage!==state.stage){stage=state.stage;setLevel(stage);updateBackground();}
  for(const e of state.enemies)picture(ctx,e.asset,e);
  for(const b of state.bullets)picture(ctx,state.upgraded?'laserGreen12.png':'laserRed01.png',b);
  for(const b of state.enemyBullets)picture(ctx,'laserGreen12.png',b);
  for(const u of state.powerups)picture(ctx,u.kind==='ammo'?'powerupBlue_bolt.png':'powerupGreen_star.png',u);
  if(state.boss){const b=state.boss;picture(ctx,b.hp>=300?'enemyGreen5.png':b.hp>=200?'enemyBlue5.png':b.hp>=100?'enemyRed5.png':'enemyBlack5.png',b);ctx.fillStyle='#111';ctx.fillRect(b.x,b.y-15,b.width,10);ctx.fillStyle='#f80';ctx.fillRect(b.x,b.y-15,b.width*b.hp/300,10);}
  picture(ctx,'playerShip'+ship.shipNum+'_'+ship.color+(ship.shipNum===1&&ship.color==='green'?'.jpg':'.png'),state.player);
  document.getElementById('scoreDisplay').textContent='Score: '+state.score+' | Stage: '+state.stage;
  document.getElementById('timerText').textContent='Time: '+state.seconds;
  document.getElementById('ammoDisplay').textContent='🔫 Ammo: '+state.ammo;
  document.getElementById('healthBar').style.width=(state.player.hp/state.player.maxHP*290)+'px';
  raf=requestAnimationFrame(render);
 }
 async function poll(){
  if(done)return;const payload={action:'input',runId:state.runId,sequence:sequence+1,input:input()};
  try{let next;try{next=await send(payload);}catch(e){if(e.status===429)await new Promise(r=>setTimeout(r,80));next=await send(payload);}
   if(done)return;state=next;sequence=state.sequence;
   if(state.status!=='active'){finish(state.status==='completed'?'Boss defeated!':state.status==='death'?'Game over':state.status==='timeout'?'Time expired':'Staging run abandoned');return;}
   timer=setTimeout(poll,100);
  }catch{finish('Staging connection interrupted');}
 }
 if(!ship||state.status!=='active')throw Error('No active confirmed ship');
 if(document.hidden){finish('Staging run ended');return;}
 document.body.classList.add('playing');screen.style.display='none';controls.hidden=false;resizePlayfield();render();timer=setTimeout(poll,100);
}
