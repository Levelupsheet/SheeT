// HUD for flight rules v13: what a shot does to the boss right now, the 67% and 34% notches,
// the shield cooldown ring and burst, the one-time auto-shield tip and the boss name plate.
// Its few nodes are made once and reused by every flight.
// Styles load in the built page only (Vite sets import.meta.env): node tests import this module,
// some with a stand-in document. The sheet is a same-origin file, so the page's CSP allows it.
if(import.meta.env)import('./flight-v13.css').catch(()=>{});
import {bossLine,introOf} from './boss-read.js';
import {SHIELD_COOLDOWN,TICK_HZ} from './abyss-simulation.js';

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
function put(el,key,value){if(el[key]!==value)el[key]=value;}
function data(el,key,value){if(value===undefined||value===null||value===false){if(key in el.dataset)delete el.dataset[key];}else if(el.dataset[key]!==String(value))el.dataset[key]=String(value);}

export function bossHud({quota,charger}){
 build();
 return {
  // The line for the boss bar, or null when there is no v13 boss (the caller keeps its own text).
  line(s){
   const line=s.boss&&s.encounter?bossLine(s.boss,s.tick):null;
   data(quota,'boss',line?.mood);data(quota,'rage',line?.rage||undefined);
   return line;
  },
  update(s){
   const intro=!s.boss&&introOf(s.encounter,s.tick,s.stage);
   if(intro?.plate){
    put(plateKind,'textContent',intro.major?'Boss':'Guardian');put(plateName,'textContent',intro.name);
    data(plate,'major',intro.major||undefined);
   }
   put(plate,'hidden',!intro?.plate);
   if(charger){
    const left=Math.max(0,(s.shieldReady||0)-s.tick),cooling=left>0&&!s.buffs?.shield;
    // The ring empties when a shield ends and is full again when a charge can fire.
    const ready=cooling?1-left/SHIELD_COOLDOWN:1,value=ready.toFixed(3);
    if(charger.style.getPropertyValue('--ready')!==value)charger.style.setProperty('--ready',value);
    data(charger,'state',s.buffs?.shield?'up':cooling?'cooling':'ready');
    put(charger,'textContent','Shield ×'+(s.chargers||0)+(cooling?' · '+Math.ceil(left/TICK_HZ)+'s':''));
    return cooling;
   }
   return false;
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
