// Feeds the hub scene from the page: which ship stands on the pad, where the stage sits in the
// layout, and the player's drag. The flat ship image stays in the page for assistive technology
// and is what a browser without WebGL shows.
import {hubStage} from './hub-scene.js';
import {bindStage} from './ship-reveal.js';
import {hubFacts,catalogue} from './shipSelector.js';

// The roll's reveal draws its hull on the same pad, so the revealed ship is the one that stays.
bindStage(hubStage);

const bay=document.getElementById('holo-bay'),slot=document.getElementById('slot');
if(hubStage.active&&bay&&slot){
 let reel=null,watch=null,revealed=false,held=null;
 // Every hull in the catalogue is built and uploaded while the hub idles, so a roll's hologram
 // and its arrival create nothing.
 hubStage.prepare(catalogue().map(ship=>ship.image));
 const follow=()=>{
  if(document.body.matches('.playing,.planet-active'))return;
  const next=document.querySelector('dialog.hull-reel');
  if(next!==reel){
   watch?.disconnect();watch=null;reel=next;revealed=false;
   if(reel){
    held=null;
    // The pad is empty and the bay lights are down while the roll spins up.
    hubStage.rollBegin();
    watch=new MutationObserver(follow);watch.observe(reel,{attributes:true,attributeFilter:['data-source']});
   }else hubStage.rollEnd();
  }
  if(reel){
   frame();
   if(reel.dataset.source){
    hubStage.setShip(reel.dataset.source,reel.dataset.paint);
    if(!revealed){
     revealed=true;hubStage.rollReveal(Number(reel.dataset.tier)||1);
     // The revealed hull stays on the pad when the roll closes, until the hangar's own record
     // names it (a replacement is read back from the server first): the ship is never swapped
     // out and back, and never arrives twice.
     held={source:reel.dataset.source,paint:reel.dataset.paint,until:performance.now()+6000};
    }
    // Once the hull is on the pad the flat picture of it is not drawn as well.
    const ready=()=>{
     if(!reel?.isConnected)return;
     if(hubStage.shown(reel.dataset.source))reel.firstElementChild.classList.add('mesh-ready');
     else if(!hubStage.failed(reel.dataset.source))setTimeout(ready,80);
    };
    ready();
   }else hubStage.setShip(null);
   return;
  }
  frame();
  const facts=hubFacts();
  if(held){
   if(facts.ship?.image===held.source||performance.now()>held.until)held=null;
   else{hubStage.setShip(held.source,held.paint);setTimeout(follow,300);return;}
  }
  hubStage.setShip(facts.ship?.image||null,facts.ship?.color);
  hubStage.setStage(facts.stage);
  if((facts.ship?.image||'')!==watched)watchHull(facts.ship?.image||'',0);
 };
 // If the 3D hull cannot be built, the flat picture of the ship is shown in its place instead
 // of an empty pad; the scene is asked again a few times in case the picture was only slow.
 let hullWatch=0,watched='';
 function watchHull(source,turn){
  clearTimeout(hullWatch);watched=source;
  if(!source||hubStage.shown(source)){slot.classList.remove('is-flat');return;}
  if(hubStage.failed(source))slot.classList.add('is-flat');
  if(turn<40)hullWatch=setTimeout(()=>{if(source===watched)watchHull(source,turn+1);},600);
 }
 document.addEventListener('abyss:hub',follow);
 new MutationObserver(follow).observe(document.body,{childList:true,attributes:true,attributeFilter:['class']});
 // The ship is framed in whatever part of the screen is showing it: the hub's stage, the
 // open area of a first-flight step, or the reveal's slot.
 const view=document.getElementById('step-view');
 function frame(){
  const slotBox=reel?.querySelector('.reveal-slot');
  // Under the flight report the ship sits in the report's own open area (debrief.js frames it).
  const box=slotBox||document.querySelector('#flightReport:not([hidden]) .debrief__stage')||(view&&view.offsetWidth?view:bay);
  const rect=box.getBoundingClientRect();
  if(rect.width>0&&rect.height>0)hubStage.setFrame(rect);
 }
 const sizes=new ResizeObserver(frame);sizes.observe(bay);if(view)sizes.observe(view);
 addEventListener('resize',frame);
 frame();follow();

 // Drag the ship, or use the arrow keys on it, to turn it. A drag never opens the ship manager;
 // a plain tap still does.
 let drag=null,dragged=false;
 slot.addEventListener('pointerdown',e=>{drag={x:e.clientX,id:e.pointerId};dragged=false;try{slot.setPointerCapture(e.pointerId);}catch{}});
 slot.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x;
  if(Math.abs(dx)>6)dragged=true;
  if(dragged){hubStage.spin(dx*.012);drag.x=e.clientX;}
 });
 const end=()=>{drag=null;};
 slot.addEventListener('pointerup',end);slot.addEventListener('pointercancel',end);
 slot.addEventListener('click',e=>{if(dragged){e.stopImmediatePropagation();e.preventDefault();dragged=false;}},true);
 slot.addEventListener('keydown',e=>{
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();hubStage.spin(e.key==='ArrowLeft'?-.6:.6);
 });
}
