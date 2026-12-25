// Hub chips for the pilot and the ship. The pilot is a device preference: its id is read by the
// planet client and its suit loadout is the one the landing request sends. Choosing a pilot is a
// full-screen step in the bay (src/hub.js); this file paints the chip and keeps the stored value.
import {PILOTS,PILOT_KEY,storedPilot,storePilot} from './pilots.js';
import {legacySuit} from './settings.js';

const shipButton=document.getElementById('choose-ship'),pilotButton=document.getElementById('choose-pilot');
export const LOADOUT=Object.freeze({scout:'Scout suit · 120 HP · fast',warden:'Warden suit · 155 HP · heavy'});
// One line per pilot kit, in words: the numbers live in the ground rules and are shown in the guide.
export const KIT_LINE=Object.freeze({vanguard:'Marksman · balanced',bulwark:'Juggernaut · most armour',wraith:'Blade · fastest',ember:'Caster · area damage'});
export function paintSwatch(node,pilot){
 node.style.setProperty('--a',pilot.swatch[0]);node.style.setProperty('--b',pilot.swatch[1]);node.style.setProperty('--c',pilot.swatch[2]);
}
export function paintPilot(){
 if(!pilotButton)return;
 const pilot=storedPilot();
 pilotButton.querySelector('b').textContent=pilot.name;
 paintSwatch(pilotButton.querySelector('i'),pilot);
 pilotButton.setAttribute('aria-label','Pilot: '+pilot.name+'. Choose pilot');
}
// The ship manager already lives on the ship pad; this is the labelled way in.
shipButton?.addEventListener('click',()=>document.getElementById('slot')?.click());
// A suit chosen in the old "Landing suit" setting, before pilots existed: start from the pilot
// who wears it. Read once; a pilot already chosen always wins.
try{
 const suit=legacySuit();
 if(suit&&!localStorage.getItem(PILOT_KEY)){const match=PILOTS.find(p=>p.loadout===suit);if(match)storePilot(match.id);}
}catch{}
paintPilot();
