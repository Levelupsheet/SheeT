// The cinematic seams of a flight (directive V2.0 packages E, G and D-6): the dive to a planet, the
// rise back from it, the turn into a wormhole, the burst out of its far mouth, and the loss of the
// ship. Presentation only. The curves are pure so they can be tested; nothing here reads or changes
// game state, and with motion reduced every shot is still (the seam is then a short cross-fade).
import {settings} from './settings.js';
import {calmMotion} from './boss-read.js';

let media=null;
/** Motion reduced: the device preference, unless the pilot overrode it in Settings. */
export function calm(){
 media??=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')||null;
 return calmMotion(settings,media);
}
/** Screen shake setting to a multiplier. Anything unknown reads as Full (today's behaviour). */
export const SHAKE=Object.freeze({off:0,reduced:.4,full:1});
export const shakeScale=(level=settings.shake)=>SHAKE[level]??1;

const clamp=v=>Math.max(0,Math.min(1,v));
export const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
/** How long each shot runs, in milliseconds: [full motion, reduced motion]. Package L: a dive or a
 *  tunnel under 4 s, the way out of a wormhole under 3 s. */
export const SHOT_MS=Object.freeze({dive:[2100,260],rise:[1300,220],gate:[760,220],exit:[1400,220],exitShort:[900,220],death:[1500,320]});
export const shotMs=(kind,still=calm())=>SHOT_MS[kind][still?1:0];

const REST=Object.freeze({ship:Object.freeze({to:0,z:0,scale:1,roll:0,pitch:0,turn:0}),cam:Object.freeze({to:0,zoom:1,tilt:0,roll:0}),warp:0});
/**
 * Where the ship and the camera are at fraction `k` (0 to 1) of a shot.
 * ship.to: 0 at its own place, 1 at the shot's focus (the planet's limb, the gate's mouth).
 * ship.z: lift off the play plane. ship.scale: drawn size. roll, pitch, turn: radians added.
 * cam.to: the camera's aim, 0 at rest and 1 on the focus. cam.zoom: its distance (1 at rest).
 * cam.tilt and cam.roll: radians added to the rest pose. Every shot that ends in play ends at rest.
 */
export function shotPose(kind,k,side=1){
 k=clamp(k);
 switch(kind){
  case 'dive':{
   // 0 to 0.19: the instruments leave. Then the ship rolls and noses down at the limb while the
   // camera tilts forward and drops behind it; the planet swings up to fill the frame.
   const e=smooth((k-.19)/.62),late=smooth((k-.5)/.5);
   return {ship:{to:e,z:60*e,scale:1-.6*e,roll:side*.95*Math.sin(Math.PI*Math.min(1,e*1.15)),pitch:-.62*e,turn:e},
    cam:{to:.86*e,zoom:1-.56*e-.06*late,tilt:.42*e,roll:side*.05*e},warp:late*.6};
  }
  case 'rise':{
   // The reverse, settling: the ship climbs back to the plane, the camera returns to the flight view.
   const e=1-smooth(k/.92);
   return {ship:{to:0,z:30*e,scale:1-.5*e,roll:-side*.5*e,pitch:.5*e,turn:0},cam:{to:.5*e,zoom:1-.42*e,tilt:.38*e,roll:-side*.04*e},warp:e*.5};
  }
  case 'gate':{
   const e=smooth(k);
   return {ship:{to:e,z:10*e,scale:1-.78*e,roll:side*1.25*Math.sin(Math.PI*e),pitch:-.3*e,turn:e},cam:{to:.8*e,zoom:1-.5*e,tilt:.2*e,roll:side*.12*e},warp:e};
  }
  case 'exit':case 'exitShort':{
   // Out of the far mouth: the camera, still behind the ship, rises and rotates into the flight view.
   const e=1-smooth(k/.9);
   return {ship:{to:0,z:90*e,scale:1+1.5*e,roll:side*.9*e,pitch:.35*e,turn:0},cam:{to:.7*e,zoom:1-.5*e,tilt:.5*e,roll:side*.42*e},warp:Math.max(e,1-clamp(k*1.6))};
  }
  case 'death':{
   // A slow push toward the wreck as it breaks up; it ends on the debrief, not in play.
   const e=smooth(k);
   return {ship:{...REST.ship},cam:{to:.62*smooth(k*2.2),zoom:1-.24*e,tilt:.1*e,roll:side*.05*e},warp:0};
  }
 }
 return REST;
}

