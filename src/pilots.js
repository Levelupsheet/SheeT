// Ground pilots offered in the hangar. Each id is a kit in the ground rules (Ondapulse
// server/expedition-sim.js KITS); `loadout` is what a planet page from before the kits is told.
// Ground pilots offered in the hangar. The planet client owns the same list (ids, liveries and
// loadouts) in Ondapulse orbit/src/pilots.js; keep the ids and loadouts here in step with it.
// An id the planet does not know falls back to the first pilot there, so a mismatch is harmless.
export const PILOT_KEY='abyss.pilot.v1';
export const PILOTS=Object.freeze([
 {id:'vanguard',name:'Vanguard',loadout:'scout',summary:'Marksman. Carbine with a rail shot every fifth round, frag grenade, recon drone. Ultimate: orbital lance.',swatch:['#d6d9d3','#986d48','#51ffff']},
 {id:'bulwark',name:'Bulwark',loadout:'warden',summary:'Juggernaut. 155 HP, heavy slugs and a shield bash, a wall that stops bolts, a ground slam. Ultimate: siege fire.',swatch:['#4d5a66','#e0782a','#ffb347']},
 {id:'wraith',name:'Wraith',loadout:'scout',summary:'Blade. Fastest, three-hit chain with a lunge, two blink strikes, a veil that doubles the next hit. Ultimate: thousand cuts.',swatch:['#1c1b29','#7a5cff','#c06bff']},
 {id:'ember',name:'Ember',loadout:'warden',summary:'Caster. Cinder bolts, a flame cone up close, a meteor that leaves burning ground, a wall of fire. Ultimate: inferno nova.',swatch:['#8f1d24','#f2c35a','#ff6a3d']}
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
