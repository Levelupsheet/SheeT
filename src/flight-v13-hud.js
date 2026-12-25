// HUD for flight rules v13 and the instrument layout of directive D-1: the pure reads the
// instruments are written from (clock, hull, stored shield, objective and boss line, the note queue,
// the side a hit came from), the boss bar's states, the shield ring and burst, the one-time
// auto-shield tip and the boss name plate. Its few nodes are made once and reused by every flight.
// Styles load in the built page only (Vite sets import.meta.env): node tests import this module,
// some with a stand-in document. The sheet is a same-origin file, so the page's CSP allows it.
if(import.meta.env)import('./flight-v13.css').catch(()=>{});
import {bossRead,introOf} from './boss-read.js';
import {SHIELD_COOLDOWN,TICK_HZ,WIDTH,HEIGHT} from './abyss-simulation.js';

// ---- Pure reads ----
/** The mission clock as m:ss. */
export function clockText(seconds){
 const s=Math.max(0,Math.ceil(Number(seconds)||0));
 return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
/** ok, warn from 20 s, low from 10 s or while a black hole drains the clock. */
export const clockLevel=(seconds,drain=1)=>seconds<=10||drain>1.5?'low':seconds<=20?'warn':'ok';
/** A score that always fits its cell: digits with separators to 999,999, then 1.23M. */
export function compactScore(n){
 n=Math.max(0,Math.floor(Number(n)||0));
 if(n<1e6)return n.toLocaleString('en-US');
 if(n<1e9)return (Math.floor(n/1e4)/100).toFixed(2)+'M';
 return (Math.floor(n/1e7)/100).toFixed(2)+'B';
}
/** ok, mid at half hull, low at a quarter (the low state pulses). */
export const hullLevel=(hp,max)=>{const k=hp/Math.max(1,max);return k<=.25?'low':k<=.5?'mid':'ok';};
/**
 * The shield instrument: a deflector that is up (from a pickup or a stored charge), a stored
 * charge that can fire, the 20 s recharge after one ended, or nothing stored.
 * `ring` is 0..1: how full the ring is drawn. `time` is the short text inside it.
 */
export function shieldRead(s){
 const charges=s.chargers||0,up=s.buffs?.shield||0,left=Math.max(0,(s.shieldReady||0)-s.tick);
 if(up){
  const hits=s.shieldHits||0;
  return {state:'up',charges,ring:1,time:'×'+hits,word:hits+(hits===1?' hit · ':' hits · ')+up+' s',label:'Shield up, '+hits+(hits===1?' hit':' hits')+' left, '+up+' seconds'};
 }
 if(left>0){
  const sec=Math.ceil(left/TICK_HZ);
  return {state:'cooling',charges,ring:1-left/SHIELD_COOLDOWN,time:String(sec),word:'Recharge '+sec+' s',label:'Shield recharging, '+sec+' seconds'+(charges?', '+charges+' stored':'')};
 }
 if(charges)return {state:'ready',charges,ring:1,time:'',word:'Ready',label:'Stored shield ready, '+charges+(charges===1?' charge':' charges')};
 return {state:'empty',charges:0,ring:0,time:'',word:'No charge',label:'No stored shield'};
}
const WAITING={intro:'Sentinel inbound',choice:'Route window',recovery:'Major incoming'};
/**
 * The objective cell. mode: quota, boss or route. name: the stage or the boss. tag: the number at
 * the right, always with its word (Quota 12/40, In 4 s, Open 45%). fill: 0..1. caption: the one
 * line under the bar (the attack to answer), empty when there is none. mood and rage style the bar.
 */
export function goalRead(s,{approaching=false,reserved=false}={}){
 const e=s.encounter,b=s.boss,quota=s.quota,pct=b?Math.max(0,Math.min(1,b.hp/Math.max(1,b.maxHP))):0;
 const q=()=>quota?{mode:'quota',name:s.stageName||'',tag:'Quota '+quota.done+'/'+quota.of,fill:quota.done/Math.max(1,quota.of),caption:'',mood:null,rage:false}
  :{mode:'quota',name:s.stageName||'',tag:'',fill:0,caption:'',mood:null,rage:false};
 if(!e){
  if(b)return {mode:'boss',name:b.name,tag:(b.phase>1?'Phase '+b.phase+' · ':'')+Math.ceil(pct*100)+'%',fill:pct,caption:'',mood:null,rage:false};
  return q();
 }
 const core=s.core,p=s.player;
 const near=!!(core&&p&&Math.hypot(core.x-p.x-p.width/2,core.y-p.y-p.height/2)<core.radius+95);
 const read=b?bossRead(b,s.tick):null,drain=s.drain||1;
 const wait=Math.max(0,Math.ceil(((e.until||0)-s.tick)/TICK_HZ));
 if(e.finishUntil>s.tick)return {mode:'boss',name:s.clear?.name||b?.name||'Target',tag:'Destroyed',fill:0,caption:'',mood:'down',rage:false};
 if(e.phase==='choice'){
  if(approaching||reserved)return {mode:'route',name:'Stage '+e.cleared+' cleared',tag:'',fill:1,caption:'',mood:null,rage:false};
  return {mode:'route',name:WAITING.choice,tag:wait+' s',fill:1,caption:'',mood:null,rage:false};
 }
 if(b){
  let caption=read?.hint||'';
  if(read?.mood==='inbound')caption='';
  if(b.kind==='graviton'&&drain>1.04)caption=drain.toFixed(1)+'× clock'+(caption?' · '+caption:'');
  if(near)caption='Gravity · steer outward';
  const word=read?.word||(b.open?'Open':b.guarded?'Guarded':'Armoured');
  return {mode:'boss',name:b.name,tag:read?.mood==='inbound'?word:word+' '+Math.ceil(pct*100)+'%',fill:pct,caption,mood:read?.mood||(b.open?'open':'armoured'),rage:!!read?.rage};
 }
 if(WAITING[e.phase])return {mode:'boss',name:WAITING[e.phase],tag:'In '+wait+' s',fill:1,caption:'',mood:'inbound',rage:false};
 const base=q();
 if(near)base.caption='Gravity · steer outward';
 return base;
}
/**
 * One line of notes at a time. A note about a subject already showing or waiting (same key)
 * rewrites it; otherwise it waits its turn, at most `max` deep (the oldest waiting one is dropped).
 * A showing note stays `hold` ms, or `brief` ms when another waits. `at(now)` returns what to show.
 */
export function noteQueue({hold=1500,brief=800,max=3}={}){
 let current=null,since=0;const waiting=[];
 const due=now=>current&&now-since>=(waiting.length?brief:hold);
 return {
  push(note,now){
   this.at(now);
   if(current&&current.key===note.key){current=note;since=now;return;}
   const i=waiting.findIndex(n=>n.key===note.key);
   if(i>=0){waiting[i]=note;return;}
   if(!current){current=note;since=now;return;}
   waiting.push(note);if(waiting.length>max)waiting.shift();
  },
  at(now){
   while(due(now)){since+=waiting.length?brief:hold;current=waiting.shift()||null;if(current&&now-since>hold)since=now;}
   return current;
  },
  // Milliseconds until `at` next changes, or Infinity.
  next(now){return current?Math.max(0,since+(waiting.length?brief:hold)-now):Infinity;},
  clear(){current=null;waiting.length=0;},
  get waiting(){return waiting.length;}
 };
}
/**
 * Which edge of the view a hit came from: the nearest thing that can have dealt it (enemy fire,
 * a hostile hull, the boss), by its bearing from the ship. Null when nothing is near (a hazard).
 */
export function hitSide(s,reach=260){
 const p=s?.player;if(!p)return null;
 const px=p.x+p.width/2,py=p.y+p.height/2;let best=reach*reach,dx=0,dy=0;
 const look=(x,y)=>{const ax=x-px,ay=y-py,d=ax*ax+ay*ay;if(d<best){best=d;dx=ax;dy=ay;}};
 for(const b of s.enemyBullets||[])look(b.x+(b.width||0)/2,b.y+(b.height||0)/2);
 for(const e of s.enemies||[])look(e.x+e.width/2,e.y+e.height/2);
 if(s.boss)look(Math.max(s.boss.x,Math.min(px,s.boss.x+s.boss.width)),Math.max(s.boss.y,Math.min(py,s.boss.y+s.boss.height)));
 if(best===reach*reach)return px<WIDTH*.08?'left':px>WIDTH*.92?'right':py>HEIGHT*.9?'bottom':null;
 return Math.abs(dx)>Math.abs(dy)*1.2?(dx<0?'left':'right'):dy<=0?'top':'bottom';
}

// ---- Nodes ----
const TIP_KEY='abyss.tip.autoshield.v1';
let plate,plateKind,plateName,tip,tipTimer=0,burstTimer=0;
function build(){
 if(plate)return;
 plate=document.createElement('div');plate.className='boss-plate';plate.hidden=true;plate.setAttribute('aria-hidden','true');
 plateKind=document.createElement('small');plateName=document.createElement('b');plate.append(plateKind,plateName);
 tip=document.createElement('p');tip.className='flight-tip';tip.hidden=true;tip.setAttribute('role','status');
 document.body.append(plate,tip);
}
const tipSeen=()=>{try{return localStorage.getItem(TIP_KEY)==='1';}catch{return true;}};
const markTip=()=>{try{localStorage.setItem(TIP_KEY,'1');}catch{}};
function put(el,key,value){if(el&&el[key]!==value)el[key]=value;}
function data(el,key,value){if(!el)return;if(value===undefined||value===null||value===false){if(key in el.dataset)delete el.dataset[key];}else if(el.dataset[key]!==String(value))el.dataset[key]=String(value);}
function prop(el,name,value){if(el&&el.style.getPropertyValue(name)!==value)el.style.setProperty(name,value);}

export function bossHud({quota,charger}){
 build();
 const $=id=>document.getElementById(id);
 const time=$('hud-shield-time'),count=$('hud-shield-count'),word=$('hud-shield-word');
 return {
  // The objective cell's boss state (the caller writes the texts and the fill from goalRead).
  mood(goal){data(quota,'boss',goal.mode==='boss'?goal.mood:null);data(quota,'rage',goal.rage||undefined);},
  update(s){
   const intro=!s.boss&&introOf(s.encounter,s.tick,s.stage);
   if(intro?.plate){
    put(plateKind,'textContent',intro.major?'Boss':'Guardian');put(plateName,'textContent',intro.name);
    data(plate,'major',intro.major||undefined);
   }
   put(plate,'hidden',!intro?.plate);
   if(!charger)return false;
   // The ring empties when a shield ends and is full again when a charge can fire.
   const r=shieldRead(s);
   prop(charger,'--ready',r.ring.toFixed(3));
   data(charger,'state',r.state);data(charger,'charges',Math.min(2,r.charges));
   put(time,'textContent',r.time);put(count,'textContent',String(r.charges));put(word,'textContent',r.word);
   if(charger.getAttribute('aria-label')!==r.label)charger.setAttribute('aria-label',r.label);
   return r.state==='cooling';
  },
  // A stored charge fired (shieldUp.seq changed).
  shieldUp(auto){
   if(charger){charger.classList.remove('burst');void charger.offsetWidth;charger.classList.add('burst');clearTimeout(burstTimer);burstTimer=setTimeout(()=>charger.classList.remove('burst'),700);}
   if(!auto||tipSeen())return;
   markTip();
   tip.textContent='Auto shield: a stored charge fires by itself at half hull. 20 s recharge.';
   tip.hidden=false;clearTimeout(tipTimer);tipTimer=setTimeout(()=>{tip.hidden=true;},6500);
  },
  hide(){plate.hidden=true;tip.hidden=true;clearTimeout(tipTimer);data(quota,'boss');data(quota,'rage');}
 };
}
