import {scanner} from './scanner.js';
// Flight HUD: instruments, effect chips, toasts, stage banners and the extraction meter.
// Writes to the DOM only when a shown value changes.
import {DURATIONS,stageAt,SHARD_GATE,recommendedPower} from './abyss-simulation.js';
import {POWERUP_ART,POWERUP_INFO} from './powerup-art.js';

const $=id=>document.getElementById(id);
const WEAPON_NAMES={blaster:'Blaster',spread:'Spread',laser:'Laser',plasma:'Plasma'};
function set(el,key,value){if(el&&el[key]!==value)el[key]=value;}
function style(el,name,value){if(el&&el.style.getPropertyValue(name)!==value)el.style.setProperty(name,value);}

export function createHud(){
 const refreshScanner=scanner();
 const charger=$('charger'),immune=$('immune'),warp=$('warp'),label=$('extractButton').querySelector('.ex-label');
 const el={hud:$('hud'),score:$('hud-score'),stage:$('hud-stage'),seconds:$('hud-seconds'),timer:$('hud-timer'),loot:$('hud-loot'),lootBox:$('hud-loot-box'),
  armor:$('hud-armor'),armorFill:$('hud-armor-fill'),ammo:$('hud-ammo'),ammoFill:$('hud-ammo-fill'),effects:$('hud-effects'),toasts:$('hud-toasts'),
  banner:$('hud-banner'),extract:$('hud-extract'),extractTime:$('hud-extract-time'),vignette:$('hud-vignette'),dock:$('dock'),
  extractButton:$('extractButton'),fireButton:$('fireButton'),weapon:$('fire-weapon'),pips:$('fire-pips'),quota:$('hud-quota'),quotaFill:$('hud-quota-fill'),stageName:$('hud-stage-name'),power:$('hud-power'),level:$('hud-level')};
 let chipKey='',chips=new Map(),bannerTimer=0,last={};
 function chipList(s){
  const list=[];
  if(s.chrono)list.push({kind:'time',seconds:Infinity});
  if(s.weapon?.kind&&s.weapon.kind!=='blaster')list.push({kind:s.weapon.kind,level:s.weapon.level,seconds:s.weapon.seconds});
  for(const kind of ['missiles','overdrive','shield','magnet'])if(s.buffs?.[kind])list.push({kind,level:kind==='missiles'?s.missileLevel:kind==='shield'?s.shieldHits:0,seconds:s.buffs[kind]});
  return list;
 }
 function renderChips(list){
  const key=list.map(c=>c.kind).join(',');
  if(key!==chipKey){
   chipKey=key;chips.clear();el.effects.replaceChildren();
   for(const c of list){
    const chip=document.createElement('div');chip.className='hud-chip';chip.style.setProperty('--c',POWERUP_INFO[c.kind].color);
    const img=document.createElement('img');img.src=POWERUP_ART[c.kind];img.alt='';
    const label=document.createElement('span');const bar=document.createElement('i');
    chip.title=c.kind==='time'?'Time dilation · slower clock and hostile motion':POWERUP_INFO[c.kind].name;chip.append(img,label,bar);el.effects.append(chip);chips.set(c.kind,{chip,label,bar});
   }
  }
  for(const c of list){
   const r=chips.get(c.kind);if(!r)continue;
   set(r.label,'textContent',c.kind==='time'?'−20%':c.kind==='shield'?'×'+c.level:c.level?'LV'+c.level:c.seconds+'s');
   style(r.bar,'--k',String(Math.max(0,Math.min(1,c.seconds*60/(DURATIONS[c.kind]||600)))));
   r.chip.classList.toggle('ending',c.seconds<=3);
  }
 }
 return {
  show(){el.hud.hidden=false;el.dock.hidden=false;el.toasts.replaceChildren();el.banner.hidden=true;el.extract.hidden=true;last={};chipKey='';chips.clear();el.effects.replaceChildren();el.extractButton.classList.remove('is-armed','is-holding');el.extractButton.style.setProperty('--hold',0);},
  hide(){el.hud.hidden=true;el.dock.hidden=true;el.extract.hidden=true;el.banner.hidden=true;document.body.classList.remove('hud-danger');},
  update(s,reserved=false){
   // Interpolation changes positions between server snapshots, not instruments.
   const approaching=document.body.classList.contains('approaching');
   const stable=last.approaching===approaching&&last.reserved===reserved;
   if(stable&&Number.isFinite(s.tick)&&last.tick===s.tick)return;
   if(stable&&s.tick>last.tick&&s.tick-last.tick<4&&s.player.hp===last.hp&&s.stage===last.stage&&
      s.extractReady===last.ready&&!!s.extract===last.charging&&s.boss?.phase===last.phase)return;
   refreshScanner(s);
   set(el.score,'textContent',s.score.toLocaleString());
   set(el.stage,'textContent',String(s.stage));
   set(el.seconds,'textContent',String(s.seconds));
   style(el.timer,'--k',String(Math.min(1,s.seconds/150)));
   el.timer.classList.toggle('low',s.seconds<=15||s.drain>1.5);
   el.timer.classList.toggle('dilated',!!s.chrono);
   set(el.timer,'title',s.chrono?'Time dilation active on this hull':'Mission clock');
   set(el.loot,'textContent',s.loot.toLocaleString());
   if(last.loot!==undefined&&s.loot>last.loot){el.lootBox.animate?.([{transform:'scale(1)'},{transform:'scale(1.09)'},{transform:'scale(1)'}],240);}
   const hp=s.player.hp/Math.max(1,s.player.maxHP);
   set(el.armor,'textContent',s.player.hp+'/'+s.player.maxHP);
   style(el.armorFill,'width',Math.round(hp*100)+'%');
   set(el.armorFill.dataset,'level',hp<=.35?'low':hp<=.7?'mid':'ok');
   document.body.classList.toggle('hud-danger',hp<=.35);
   set(el.ammo,'textContent',String(s.ammo));
   style(el.ammoFill,'width',Math.round(s.ammo/Math.max(1,s.maxAmmo)*100)+'%');
   set(el.ammoFill.dataset,'level',s.ammo<=s.maxAmmo*.15?'low':'ok');
   if(s.encounter){
    const e=s.encounter,warning=s.boss?.warning;
    const hints={fan:'Fan · evade',swarm:'Drone launch',ring:'Shockwave',lance:'Lance · move sideways',well:'Gravity well · move sideways',solar:'Heat lanes · shift',rift:'Rift pulse',void:'Twin lanes · shift'};
    const core=s.core,player=s.player;
    const nearby=core&&Math.hypot(core.x-player.x-player.width/2,core.y-player.y-player.height/2)<core.radius+95;
    const message=nearby?'Gravity · Steer outward':s.boss?.kind==='graviton'?
     (warning?.mode==='ring'?'Pulse · align with gap':warning?'Shift lanes':'Black hole')+' · '+(s.drain||1).toFixed(1)+'× time':
     warning?.lanes?.length?'Dodge marked lanes':warning?hints[warning.mode]:s.boss?.open?'Core exposed':s.boss?.guarded?'Void shield':s.boss?.nodes?.some(n=>n.hp)?'Break the generators':s.boss?.name;
    const waiting={intro:'Sentinel inbound',choice:'Route window',recovery:'Major incoming'};
    if(message&&!nearby||waiting[e.phase]){
     const landing=e.phase==='choice'&&(approaching||reserved);
     set(el.stageName,'textContent',e.finishUntil>s.tick?'Target destroyed':landing?'Stage '+e.cleared+' cleared':message||waiting[e.phase]+' · '+Math.max(0,Math.ceil((e.until-s.tick)/60))+'s');
     style(el.quotaFill,'width',s.boss?Math.round(s.boss.hp/s.boss.maxHP*100)+'%':'100%');
     set(el.quota.dataset,'mode',e.phase==='choice'?'route':'boss');
    }else if(s.quota){set(el.stageName,'textContent',(nearby?message:s.stageName)+' · '+s.quota.done+'/'+s.quota.of);style(el.quotaFill,'width',Math.round(s.quota.done/s.quota.of*100)+'%');set(el.quota.dataset,'mode','quota');}
   }else if(s.boss){set(el.stageName,'textContent',s.boss.name+(s.boss.phase>1?' · phase '+s.boss.phase:''));style(el.quotaFill,'width',Math.round(s.boss.hp/s.boss.maxHP*100)+'%');set(el.quota.dataset,'mode','boss');}
   else if(s.quota){set(el.stageName,'textContent',(s.stageName||'')+' · '+s.quota.done+'/'+s.quota.of);style(el.quotaFill,'width',Math.round(s.quota.done/s.quota.of*100)+'%');set(el.quota.dataset,'mode','quota');}
   else{set(el.stageName,'textContent',s.stageName||'');style(el.quotaFill,'width','0%');set(el.quota.dataset,'mode','quota');}
   renderChips(chipList(s));
   // Hull level chip and ship power against the stage's recommendation.
   if(el.level){set(el.level,'hidden',!Number.isFinite(s.level));set(el.level,'textContent','LV'+s.level);}
   // One hull number in flight: HP, which recovers. Wear does not cap it and cannot be acted on
   // here; the hangar and the flight report show it with the repair button.
   set(el.level,'title',s.wear?'Hull wear '+s.wear+' · repair in the hangar':'');
   if(el.power){
    const need=recommendedPower(s.stage);
    set(el.power,'textContent',Number.isFinite(s.power)?'PWR '+s.power+(s.power<need?' · Aim '+need:''):'');
    set(el.power,'title','Hull power · Recommended '+need);
    set(el.power.dataset,'low',String(Number.isFinite(s.power)&&s.power<need));
   }
   style(el.fireButton,'--ammo',String(Math.max(0,Math.min(1,s.ammo/Math.max(1,s.maxAmmo)))));
   const weapon=s.weapon?.kind||'blaster';
   set(el.weapon,'textContent',WEAPON_NAMES[weapon]);
   set(el.fireButton.dataset,'weapon',weapon);
   const pips=weapon==='blaster'?'':'●'.repeat(s.weapon.level)+'○'.repeat(3-s.weapon.level);
   set(el.pips,'textContent',pips);
   set(el.extractButton,'disabled',!s.extractReady||Boolean(s.extract));
   set(label,'textContent',s.loot<SHARD_GATE?s.loot+'/'+SHARD_GATE:'Extract');
   set(immune,'hidden',!s.immune&&!s.immuneSeconds);
   set(immune,'disabled',s.immuneSeconds>0);
   set(immune,'textContent',s.immuneSeconds?'Aegis '+s.immuneSeconds+'s':'Aegis ×'+s.immune);
   set(warp,'hidden',!s.warp);
   set(warp,'disabled',!s.warp||!s.warpReady||!!s.extract);
   if(charger){
    set(charger,'hidden',!s.chargers);
    set(charger,'disabled',!!s.buffs?.shield||!!s.immuneSeconds||!!s.extract||['intro','recovery','choice'].includes(s.encounter?.phase));
    set(charger,'textContent','Shield ×'+(s.chargers||0));
   }
   set(warp,'textContent','Warp ×'+s.warp);
   if(s.extract){
    el.extract.hidden=false;style(el.extract,'--k',String(s.extract.progress));
    set(el.extractTime,'textContent',s.extract.seconds.toFixed(1)+'s');
   }else el.extract.hidden=true;
   last={approaching,reserved,tick:s.tick,loot:s.loot,hp:s.player.hp,stage:s.stage,ready:s.extractReady,charging:!!s.extract,phase:s.boss?.phase};
  },
  // A short red edge flash when the hull takes damage (the camera shake is in render3d).
  hit(){el.vignette.classList.remove('hit');void el.vignette.offsetWidth;el.vignette.classList.add('hit');},
  toast(text,color='#ffd29a',sub=''){
   const t=document.createElement('div');t.className='hud-toast';t.style.setProperty('--c',color);
   const b=document.createElement('b');b.textContent=text;t.append(b);
   if(sub){const s=document.createElement('span');s.textContent=sub;t.append(s);}
   el.toasts.prepend(t);while(el.toasts.children.length>3)el.toasts.lastChild.remove();
   setTimeout(()=>t.classList.add('out'),1500);setTimeout(()=>t.remove(),1900);
  },
  pickup(kind,level){
   const info=POWERUP_INFO[kind];if(!info)return;
   this.toast(info.name+(level>1&&['spread','laser','missiles'].includes(kind)?' LV'+level:''),info.color);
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
