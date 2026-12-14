// Pilot input for both flight modes. Produces the same command the simulation
// accepts: steering, fire and extract. Nothing here touches game state.
import {WIDTH,HEIGHT} from './abyss-simulation.js';
import {stage3d} from './render3d.js';
import {flightTarget} from './render-motion.js';
import {settings} from './settings.js';

const STEER_KEYS=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'];
const HOLD_MS=650;
// On touch the ship flies just above the finger, so it is never hidden under it.
const TOUCH_LIFT=120;

export function createControls({canvas,fireButton,extractButton,onExtractHold,onPause}){
 const keys=new Set(),off=[];
 let mouse=null,target=null,pointer=null,fire=false,firePad=false,extract=false,holdStart=0,holdTimer=0,holdFrame=0;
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
 }
 function swallow(e){e.preventDefault();e.stopImmediatePropagation();}
 listen(window,'keydown',e=>{
  if(e.code==='Space'&&e.target.closest?.('.planet-route'))return;
  if(e.code==='Escape'||e.code==='KeyP'){swallow(e);onPause?.();return;}
  if(e.code==='KeyE'){swallow(e);if(!e.repeat)startHold();return;}
  if(e.code==='KeyW'&&e.shiftKey){swallow(e);if(!e.repeat)pending='warp';return;}
  if(!STEER_KEYS.includes(e.code)&&e.code!=='Space')return;
  swallow(e);keys.add(e.code);if(e.code!=='Space')mouse=target=null;
 },true);
 listen(window,'keyup',e=>{
  if(e.code==='KeyE'){swallow(e);endHold();return;}
  if(keys.delete(e.code))swallow(e);
 },true);
 listen(canvas,'pointerdown',e=>{if(pointer!==null)return;swallow(e);pointer=e.pointerId;try{canvas.setPointerCapture(pointer);}catch{}mouse=null;aim(e);if(e.pointerType==='mouse'&&e.button===0)fire=true;},true);
 // A mouse steers by hovering: the ship follows the cursor, the button fires.
 listen(canvas,'pointermove',e=>{if(pointer===e.pointerId||e.pointerType==='mouse'){if(pointer===e.pointerId)swallow(e);if(e.pointerType==='mouse')mouse=e;else aim(e);}},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,e=>{if(pointer!==e.pointerId)return;pointer=null;if(e.pointerType==='mouse')fire=false;if(type!=='pointerup')mouse=target=null;},true);
 listen(canvas,'contextmenu',e=>e.preventDefault());
 for(const el of [fireButton,extractButton])listen(el,'contextmenu',e=>e.preventDefault());
 // iOS Safari: stop pinch and double-tap zoom while flying. Taps on HUD buttons and menus still click.
 for(const type of ['gesturestart','gesturechange','dblclick'])listen(document,type,e=>{if(e.cancelable)e.preventDefault();},{passive:false,capture:true});
 listen(fireButton,'pointerdown',e=>{swallow(e);fire=true;fireButton.classList.add('is-firing');try{fireButton.setPointerCapture(e.pointerId);}catch{}haptic(6);},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(fireButton,type,()=>{fire=false;fireButton.classList.remove('is-firing');},true);
 listen(fireButton,'click',e=>{if(e.detail===0){fire=true;setTimeout(()=>{fire=false;},120);}});
 // Extraction asks for a deliberate hold so it is never triggered by a stray tap.
 function startHold(){
  if(extract||!extractButton||extractButton.disabled)return;
  holdStart=performance.now();extractButton.classList.add('is-holding');
  const paint=()=>{const k=Math.min(1,(performance.now()-holdStart)/HOLD_MS);extractButton.style.setProperty('--hold',k);if(k<1&&holdStart)holdFrame=requestAnimationFrame(paint);};
  paint();
  holdTimer=setTimeout(()=>{extract=true;holdStart=0;extractButton.classList.remove('is-holding');extractButton.classList.add('is-armed');haptic([18,40,18]);onExtractHold?.();},HOLD_MS);
 }
 function endHold(){if(!holdStart)return;holdStart=0;clearTimeout(holdTimer);cancelAnimationFrame(holdFrame);extractButton?.classList.remove('is-holding');extractButton?.style.setProperty('--hold',0);}
 listen(extractButton,'pointerdown',e=>{swallow(e);try{extractButton.setPointerCapture(e.pointerId);}catch{}startHold();},true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(extractButton,type,endHold,true);
 listen(extractButton,'keydown',e=>{if(e.code==='Enter'||e.code==='Space'){swallow(e);if(!e.repeat)startHold();}},true);
 listen(extractButton,'keyup',e=>{if(e.code==='Enter'||e.code==='Space'){swallow(e);endHold();}},true);
 let pending=null;
 for(const kind of ['immune','warp']){
  const button=document.getElementById(kind);
  const use=()=>{if(!button.disabled&&!button.hidden){pending=kind;haptic(26);}};
  listen(button,'pointerdown',e=>{swallow(e);use();},true);
  listen(button,'click',e=>{if(!e.detail)use();});
 }
 const release=()=>{pending=null;keys.clear();mouse=target=null;pointer=null;fire=false;fireButton?.classList.remove('is-firing');endHold();};
 listen(window,'blur',release);
 return {
  input(send=false){
   // Project only the latest high-frequency mouse event at each input sample.
   if(mouse){aim(mouse);mouse=null;}
   let dx=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
   let dy=Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW'));
   let aimAt=target;firePad=false;
   try{
    const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
    if(pad){
     if(Math.abs(pad.axes[0])>.3){dx=Math.sign(pad.axes[0]);aimAt=null;}
     if(Math.abs(pad.axes[1])>.3){dy=Math.sign(pad.axes[1]);aimAt=null;}
     firePad=Boolean(pad.buttons[0]?.pressed||pad.buttons[7]?.pressed||pad.buttons[5]?.pressed);
     if(pad.buttons[3]?.pressed&&!holdStart&&!extract)startHold();
     if(!pad.buttons[3]?.pressed&&holdStart&&!keys.has('KeyE'))endHold();
    }
   }catch{}
   if(dx||dy)target=aimAt=null;
   const shoot=fire||firePad||keys.has('Space');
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
