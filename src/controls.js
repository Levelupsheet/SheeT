// Pilot input for both flight modes. Produces the same command the simulation
// accepts: steering, fire and extract. Nothing here touches game state.
import {WIDTH,HEIGHT} from './abyss-simulation.js';
import {followViewport} from './flight-viewport.js';
import {stage3d} from './render3d.js';
import {flightTarget} from './render-motion.js';
import {settings} from './settings.js';

const STEER_KEYS=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'];
const HOLD_MS=650;
// On touch the ship flies just above the finger, so it is never hidden under it.
const TOUCH_LIFT=120;

export function createControls({canvas,fireButton,extractButton,onExtractHold,onPause,onDisconnect,blocked=()=>false}){
 const keys=new Set(),off=[followViewport(stage3d.refitViewport)];
 let mouse=null,rest=null,target=null,pointer=null,fire=false,assistTimer=0,extract=false,owner=null,holdStart=0,holdTimer=0,holdFrame=0;
 const triggers=new Set();
 const controller=()=>{
  try{return Array.from(navigator.getGamepads?.()||[]).find(p=>p&&p.connected!==false);}
  catch{return null;} // Permissions policy can deny access inside an embed.
 };
 let menuHeld=false,chargerHeld=false;
 const inactive=()=>document.hidden||blocked();
 const listen=(el,type,fn,opts)=>{if(!el)return;el.addEventListener(type,fn,opts);off.push(()=>el.removeEventListener(type,fn,opts));};
 function toWorld(event){
  const point=stage3d.toGame(event.clientX,event.clientY);
  if(point)return point;
  const r=canvas.getBoundingClientRect();
  return flightTarget(event.clientX-r.left,event.clientY-r.top,r.width,r.height);
 }
 function aim(event){
  const p=toWorld(event),lift=event.pointerType==='touch'||event.pointerType==='pen'?TOUCH_LIFT:0;
  target={x:Math.max(0,Math.min(WIDTH,p.x)),y:Math.max(0,Math.min(HEIGHT,p.y-lift))};
  // The desktop depth camera follows the ship, so a cursor at rest is mapped again at each
  // input sample: the ship settles under the cursor, not where the cursor pointed a moment ago.
  rest=event.pointerType==='mouse'&&stage3d.view()==='depth'?{clientX:event.clientX,clientY:event.clientY,pointerType:'mouse'}:null;
 }
 function swallow(e){e.preventDefault();e.stopImmediatePropagation();}
 listen(window,'keydown',e=>{
  if(e.code==='KeyP'&&e.target.closest?.('#pauseMenu')&&!e.repeat){swallow(e);onPause?.();return;}
  if(inactive()||e.target.closest?.('dialog,.planet-route')||(e.target===extractButton&&e.code==='Space'))return;
  if(e.code==='Escape'||e.code==='KeyP'){swallow(e);if(!e.repeat)onPause?.();return;}
  if(e.code==='KeyE'){swallow(e);if(!e.repeat)startHold('KeyE');return;}
  if(e.code==='KeyQ'){swallow(e);if(!e.repeat)pending='charger';return;}
  if(e.code==='KeyW'&&e.shiftKey){swallow(e);if(!e.repeat)pending='warp';return;}
  if(!STEER_KEYS.includes(e.code)&&e.code!=='Space')return;
  swallow(e);keys.add(e.code);if(e.code!=='Space')mouse=target=null;
 },true);
 listen(window,'keyup',e=>{
  if(e.code==='KeyE'){if(owner==='KeyE')swallow(e);endHold('KeyE');return;}
  if(keys.delete(e.code))swallow(e);
 },true);
 listen(canvas,'pointerdown',e=>{if(inactive()||pointer!==null)return;swallow(e);pointer=e.pointerId;try{canvas.setPointerCapture(pointer);}catch{}mouse=null;aim(e);if(e.pointerType==='mouse'&&e.button===0)fire=true;},true);
 // A mouse steers by hovering: the ship follows the cursor, the button fires.
 listen(canvas,'pointermove',e=>{if(!inactive()&&(pointer===e.pointerId||e.pointerType==='mouse')){if(pointer===e.pointerId)swallow(e);if(e.pointerType==='mouse')mouse=e;else aim(e);}},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,e=>{if(pointer!==e.pointerId)return;pointer=null;if(e.pointerType==='mouse')fire=false;if(type!=='pointerup')mouse=target=null;},true);
 listen(canvas,'contextmenu',e=>e.preventDefault());
 for(const el of [fireButton,extractButton])listen(el,'contextmenu',e=>e.preventDefault());
 // iOS Safari: stop pinch and double-tap zoom while flying. Taps on HUD buttons and menus still click.
 for(const type of ['gesturestart','gesturechange','dblclick'])listen(document,type,e=>{
  if(!e.cancelable||inactive()||e.target.closest?.('dialog[open]')?.open)return;
  // iOS can target the common ancestor of two fingers (body or document).
  if(type!=='dblclick'||e.target===canvas||e.target.closest?.('#dock,#hud'))e.preventDefault();
 },{passive:false,capture:true});
 listen(fireButton,'pointerdown',e=>{if(inactive())return;swallow(e);triggers.add(e.pointerId);fireButton.classList.add('is-firing');try{fireButton.setPointerCapture(e.pointerId);}catch{}haptic(6);},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(fireButton,type,e=>{triggers.delete(e.pointerId);if(!triggers.size)fireButton.classList.remove('is-firing');},true);
 listen(fireButton,'click',e=>{if(!inactive()&&e.detail===0){clearTimeout(assistTimer);assistTimer=setTimeout(()=>{assistTimer=0;},120);}});
 // Extraction asks for a deliberate hold so it is never triggered by a stray tap.
 // A release from another device cannot cancel or inherit a partial hold.
 function startHold(source){
  if(inactive()||owner!==null||extract||!extractButton||extractButton.disabled)return;
  owner=source;holdStart=performance.now();extractButton.classList.add('is-holding');
  const paint=()=>{
   const k=Math.min(1,(performance.now()-holdStart)/HOLD_MS);
   extractButton.style.setProperty('--hold',k);
   if(k<1&&owner!==null)holdFrame=requestAnimationFrame(paint);
  };
  paint();
  holdTimer=setTimeout(()=>{
   const pad=source==='pad'?controller():null;
   if(inactive()||extractButton.disabled||(source==='pad'&&!pad?.buttons[3]?.pressed)){endHold(source);return;}
   endHold(source);extract=true;extractButton.classList.add('is-armed');haptic([18,40,18]);onExtractHold?.();
  },HOLD_MS);
 }
 function endHold(source){
  if(owner===null||source!==owner)return;
  owner=null;clearTimeout(holdTimer);cancelAnimationFrame(holdFrame);
  extractButton.classList.remove('is-holding');extractButton.style.setProperty('--hold',0);
 }
 listen(extractButton,'pointerdown',e=>{swallow(e);try{extractButton.setPointerCapture(e.pointerId);}catch{}startHold(e.pointerId);},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(extractButton,type,e=>endHold(e.pointerId),true);
 listen(extractButton,'keydown',e=>{if(e.code==='Enter'||e.code==='Space'){swallow(e);if(!e.repeat)startHold(e.code);}},true);
 listen(extractButton,'keyup',e=>{if(e.code==='Enter'||e.code==='Space'){swallow(e);endHold(e.code);}},true);
 listen(extractButton,'blur',()=>{if(owner==='Enter'||owner==='Space')endHold(owner);});
 let pending=null;
 for(const kind of ['immune','warp','charger']){
  const button=document.getElementById(kind);
  const use=()=>{if(!inactive()&&!button.disabled&&!button.hidden){pending=kind;haptic(26);}};
  listen(button,'pointerdown',e=>{swallow(e);use();},true);
  listen(button,'click',e=>{if(!e.detail)use();});
 }
 const release=()=>{pending=null;keys.clear();mouse=target=null;pointer=null;fire=false;triggers.clear();
  clearTimeout(assistTimer);assistTimer=0;fireButton?.classList.remove('is-firing');
  endHold(owner);extract=false;extractButton?.classList.remove('is-armed');};
 listen(window,'blur',release);
 listen(window,'gamepaddisconnected',()=>{menuHeld=false;release();if(!inactive())onDisconnect?.();});
 listen(document,'visibilitychange',()=>{if(document.hidden)release();});
 return {
  pollMenu(){
   const pressed=Boolean(controller()?.buttons[9]?.pressed);
   if(pressed&&!menuHeld&&!document.hidden)onPause?.();
   menuHeld=pressed;
  },
  input(send=false){
   if(inactive())return {dx:0,dy:0,fire:false};
   // Project only the latest high-frequency mouse event at each input sample.
   if(mouse){aim(mouse);mouse=null;}
   else if(rest&&target)aim(rest);
   let dx=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
   let dy=Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW'));
   let aimAt=target;
   const pad=controller();
   if(pad){
    if(Math.abs(pad.axes[0])>.3){dx=Math.sign(pad.axes[0]);aimAt=null;}
    if(Math.abs(pad.axes[1])>.3){dy=Math.sign(pad.axes[1]);aimAt=null;}
   }
   const charge=!!pad?.buttons[4]?.pressed;
   if(charge&&!chargerHeld)pending='charger';
   chargerHeld=charge;
   const firePad=Boolean(pad?.buttons[0]?.pressed||pad?.buttons[7]?.pressed||pad?.buttons[5]?.pressed);
   if(pad?.buttons[3]?.pressed)startHold('pad');
   else endHold('pad');
   if(dx||dy)target=aimAt=null;
   const shoot=fire||triggers.size>0||!!assistTimer||firePad||keys.has('Space');
   const command=aimAt?{dx:0,dy:0,fire:shoot,target:{x:aimAt.x,y:aimAt.y}}:{dx,dy,fire:shoot};
   if(send&&pending){command.use=pending;pending=null;}
   if(extract)command.extract=true;
   return command;
  },
  extracting:()=>extract,
  release,
  dispose(){release();off.forEach(fn=>fn());}
 };
}
export function haptic(pattern){
 if(!settings.haptics)return;
 try{if(navigator.vibrate?.(pattern))return;}catch{}
 try{
  const motor=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.vibrationActuator?.playEffect)?.vibrationActuator;
  const duration=Array.isArray(pattern)?pattern.reduce((t,n)=>t+n,0):pattern;
  motor?.playEffect('dual-rumble',{duration,startDelay:0,weakMagnitude:.45,strongMagnitude:.65})?.catch(()=>{});
 }catch{}
}
