// Hangar loadout row: two plain buttons, "Ship" and "Pilot", so choosing either is never hidden
// behind a tap on the ship model. The ship button opens the existing ship manager; the pilot
// button opens the pilot picker. The pilot is a device preference: its id is read by the planet
// client and its suit loadout is the one the landing request sends.
import {PILOTS,storedPilot,storePilot} from './pilots.js';
import {settings,updateSettings,onSettings} from './settings.js';

const shipButton=document.getElementById('choose-ship'),pilotButton=document.getElementById('choose-pilot');
const LOADOUT={scout:'Scout suit · 120 HP · fast',warden:'Warden suit · 155 HP · heavy'};
function paintSwatch(node,pilot){
 node.style.setProperty('--a',pilot.swatch[0]);node.style.setProperty('--b',pilot.swatch[1]);node.style.setProperty('--c',pilot.swatch[2]);
}
function paintPilot(){
 if(!pilotButton)return;
 const pilot=storedPilot();
 pilotButton.querySelector('b').textContent=pilot.name;
 paintSwatch(pilotButton.querySelector('i'),pilot);
 pilotButton.setAttribute('aria-label','Pilot: '+pilot.name+'. Choose pilot');
}
function choosePilot(){
 const sheet=document.createElement('dialog');
 sheet.className='abyss-sheet pilot-picker';sheet.setAttribute('aria-labelledby','pilot-picker-title');
 const heading=document.createElement('h2');heading.id='pilot-picker-title';heading.textContent='Choose your pilot';
 const note=document.createElement('p');note.textContent='Your pilot fights on the planet surface after each boss. The suit decides health, speed and strike power.';
 const list=document.createElement('div');list.className='pilot-list';
 const current=storedPilot();
 for(const pilot of PILOTS){
  const option=document.createElement('button');option.type='button';option.className='pilot-option';
  option.setAttribute('aria-pressed',String(pilot.id===current.id));
  const swatch=document.createElement('i'),name=document.createElement('b'),suit=document.createElement('small'),text=document.createElement('span');
  swatch.setAttribute('aria-hidden','true');paintSwatch(swatch,pilot);
  name.textContent=pilot.name;suit.textContent=LOADOUT[pilot.loadout];text.textContent=pilot.summary;
  option.append(swatch,name,suit,text);
  option.onclick=()=>{
   storePilot(pilot.id);
   if(settings.suit!==pilot.loadout)updateSettings({suit:pilot.loadout});
   paintPilot();sheet.close();
  };
  list.append(option);
 }
 const keep=document.createElement('button');keep.type='button';keep.textContent='Keep '+current.name;keep.onclick=()=>sheet.close();
 sheet.append(heading,note,list,keep);
 sheet.onclose=()=>{sheet.remove();pilotButton.focus({preventScroll:true});};
 document.body.append(sheet);sheet.showModal();
 list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
pilotButton?.addEventListener('click',choosePilot);
// The ship manager already lives on the ship pad; this is the labelled way in.
shipButton?.addEventListener('click',()=>document.getElementById('slot')?.click());
// The older "Landing suit" setting still works: changing it moves to a pilot who wears that suit.
onSettings(next=>{
 const pilot=storedPilot();
 if(pilot.loadout!==next.suit){const match=PILOTS.find(p=>p.loadout===next.suit);if(match)storePilot(match.id);}
 paintPilot();
});
// First visit, or a suit chosen before pilots existed: start from the pilot that matches it.
{
 const pilot=storedPilot();
 if(pilot.loadout!==settings.suit){const match=PILOTS.find(p=>p.loadout===settings.suit);if(match)storePilot(match.id);}
}
paintPilot();
