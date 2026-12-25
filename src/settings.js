// Device-only preferences. Nothing here is sent to a server.
const KEY='abyss.settings.v1';
// motion: 'system' follows the device's reduced-motion preference; 'reduce' and 'full' override it for the hub.
// view: the desktop flight camera. 'depth' is the pitched camera with the wide scene (the default);
// 'classic' is the flat top-down camera. Phones and tablets always fly the classic view.
// music, effects: levels under the master volume (the keys the shared audio layer reads; the planet
// and the race read this same store). shake: 'full' | 'reduced' | 'off', for the flight camera's
// kick and jolt. leftHanded: mirrors the phone's flight dock. Defaults are what the game did before.
const DEFAULTS=Object.freeze({sound:true,volume:.8,music:.7,effects:1,haptics:true,quality:'auto',motion:'system',view:'depth',shake:'full',leftHanded:false});
export const SHAKES=Object.freeze(['full','reduced','off']);
const level=(v,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(1,v)):fallback;
/** Stored values are a player's file: anything out of range reads as the default. */
export function sane(next){
 next.music=level(next.music,DEFAULTS.music);next.effects=level(next.effects,DEFAULTS.effects);
 if(!SHAKES.includes(next.shake))next.shake='full';
 next.leftHanded=next.leftHanded===true;
 return next;
}
// A phone or tablet: the finger is the main pointer. Ultra is not offered there, and a stored
// 'ultra' reads as High (owner, 24 December: "mobile does not play ultra settings properly").
export const touchPrimary=Boolean(globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches);
export const tierFor=(quality,touch=touchPrimary)=>touch&&quality==='ultra'?'high':quality;
let oldSuit=null;
function load(){
 try{
  const saved=JSON.parse(globalThis.localStorage?.getItem(KEY)||'{}');
  if(saved?.suit==='scout'||saved?.suit==='warden')oldSuit=saved.suit;
  const next=Object.fromEntries(Object.entries(DEFAULTS).map(([k,v])=>[k,saved?.[k]??v]));
  next.quality=tierFor(next.quality);if(!['system','reduce','full'].includes(next.motion))next.motion='system';
  if(next.view!=='classic')next.view='depth';
  return sane(next);
 }catch{return {...DEFAULTS};}
}
export const settings=load();
// The "Landing suit" setting is gone: the pilot decides the kit. A value stored before that is
// read once, by the pilot row, to pick a matching pilot; saving settings then drops it.
export const legacySuit=()=>oldSuit;
const listeners=new Set();
export function updateSettings(patch){
 Object.assign(settings,patch);
 try{globalThis.localStorage?.setItem(KEY,JSON.stringify(settings));}catch{}
 for(const fn of listeners)try{fn(settings);}catch{}
}
export function onSettings(fn){listeners.add(fn);return ()=>listeners.delete(fn);}

// Personal records stay on this device; they are never submitted anywhere.
const RECORDS='abyss.records.v1';
export function records(){
 try{const r=JSON.parse(globalThis.localStorage?.getItem(RECORDS)||'{}');return {best:0,bestStage:1,flights:0,extracted:0,shards:0,...r};}
 catch{return {best:0,bestStage:1,flights:0,extracted:0,shards:0};}
}
export function recordFlight({score,stage,loot,outcome}){
 const r=records(),kept=['extracted','completed','timeout'].includes(outcome);
 const next={best:Math.max(r.best,score),bestStage:Math.max(r.bestStage,stage),flights:r.flights+1,extracted:r.extracted+(kept?1:0),shards:r.shards+(kept?loot:0)};
 try{globalThis.localStorage?.setItem(RECORDS,JSON.stringify(next));}catch{}
 return {...next,newBest:score>r.best&&r.flights>0};
}
