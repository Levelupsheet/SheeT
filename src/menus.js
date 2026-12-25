// Hub and shared sheets: settings, the field guide and device records.
import {controllerMenus} from './controller-menu.js';
import {haptic} from './controls.js';
import {settings,updateSettings,records,onSettings,touchPrimary} from './settings.js';
import {stage3d} from './render3d.js';
import {hubStage} from './hub-scene.js';
import {playClick} from './audio.js';
import {hydrate} from './ui-kit/kit.js';
import {DESKTOP_QUERY} from './flight-view.js';
import {fullscreenButtons} from './fullscreen.js';

const $=id=>document.getElementById(id);
export function openSheet(id){
 const sheet=$(id);if(!sheet||sheet.open)return;
 try{sheet.showModal();}catch{sheet.setAttribute('open','');}
}
for(const sheet of document.querySelectorAll('.abyss-sheet,.hub-sheet')){
 sheet.addEventListener('click',event=>{
  if(event.target===sheet||event.target.closest('[data-close]')){playClick();sheet.close?.();}
 });
}
// Settings
// Ultra is a desktop tier. On a phone or tablet the option is not offered.
if(touchPrimary){document.querySelector('[data-setting="quality"] option[value="ultra"]')?.remove();const note=$('quality-note');if(note)note.textContent='Applies to the hub, flight, planets and races. Auto adapts to frame rate.';}
function hapticSupport(){
 const toggle=document.querySelector('[data-setting="haptics"]');
 if(!toggle)return;
 let available=typeof navigator.vibrate==='function';
 try{available||=Array.from(navigator.getGamepads?.()||[]).some(p=>p?.vibrationActuator?.playEffect);}catch{}
 // Where the browser has no vibration (every iPhone) the row is not shown at all.
 toggle.disabled=!available;
 if(!available)toggle.checked=false;
 toggle.closest('.ak-field').hidden=!available;
}
const controls=[...document.querySelectorAll('[data-setting]')];
// The flight view is a desktop choice: the row is shown where the desktop layout is.
const desktopLayout=matchMedia(DESKTOP_QUERY);
function paint(){
 for(const input of controls){const key=input.dataset.setting;if(input.type==='checkbox')input.checked=Boolean(settings[key]);else input.value=String(settings[key]);}
 const view=$('view-row');if(view)view.hidden=!desktopLayout.matches||!stage3d.active;
 const full=$('fullscreen-row');if(full&&!desktopLayout.matches)full.hidden=true;
 // The mirrored dock is the phone and tablet layout's; the desktop consoles have no dock to mirror.
 const lefty=$('lefty-row');if(lefty)lefty.hidden=desktopLayout.matches&&!touchPrimary;
 hydrate($('settingsSheet'));
}
for(const input of controls)input.addEventListener(input.type==='range'?'input':'change',()=>{
 const key=input.dataset.setting;updateSettings({[key]:input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value});playClick();if(key==='haptics'&&input.checked)haptic([35,45,65]);
});
fullscreenButtons();
paint();
// On an iPhone or iPad the ring switch also silences the page; say so where the volume is.
{const note=$('silent-note');if(note)note.hidden=!/iPad|iPhone|iPod/.test(navigator.userAgent)&&!(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
$('open-settings')?.addEventListener('click',()=>{paint();hapticSupport();openSheet('settingsSheet');});
// Field guide (its content is drawn by field-guide.js)
$('open-codex')?.addEventListener('click',()=>openSheet('codexSheet'));
// Device records
export function paintRecords(){
 const el=$('device-records');if(!el)return;
 const r=records();
 if(!r.flights){el.hidden=true;return;}
 el.hidden=false;el.textContent='Best '+r.best.toLocaleString()+' · Stage '+r.bestStage+' · '+r.extracted+' extracted · '+r.shards.toLocaleString()+' shards banked (this device)';
}
paintRecords();

// Left-handed flight controls: a class on the body, read by the dock's layout (src/deck-kit.css).
const hand=()=>document.body.classList.toggle('left-handed',!!settings.leftHanded);
hand();onSettings(hand);

// Graphics quality drives the 3D stage's resolution and particle density.
let graphics=settings.quality;
stage3d.setQuality(graphics);hubStage.setQuality(graphics);
onSettings(next=>{
 if(next.quality===graphics)return;
 graphics=next.quality;
 stage3d.setQuality(graphics);hubStage.setQuality(graphics);
});

controllerMenus();