/** A running shot for the renderer: `at(now)` gives the state's `shot` field, or null when over. */
export function shot(kind,{x=0,y=0,side=1,start=performance.now(),still=calm()}={}){
 const ms=shotMs(kind,still);
 return {kind,ms,start,still,
  fraction:now=>clamp((now-start)/ms),
  over:now=>now-start>=ms,
  at(now){const k=clamp((now-start)/ms);return k>=1&&kind!=='dive'&&kind!=='gate'&&kind!=='death'?null:{kind,k,x,y,side,still};}};
}

// ---- The instruments leave and return in sequence (transform and opacity only) ----
// The dock only fades: sliding it costs the compositor a frame gap of about 200 ms the first time
// in a while (measured on a desktop GPU; its bevelled buttons are rastered again as a moving layer).
const GROUPS=[['#hud .hud-row3',-1],['#hud-quota',-1],['#hud .hud-bars',-1],['#hud .hud-top',-1],['#dock',0]];
const running=new Set();
function settle(){for(const a of running)try{a.cancel();}catch{}running.clear();}
function play(el,frames,options){
 if(!el?.animate)return null;
 // Kept until the next settle: a slide that has finished still holds its element off screen (fill).
 const a=el.animate(frames,options);running.add(a);
 return a;
}
/** Slide the instruments off. Resolves when the last has gone; the caller then hides them. */
export function hudLeave(doc=globalThis.document){
 settle();
 const still=calm(),jobs=[];
 GROUPS.forEach(([sel,dir],i)=>{
  const a=play(doc.querySelector(sel),still||!dir?[{opacity:1},{opacity:0}]:[{opacity:1,translate:'0 0'},{opacity:0,translate:'0 '+dir*44+'px'}],
   {duration:still?140:260,delay:still?0:i*55,easing:'cubic-bezier(.5,0,.9,.4)',fill:'forwards'});
  if(a)jobs.push(a.finished.catch(()=>{}));
 });
 return Promise.all(jobs);
}
/** Bring the instruments back, top row first, the dock last. They must already be shown. */
export function hudArrive(doc=globalThis.document){
 settle();
 const still=calm();
 [...GROUPS].reverse().forEach(([sel,dir],i)=>{
  play(doc.querySelector(sel),still||!dir?[{opacity:0},{opacity:1}]:[{opacity:0,translate:'0 '+dir*44+'px'},{opacity:1,translate:'0 0'}],
   {duration:still?140:300,delay:still?0:120+i*70,easing:'cubic-bezier(.1,.7,.3,1)',fill:'backwards'});
 });
}
/** Drop any slide still applied (the instruments are about to be hidden or shown outright). */
export const hudSettle=settle;

// ---- Cinematic bars for a shot that leaves play (E-1 step 1) ----
// Once the dock has slid away the strip it stood on is empty: a bar eases in there and one to
// match at the top, so the frame is a letterbox and never a field with a blank band under it.
let bars=null;
export function barsIn(doc=globalThis.document){
 if(bars||calm()||!doc?.body)return;
 bars=doc.createElement('div');bars.className='seam-bars';bars.setAttribute('aria-hidden','true');
 bars.append(doc.createElement('i'),doc.createElement('i'));doc.body.append(bars);
}
export function barsOut(){bars?.remove();bars=null;}

// A round mouth that opens or closes over a picture that stays where it is, with transforms only:
// a disc is scaled to `size(k)` of its full width while the picture inside it is scaled by the
// inverse, so the two cancel on the picture and only the mouth is seen to move. Returned as two
// keyframe lists for the Web Animations API, sampled finely enough that the picture holds still
// (between two samples the product of the scales strays from 1 by the square of their ratio's
// excess; the large ratios are where the mouth is a few pixels wide).
/** @param {(k:number)=>number} size the mouth's width, 0..1, over the shot's 0..1
 *  @param {number} [steps] */
export function iris(size,steps=40){
 const disc=[],picture=[];
 for(let i=0;i<=steps;i++){
  const k=i/steps,s=Math.max(0,Math.min(1,size(k)));
  disc.push({offset:k,transform:'scale('+s.toFixed(4)+')'});
  picture.push({offset:k,transform:'scale('+(1/Math.max(.05,s)).toFixed(4)+')'});
 }
 return {disc,picture};
}
/** The mouth opening on a tunnel (G-1): slowly, then all at once. @param {number} k */
export const irisOpen=k=>clamp(k)**2.4;
/** The mouth collapsing behind the ship (G-7): fast to a small ring, which then shuts. @param {number} k */
export const irisShut=k=>{k=clamp(k);return k<.78?1-.92*(1-(1-k/.78)**2.2):.08*(1-((k-.78)/.22)**2);};
