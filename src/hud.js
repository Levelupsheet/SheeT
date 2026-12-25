import {scanner} from './scanner.js';
// Flight HUD (directive D-1): the ship cluster (hull, ammunition and weapon, stored shield), the
// objective cell (quota, boss bar and the incoming-attack caption), the mission cluster (clock,
// shards, score, pause), the power-up tray, one line of notes, stage banners and the extraction
// meter. Every node is in the page from the start; this writes to one only when its value changes.
import {DURATIONS,SHARD_GATE,stageAt} from './abyss-simulation.js';
import {POWERUP_INFO} from './powerup-art.js';
import {bossHud,clockText,clockLevel,compactScore,hullLevel,goalRead,noteQueue} from './flight-v13-hud.js';
import {hudLeave,hudArrive,hudSettle} from './seam.js';

const $=id=>document.getElementById(id);
const WEAPON_NAMES={blaster:'Blaster',spread:'Spread',laser:'Laser',plasma:'Plasma'};
const SIDES=['top','right','bottom','left'];
function set(el,key,value){if(el&&el[key]!==value)el[key]=value;}
function style(el,name,value){if(el&&el.style.getPropertyValue(name)!==value)el.style.setProperty(name,value);}
function data(el,key,value){if(el&&el.dataset[key]!==value)el.dataset[key]=value;}
function label(el,value){if(el&&el.getAttribute('aria-label')!==value)el.setAttribute('aria-label',value);}
const pct=k=>Math.round(Math.max(0,Math.min(1,k))*100)+'%';

