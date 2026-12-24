// Page-wide touch behaviour for the hangar and for flight.
import {guardTouch} from './touch-guard.js';

// Flight controls are pointer driven: the play surface, the dock and the landing prompt
// never hand a touch to Safari. Everything else keeps native taps and scrolling, and only
// loses the double tap that would zoom the page or open the text magnifier.
guardTouch({held:'#gameCanvas,#gameCanvas3d,#dock,#hud-extract,#hud-vignette,.rift,.race-gate,.race-tunnel'});

// Which kind of input was used last. Styles show focus rings after keys only.
{
 const root=document.documentElement;
 addEventListener('pointerdown',()=>root.classList.add('pointer-input'),true);
 addEventListener('keydown',e=>{if(!e.metaKey&&!e.ctrlKey&&!e.altKey)root.classList.remove('pointer-input');},true);
}

// My ships and Mission briefing open in place, below the fold on a phone: bring what was
// just opened into view. Only after a real tap; the page may open one itself while loading.
for(const id of ['previousClaimsBox','legend']){
 const box=document.getElementById(id);let asked=false;
 box?.querySelector('summary')?.addEventListener('click',()=>{asked=true;});
 box?.addEventListener('toggle',()=>{
  if(!asked||!box.open)return;asked=false;
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(()=>box.scrollIntoView({block:box.offsetHeight>innerHeight*.8?'start':'nearest',behavior:calm?'auto':'smooth'}));
 });
}
