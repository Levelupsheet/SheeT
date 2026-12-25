// The music of the hub and the flight page (directive V2.0, K-2): which state of the score plays.
// The engine and the score are in music.js; audio.js owns the context and tells this file what the
// flight asked it to sound. The rest is read from the page: this file changes nothing in it.
//
//  hub            no flight on screen
//  flight         body.playing; intensity 1 while hostiles are falling
//  flightBoss     a guardian or boss is up (#hud-quota[data-boss] other than 'down', or the boss alarm); 1 = its rage
//  debriefWin / debriefLoss   the flight report is on screen (its data-tone)
// A planet or a race runs in a frame with its own music. While body.planet-active is set the flight's
// music carries on through the tunnel shot until the frame takes the picture (createStage in
// music.js: the frame calls hold on this page), and it comes back when the frame is gone.
import {ABYSS_MUSIC as M} from './music.js';

const COMBAT_SECONDS=9;
/** Pure: the state and intensity for what the page shows.
 *  @param {{playing:boolean,report:string|null,boss:boolean,rage:boolean,combat:boolean}} v */
export function sceneFor(v){
 if(v.report)return {state:v.report==='win'?'debriefWin':v.report==='loss'?'debriefLoss':'hub',intensity:0};
 if(!v.playing)return {state:'hub',intensity:0};
 if(v.boss)return {state:'flightBoss',intensity:v.rage?1:0};
 return {state:'flight',intensity:v.combat?1:0};
}

export function createFlightMusic(doc=globalThis.document,win=globalThis.window){
 /** @type {any} */ let music=M.createMusic({context:null});
 /** @type {any} */ let stage=null;
 let audible=true,warned=false,bossWas=false,lostWas=false,levelWas=false,lastKill=-Infinity,mood='',inFrame=false,timer=null,scene={state:'',intensity:-1};
 const now=()=>(globalThis.performance?.now?.()??0)/1000;
 const body=()=>doc?.body;
 function view(){
  const b=body(),quota=doc?.getElementById?.('hud-quota'),card=doc?.querySelector?.('#flightReport:not([hidden]) .debrief');
  const playing=!!b?.classList.contains('playing');
  // The bar's mood is there while a guardian or boss is; 'down' is its wreck.
  const mood=quota?.dataset.boss||'';
  if(mood==='down')warned=false;
  return {playing,report:card?card.dataset.tone||'neutral':null,boss:playing&&(warned||(mood!==''&&mood!=='down')),
   rage:quota?.dataset.rage!==undefined,combat:now()-lastKill<COMBAT_SECONDS,mood,levelup:!!card?.querySelector('.is-levelup')};
 }
 function refresh(){
  if(!stage||!doc)return;
  const b=body(),framed=!!b?.classList.contains('planet-active');
  // The frame is gone: its music stops and this page's returns.
  if(inFrame&&!framed)stage.clear();
  inFrame=framed;
  const v=view();
  if(!v.playing)warned=false;
  // Through a tunnel shot the flight's music stays as it is.
  if(framed)return;
  const lost=!!b?.classList.contains('flight-lost');
  if(lost&&!lostWas)music.stinger('fail');
  lostWas=lost;
  if(v.mood==='stagger'&&mood!=='stagger')music.stinger('stagger');
  mood=v.mood;
  if(bossWas&&!v.boss&&v.playing)music.stinger('kill');
  bossWas=v.boss;
  if(v.levelup&&!levelWas)music.stinger('levelup');
  levelWas=v.levelup;
  const next=sceneFor(v);
  if(next.state!==scene.state||next.intensity!==scene.intensity){
   // Into and out of the debrief there is no bar worth waiting for.
   music.set(next.state,{intensity:next.intensity,immediate:next.state.startsWith('debrief')||scene.state.startsWith('debrief')});
   scene=next;
  }
 }
 return {
  /** The page's context exists: build the engine on its music bus. @param {any} context @param {any} bus @param {any} [master] */
  attach(context,bus,master){
   if(stage||!doc||!win)return;
   music=M.createMusic({context,destination:bus});
   if(!music.ok)return;
   stage=M.createStage(win,music,{id:'flight'});
   stage.levels=()=>({master:master?.gain.value??null,music:bus.gain.value,context:context.state,scene});
   stage.bus=M.createTap(context,bus);
   try{
    const Observer=win.MutationObserver;
    if(Observer){
     const watch=new Observer(refresh);
     if(body())watch.observe(body(),{attributes:true,attributeFilter:['class']});
     const quota=doc.getElementById('hud-quota');
     if(quota)watch.observe(quota,{attributes:true,attributeFilter:['data-boss','data-rage']});
    }
   }catch{}
   timer=win.setInterval(refresh,500);
   refresh();stage.play(audible);
  },
  /** Sound is on and the Music level is above zero. @param {boolean} on */
  audible(on){audible=!!on;stage?.play(audible);},
  /** The context runs, or stopped (hidden page, before a gesture). @param {boolean} on */
  able(on){stage?.able(on);if(on)refresh();},
  // ---- what the flight asked audio.js to sound ----
  bossWarning(){warned=true;music.stinger('bossEnter');refresh();},
  bossCleared(){if(warned){warned=false;refresh();}else music.stinger('extract');},
  kill(){lastKill=now();},
  /** @param {number} tier 1 to 5 */
  roll(tier){music.stinger('roll'+Math.max(1,Math.min(5,Math.round(tier)||1)));},
  stats:()=>stage?.stats()??music.stats(),
  probe:()=>music.probe(),
  dispose(){if(timer!==null)win?.clearInterval(timer);timer=null;music.dispose();},
 };
}
