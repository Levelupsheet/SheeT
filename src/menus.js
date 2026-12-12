// Hangar and shared sheets: settings, flight manual, briefing and device records.
import {settings,updateSettings,records,onSettings} from './settings.js';
import {stage3d} from './render3d.js';
import {POWERUP_ART,POWERUP_INFO} from './powerup-art.js';
import {playClick} from './audio.js';

const $=id=>document.getElementById(id);
export function openSheet(id){
 const sheet=$(id);if(!sheet||sheet.open)return;
 try{sheet.showModal();}catch{sheet.setAttribute('open','');}
}
for(const sheet of document.querySelectorAll('.abyss-sheet')){
 sheet.addEventListener('click',event=>{
  if(event.target===sheet||event.target.closest('[data-close]')){playClick();sheet.close?.();}
 });
}
// Settings
const controls=[...document.querySelectorAll('[data-setting]')];
function paint(){for(const input of controls){const key=input.dataset.setting;if(input.type==='checkbox')input.checked=Boolean(settings[key]);else input.value=String(settings[key]);}}
for(const input of controls)input.addEventListener(input.type==='range'?'input':'change',()=>{
 const key=input.dataset.setting;updateSettings({[key]:input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value});playClick();
});
paint();
$('open-settings')?.addEventListener('click',()=>{paint();openSheet('settingsSheet');});
// Flight manual and briefing
function card(kind){
 const info=POWERUP_INFO[kind],item=document.createElement('div');item.className='codex-card';item.style.setProperty('--c',info.color);
 const img=document.createElement('img');img.src='/Sprites/'+POWERUP_ART[kind];img.alt='';img.loading='lazy';
 const text=document.createElement('div');const name=document.createElement('b');name.textContent=info.name;const body=document.createElement('p');body.textContent=info.text;
 text.append(name,body);item.append(img,text);return item;
}
const grid=$('codex-grid');if(grid)grid.replaceChildren(...Object.keys(POWERUP_INFO).map(card));
const brief=$('briefing-powerups');
if(brief)brief.replaceChildren(...Object.keys(POWERUP_INFO).map(kind=>{const i=document.createElement('img');i.src='/Sprites/'+POWERUP_ART[kind];i.alt=POWERUP_INFO[kind].name;i.title=POWERUP_INFO[kind].name;i.loading='lazy';return i;}));
$('open-codex')?.addEventListener('click',()=>openSheet('codexSheet'));
// Device records
export function paintRecords(){
 const el=$('device-records');if(!el)return;
 const r=records();
 if(!r.flights){el.hidden=true;return;}
 el.hidden=false;el.textContent='Best '+r.best.toLocaleString()+' · Stage '+r.bestStage+' · '+r.extracted+' extracted · '+r.shards.toLocaleString()+' shards banked (this device)';
}
paintRecords();

// Graphics quality drives the 3D stage's resolution and particle density.
stage3d.setQuality(settings.quality);
onSettings(next=>stage3d.setQuality(next.quality));
