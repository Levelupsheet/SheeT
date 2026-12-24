// Ground pilots offered in the hangar. The planet client owns the same list (ids, liveries and
// loadouts) in Ondapulse orbit/src/pilots.js; keep the ids and loadouts here in step with it.
// An id the planet does not know falls back to the first pilot there, so a mismatch is harmless.
export const PILOT_KEY='abyss.pilot.v1';
export const PILOTS=Object.freeze([
 {id:'vanguard',name:'Vanguard',loadout:'scout',summary:'Ivory scout suit. Fast, 120 HP, strike 11.',swatch:['#d6d9d3','#986d48','#51ffff']},
 {id:'bulwark',name:'Bulwark',loadout:'warden',summary:'Gunmetal plated suit. 155 HP, slower, strike 9.',swatch:['#4d5a66','#e0782a','#ffb347']},
 {id:'wraith',name:'Wraith',loadout:'scout',summary:'Black and violet scout suit. Fast, 120 HP, strike 11.',swatch:['#1c1b29','#7a5cff','#c06bff']},
 {id:'ember',name:'Ember',loadout:'warden',summary:'Crimson plated suit. 155 HP, slower, strike 9.',swatch:['#8f1d24','#f2c35a','#ff6a3d']}
].map(p=>Object.freeze(p)));
export const pilotFor=id=>PILOTS.find(p=>p.id===id)||PILOTS[0];
export function storedPilot(){
 try{return pilotFor(globalThis.localStorage?.getItem(PILOT_KEY));}catch{return PILOTS[0];}
}
export function storePilot(id){
 const pilot=pilotFor(id);
 try{globalThis.localStorage?.setItem(PILOT_KEY,pilot.id);}catch{}
 return pilot;
}