export function createHud(){
 const refreshScanner=scanner();
 const charger=$('charger'),immune=$('immune'),warp=$('warp'),immuneText=$('immune-text'),warpText=$('warp-text');
 const el={hud:$('hud'),score:$('hud-score'),seconds:$('hud-seconds'),timer:$('hud-timer'),loot:$('hud-loot'),lootBox:$('hud-loot-box'),
  armor:$('hud-armor'),armorRow:$('hud-armor-row'),armorFill:$('hud-armor-fill'),armorGhost:$('hud-armor-ghost'),
  ammo:$('hud-ammo'),ammoRow:$('hud-ammo-row'),ammoFill:$('hud-ammo-fill'),weaponIcon:$('hud-weapon'),
  effects:$('hud-effects'),toasts:$('hud-toasts'),note:$('hud-note'),noteText:$('hud-note-text'),noteDetail:$('hud-note-detail'),
  banner:$('hud-banner'),extract:$('hud-extract'),extractTime:$('hud-extract-time'),vignette:$('hud-vignette'),edge:$('hud-edge'),dock:$('dock'),
  extractButton:$('extractButton'),fireButton:$('fireButton'),weapon:$('fire-weapon'),pips:$('fire-pips'),
  quota:$('hud-quota'),quotaFill:$('hud-quota-fill'),quotaGhost:$('hud-quota-ghost'),stageName:$('hud-stage-name'),tag:$('hud-goal-tag'),
  caption:$('hud-caption'),captionText:$('hud-caption-text'),rage:$('hud-rage')};
 const exLabel=el.extractButton.querySelector('.ex-label'),extractFill=el.extract.querySelector('.hud-fill');
 const fx={};for(const node of el.effects.querySelectorAll('.hud-fx'))fx[node.dataset.fx]=node;
 let bannerTimer=0,noteTimer=0,last={},leaving=0;
 const boss=bossHud({quota:el.quota,charger});
 const notes=noteQueue();
 // The note line: one element, rewritten. It restarts its entrance only when the subject changes.
 function drawNote(){
  clearTimeout(noteTimer);
  const now=performance.now(),n=notes.at(now);
  if(!n){set(el.note,'hidden',true);el.note.dataset.key='';return;}
  set(el.noteText,'textContent',n.text);set(el.noteDetail,'textContent',n.sub||'');
  style(el.note,'--c',n.color);
  if(el.note.hidden||el.note.dataset.key!==n.key){el.note.hidden=false;el.note.dataset.key=n.key;el.note.classList.remove('in');void el.note.offsetWidth;el.note.classList.add('in');}
  const wait=notes.next(now);if(Number.isFinite(wait))noteTimer=setTimeout(drawNote,wait+8);
 }
 function clearNotes(){notes.clear();clearTimeout(noteTimer);set(el.note,'hidden',true);el.note.dataset.key='';}
 // The tray: five fixed slots, shown while their effect runs. A ring for the time left, pips for a level.
 function slot(kind,on,seconds,span,level,name){
  const node=fx[kind];if(!node)return;
  set(node,'hidden',!on);if(!on)return;
  style(node,'--k',Number.isFinite(seconds)?Math.max(0,Math.min(1,seconds*60/span)).toFixed(3):'1');
  data(node,'level',String(Math.min(3,level||0)));
  node.classList.toggle('ending',seconds<=3);
  const text=name+(level?', level '+level:'')+(Number.isFinite(seconds)?', '+seconds+' seconds':'');
  label(node,text);set(node,'title',text);
 }
 function tray(s){
  const w=s.weapon?.kind&&s.weapon.kind!=='blaster'?s.weapon:null;
  slot('time',!!s.chrono,Infinity,1,0,'Time dilation: slower clock and hostile motion');
  if(w)data(fx.weapon,'weapon',w.kind);
  slot('weapon',!!w,w?.seconds||0,DURATIONS[w?.kind]||600,w?.level||0,POWERUP_INFO[w?.kind]?.name||'Weapon');
  slot('missiles',!!s.buffs?.missiles,s.buffs?.missiles||0,DURATIONS.missiles,s.missileLevel||0,POWERUP_INFO.missiles.name);
  slot('overdrive',!!s.buffs?.overdrive,s.buffs?.overdrive||0,DURATIONS.overdrive,0,POWERUP_INFO.overdrive.name);
  slot('magnet',!!s.buffs?.magnet,s.buffs?.magnet||0,DURATIONS.magnet,0,POWERUP_INFO.magnet.name);
 }
 return {
  show(){leaving++;hudSettle();el.hud.hidden=false;el.dock.hidden=false;clearNotes();el.banner.hidden=true;el.extract.hidden=true;last={};for(const k in fx)fx[k].hidden=true;el.extractButton.classList.remove('is-armed','is-holding');el.extractButton.style.setProperty('--hold',0);},
  // A seam's shot: the instruments slide off in sequence, then are hidden; `arrive` brings them back
  // the same way after `show`. Opacity only when motion is reduced.
  leave(){
   const id=++leaving;boss.hide();clearNotes();el.banner.hidden=true;el.extract.hidden=true;document.body.classList.remove('hud-danger');
   return hudLeave().then(()=>{if(id===leaving)this.hide();});
  },
  arrive(){hudArrive();},
  hide(){leaving++;hudSettle();boss.hide();clearNotes();el.hud.hidden=true;el.dock.hidden=true;el.extract.hidden=true;el.banner.hidden=true;document.body.classList.remove('hud-danger');},
  update(s,reserved=false){
   // Interpolation changes positions between server snapshots, not instruments.
   const approaching=document.body.classList.contains('approaching');
   const stable=last.approaching===approaching&&last.reserved===reserved;
   if(stable&&Number.isFinite(s.tick)&&last.tick===s.tick)return;
   if(stable&&s.tick>last.tick&&s.tick-last.tick<4&&s.player.hp===last.hp&&s.stage===last.stage&&
      s.extractReady===last.ready&&!!s.extract===last.charging&&s.boss?.phase===last.phase&&s.boss?.open===last.open&&!!s.buffs?.shield===last.shield)return;
   refreshScanner(s);
   // Mission cluster: clock, shards, score.
   set(el.score,'textContent',compactScore(s.score));
   set(el.seconds,'textContent',clockText(s.seconds));
   data(el.timer,'level',clockLevel(s.seconds,s.drain));
   el.timer.classList.toggle('dilated',!!s.chrono);
   set(el.timer,'title',s.chrono?'Mission clock · time dilation active':'Mission clock');
   set(el.loot,'textContent',s.loot.toLocaleString('en-US'));
   if(last.loot!==undefined&&s.loot>last.loot){el.lootBox.classList.remove('gain');void el.lootBox.offsetWidth;el.lootBox.classList.add('gain');}
   // Ship cluster: hull with its damage ghost, ammunition and the weapon in the barrels.
   const hp=s.player.hp/Math.max(1,s.player.maxHP),level=hullLevel(s.player.hp,s.player.maxHP);
   set(el.armor,'textContent',s.player.hp+'/'+s.player.maxHP);
   style(el.armorFill,'width',pct(hp));style(el.armorGhost,'width',pct(hp));
   data(el.armorRow,'level',level);
   document.body.classList.toggle('hud-danger',level==='low');
   const weapon=s.weapon?.kind||'blaster',ammo=s.ammo/Math.max(1,s.maxAmmo);
   set(el.ammo,'textContent',String(s.ammo));
   style(el.ammoFill,'width',pct(ammo));
   data(el.ammoRow,'level',s.ammo<=s.maxAmmo*.15?'low':'ok');data(el.ammoRow,'weapon',weapon);
   label(el.weaponIcon,WEAPON_NAMES[weapon]);
   // Objective cell.
   const goal=goalRead(s,{approaching,reserved});
   boss.mood(goal);
   data(el.quota,'mode',goal.mode);
   set(el.stageName,'textContent',goal.name);set(el.tag,'textContent',goal.tag);
   style(el.quotaFill,'width',pct(goal.fill));style(el.quotaGhost,'width',goal.mode==='boss'?pct(goal.fill):'0%');
   set(el.caption,'hidden',!goal.caption&&!goal.rage);
   set(el.captionText,'textContent',goal.caption);set(el.rage,'hidden',!goal.rage);
   data(el.caption,'bare',goal.caption?'0':'1');
   tray(s);
   // One hull number in flight: HP. Hull level, power and wear are read in the hangar and on
   // the flight report, not during a fight (owner, 24 December: remove PWR and the bolt LV chip).
   style(el.fireButton,'--ammo',String(Math.max(0,Math.min(1,ammo))));
   set(el.weapon,'textContent',WEAPON_NAMES[weapon]);
   data(el.fireButton,'weapon',weapon);
   set(el.pips,'textContent',weapon==='blaster'?'':'●'.repeat(s.weapon.level)+'○'.repeat(3-s.weapon.level));
   // Extraction: the gate in shards until it is met, then the hold.
   set(el.extractButton,'disabled',!s.extractReady||Boolean(s.extract));
   const short=s.loot<SHARD_GATE;
   set(exLabel,'textContent',short?s.loot+'/'+SHARD_GATE:'Extract');
   data(el.extractButton,'gate',short?'short':s.extractReady?'ready':'shut');
   label(el.extractButton,short?'Extraction needs '+SHARD_GATE+' shards, '+s.loot+' carried':'Hold to extract');
   set(immune,'hidden',!s.immune&&!s.immuneSeconds);
   set(immune,'disabled',s.immuneSeconds>0);
   set(immuneText,'textContent',s.immuneSeconds?'Aegis '+s.immuneSeconds+' s':'Aegis ×'+s.immune);
   set(warp,'hidden',!s.warp);
   set(warp,'disabled',!s.warp||!s.warpReady||!!s.extract);
   set(warpText,'textContent','Warp ×'+s.warp);
   // The shield's ring, count and seconds are written by flight-v13-hud.js.
   const cooling=boss.update(s);
   if(charger)set(charger,'disabled',!s.chargers||cooling||!!s.buffs?.shield||!!s.immuneSeconds||!!s.extract||['intro','recovery','choice'].includes(s.encounter?.phase));
   if(s.extract){
    el.extract.hidden=false;style(extractFill,'width',pct(s.extract.progress));
    set(el.extractTime,'textContent',s.extract.seconds.toFixed(1)+' s');
   }else el.extract.hidden=true;
   last={approaching,reserved,tick:s.tick,loot:s.loot,hp:s.player.hp,stage:s.stage,ready:s.extractReady,charging:!!s.extract,phase:s.boss?.phase,open:s.boss?.open,shield:!!s.buffs?.shield};
  },
  // A stored shield charge fired: burst the shield instrument, and explain the automatic trigger once.
  shieldUp(auto){boss.shieldUp(auto);this.toast(auto?'Auto shield':'Shield up','#8fefff','2 hits · 12 s','shield');},
  // The hull took damage: the bar flashes, and a red edge shows the side the hit came from
  // (all four when the side is not known). The camera shake is the renderer's.
  hit(side=null){
   data(el.edge,'side',SIDES.includes(side)?side:'all');
   el.vignette.classList.remove('hit');el.armorRow.classList.remove('hit');void el.vignette.offsetWidth;
   el.vignette.classList.add('hit');el.armorRow.classList.add('hit');
  },
  // One line, one subject at a time: a second message about the same thing (a weapon's next level,
  // a boss's next phase) rewrites the note; a different one waits its turn (flight-v13-hud.js).
  toast(text,color='#ffd29a',sub='',key=text){notes.push({text,color,sub,key},performance.now());drawNote();},
  pickup(kind,level){
   const info=POWERUP_INFO[kind];if(!info)return;
   this.toast(info.name,info.color,level>1&&['spread','laser','missiles'].includes(kind)?'Level '+level:'','pickup:'+kind);
  },
  banner(kicker,title,sub,tone=''){
   clearTimeout(bannerTimer);
   el.banner.querySelector('.kicker').textContent=kicker;el.banner.querySelector('h2').textContent=title;el.banner.querySelector('.sub').textContent=sub;
   set(el.banner.dataset,'tone',tone);el.banner.hidden=false;el.banner.classList.remove('play');void el.banner.offsetWidth;el.banner.classList.add('play');
   bannerTimer=setTimeout(()=>{el.banner.hidden=true;},1450);
  },
  stage(n,encounters=false){const st=stageAt(n),major=encounters?n%4===0:!!st.boss;this.banner((major?'Boss · ':'')+'Stage '+n,st.name,'',major?'boss':'');}
 };
}
