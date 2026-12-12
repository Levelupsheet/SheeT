// Device-only preferences. Nothing here is sent to a server.
const KEY='abyss.settings.v1';
const DEFAULTS=Object.freeze({sound:true,volume:.8,haptics:true,quality:'auto',autofire:false,mouseSteer:false});
function load(){
 try{const saved=JSON.parse(globalThis.localStorage?.getItem(KEY)||'{}');return {...DEFAULTS,...(saved&&typeof saved==='object'?saved:{})};}
 catch{return {...DEFAULTS};}
}
export const settings=load();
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
