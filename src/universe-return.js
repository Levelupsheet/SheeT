// "Return to Universe" (directive V2.0, A-5): the pull that brought the pilot in, played backwards
// in 400 ms, then the navigation. One listener for the hub's link and the report's button. With
// motion reduced it is a 250 ms fade. Nothing personal goes in the address; the link's own href
// (it ends in #return) is where the page goes.
import {playUi} from './audio.js';
export const LEAVE_MS=400,LEAVE_CALM_MS=250;
let leaving=0;
function calm(){
 const root=document.documentElement.classList;
 if(root.contains('ak-reduce-motion'))return true;
 return !root.contains('ak-allow-motion')&&!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
function reset(){
 clearTimeout(leaving);leaving=0;
 document.body.classList.remove('leaving-abyss');
 document.querySelector('.abyss-leave')?.remove();
}
export function leaveToUniverse(href){
 if(leaving||!href)return;
 const still=calm(),veil=document.createElement('div');
 veil.className='abyss-leave'+(still?' abyss-leave--calm':'');veil.setAttribute('aria-hidden','true');
 document.body.append(veil);document.body.classList.add('leaving-abyss');
 leaving=setTimeout(()=>{location.assign(href);},still?LEAVE_CALM_MS:LEAVE_MS);
}
if(typeof document?.addEventListener==='function'){
 document.addEventListener('click',e=>{
  const control=e.target?.closest?.('#universe-return,#flightReport [data-action="universe"]');
  if(!control||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const href=document.getElementById('universe-return')?.href;
  if(!href)return;
  // The report's own listener (flight.js) navigates at once: this one runs first and takes the press.
  e.preventDefault();e.stopPropagation();
  try{playUi('press');}catch{}
  leaveToUniverse(href);
 },true);
 // Back from the Universe by the browser's Back button: the page is as it was left.
 globalThis.addEventListener?.('pageshow',e=>{if(e.persisted)reset();});
}
