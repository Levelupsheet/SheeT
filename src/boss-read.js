// How the v13 boss state is read for drawing. Pure and shared by the 3D stage, the canvas
// fallback and the HUD, so all three show one language:
//   warning  an outlined amber shape that fills (and reddens) as its tick nears
//   live     the same shape, solid and bright
//   safe     a teal outline (ring gaps, flare pockets)
//   blocker  violet hatching (the void zone); it stops shots, it does not hurt
// Nothing here decides damage or placement: positions and ticks come from the state.
import {BOSS_RULES,SENTINELS,SENTINEL_SHEETS,encounterAt,WIDTH,HEIGHT} from './abyss-simulation.js';

export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const TONE=Object.freeze({warn:0xffb637,near:0xff4326,live:0xff6a2c,hot:0xfff1c4,safe:0x4dffd2,block:0xa98bff,
 open:0x44ffdb,armour:0x93a7c9,guard:0xb989ff,cloak:0x9fb4c8,stagger:0xffe98a,rage:0xff2d46,portal:0xc77dff});
export const LANE=70,WELL=90;
export const PARTS=Object.freeze({
 door:{index:0,tint:0xff9550,name:'Bay door'},
 stabiliser:{index:1,tint:0x58f7ff,name:'Stabiliser'},
 debris:{index:2,tint:0xa9977f,name:'Debris'},
 tail:{index:3,tint:0xed73ff,name:'Tail'},
 node:{index:4,tint:0xffdc78,name:'Shield node'},
 mirror:{index:5,tint:0xd9f3ff,name:'Mirror'},
 anchor:{index:6,tint:0xbc97ff,name:'Void anchor'}
});
export const partOf=n=>PARTS[n.part]||PARTS.node;

// Reduced motion: the device preference, unless the pilot overrode it in Settings.
export function calmMotion(settings,media){
 if(settings?.motion==='reduce')return true;
 if(settings?.motion==='full')return false;
 return !!media?.matches;
}
// At most three large flashes a second, whatever the fight does.
export function flashGate(gap=334){
 let last=-Infinity;
 return now=>{if(now-last<gap)return false;last=now;return true;};
}
// A mark is first seen when its warning starts; its fill runs from there to the tick it fires.
export function telegraphs(){
 const first=new Map();let stamp=0;
 return {
  begin(){stamp++;},
  fill(key,at,tick){
   let r=first.get(key);
   if(!r){r={from:tick,stamp};first.set(key,r);}
   r.stamp=stamp;
   return at<=r.from?1:clamp((tick-r.from)/(at-r.from),0,1);
  },
  end(){for(const [key,r] of first)if(r.stamp!==stamp)first.delete(key);},
  clear(){first.clear();}
 };
}
export const ringRadius=(ring,tick)=>BOSS_RULES.ring.start+(tick-ring.at)*(ring.speed||BOSS_RULES.ring.speed);
export const ringAlive=(ring,tick)=>tick>=ring.at&&tick-ring.at<=BOSS_RULES.ring.life;
// The tick a guardian or major finishes its descent and can first be hurt.
export function arrivalTick(b){
 if(!Number.isFinite(b?.enrageAt))return 0;
 return b.enrageAt-(b.major?BOSS_RULES.majorEnrage:BOSS_RULES.enrage)+Math.ceil((245+b.height)/4);
}
// What a shot does to the boss right now. One of:
// inbound, stagger, open, guarded, cloaked, armoured. `percent` is the damage a shot deals.
export function bossMood(b,tick){
 if(!b||!Number.isFinite(b.enrageAt))return null;
 const shield=b.kind==='solar'&&b.nodes?.some(n=>n.part==='node'&&n.hp>0)?BOSS_RULES.shielded:1;
 const pct=v=>Math.round(v*1000)/10;
 if(tick<arrivalTick(b))return {mood:'inbound',percent:0};
 if(b.cloaked)return {mood:'cloaked',percent:0};
 if(b.guarded)return {mood:'guarded',percent:pct(BOSS_RULES.armour*BOSS_RULES.guard)};
 if(b.open)return {mood:b.staggered?'stagger':'open',percent:pct(BOSS_RULES.exposed*shield),left:Math.max(0,(b.staggered?b.stagger.until:b.openUntil)-tick)};
 return {mood:'armoured',percent:pct(BOSS_RULES.armour*shield)};
}
// Kept short: the line shares a 390 px bar with the armour word.
const HINTS={pass:'Strafing run',feint:'Feint · it cuts back',dash:'Dash · leave the row',bays:'Bays · break a door',
 vee:'Drone wing inbound',suicide:'Divers · shoot them',ring:'Shockwave · use the gap',rings:'Two rings · gap moves',
 molten:'Molten · stay between',lance:'Lance · leave the lane',twin:'Twin lance · move twice',decoy:'Decoys · one is real',
 well:'Gravity lanes · sidestep',collapse:'Collapse · fly away',rift:'Rift · leave the lane',sweep:'Tail sweep · cross over',
 solar:'Heat lanes · shift',flare:'Flare · find a pocket',void:'Twin lanes · shift',eclipse:'Eclipse',barrage:'Barrage · shift twice',
 fan:'Fan · evade',swarm:'Drone launch'};
// Aimed fire has no lane: the state holds the locked point. Fills `out` with x0,y0,x1,y1 runs
// (muzzle to target, field units) and returns it; the caller owns the array.
const AIMED=new Set(['pass','fan','feint','swarm','bays']);
export function aimOf(b,player,out){
 out.length=0;const w=b.warning;if(!w||w.tailed)return out;
 const mx=b.x+b.width/2,my=b.y+b.height*.83;
 if(AIMED.has(w.mode)||w.mode==='ring'&&w.pulse>0&&b.kind!=='graviton'||w.mode==='decoy'&&w.pulse===2)out.push(mx,my,w.x,w.y);
 else if(w.mode==='molten'&&player){
  // The rules lock the streams on the ship as they start: until then the brackets follow it.
  const half=SENTINEL_SHEETS.mantle.molten.half,t=Math.atan2(player.y+player.height/2-my,player.x+player.width/2-mx);
  for(const k of [-1,1]){const a=t+k*half,reach=Math.min(1100,(HEIGHT-my)/Math.max(.25,Math.sin(a)));out.push(mx,my,mx+Math.cos(a)*reach,my+Math.sin(a)*reach);}
 }
 return out;
}
// Where a drone wing will come over the top edge. The marks sit below the instruments, which cover the
// first rows of the field on a phone.
export const SPAWN_Y=236;
export function spawnsOf(b,out){
 out.length=0;const w=b.warning;
 if(w?.mode==='vee')for(let k=-2;k<=2;k++)out.push(clamp(w.x+k*105,32,WIDTH-32));
 return out;
}
const WORD={inbound:'Inbound',stagger:'Staggered',open:'Open',guarded:'Guarded',cloaked:'Cloaked',armoured:'Armoured'};
// One line for the boss bar: what a shot does now, then what to do about the attack.
export function bossLine(b,tick){
 const m=bossMood(b,tick);if(!m)return null;
 const mode=b.warning?.mode||b.act?.mode;
 let hint=mode?HINTS[mode]||'':'';
 if(b.hazards?.some(h=>h.kind==='burn'&&tick>=h.from-SENTINEL_SHEETS.solar.flare.burnAfter))hint='Pockets burn · get out';
 else if(m.mood==='stagger'||m.mood==='open'&&!hint)hint='hit now';
 else if(m.mood==='guarded'&&!hint)hint=b.nodes?.some(n=>n.part==='anchor'&&n.hp>0)?'break both anchors':'hold fire';
 else if(m.mood==='cloaked'&&!hint)hint='shots pass through';
 else if(m.mood==='armoured'&&!hint)hint=b.repair?'a door is mending':b.nodes?.some(n=>n.hp>0&&n.part!=='debris')?'break a part':'wait for the window';
 else if(m.mood==='inbound')hint=b.name;
 return {...m,text:WORD[m.mood]+(hint?' · '+hint:''),rage:!!b.enraged};
}
// The entrance: from encounter.introFrom to encounter.until the boss has no object yet.
// `stage` is the flight's real stage number.
export function introOf(encounter,tick,stage){
 const e=encounter;
 if(!e||!Number.isFinite(e.introFrom)||!(e.until>e.introFrom)||tick<e.introFrom||tick>=e.until)return null;
 if(e.phase!=='intro'&&e.phase!=='recovery')return null;
 let spec;
 try{spec=encounterAt(stage,e.phase==='recovery');}catch{return null;}
 const u=clamp((tick-e.introFrom)/(e.until-e.introFrom),0,1);
 return {kind:spec.kind,name:SENTINELS[spec.kind].name.split(' · ')[0],major:spec.major,width:spec.width,height:spec.height,u,...introPose(u,spec)};
}
// The boss overtakes the ship: up the field from behind, out over the top edge, where the
// rules then bring it down. It ends where the boss object starts (centred, just above the field).
export function introPose(u,spec){
 const t=clamp((u-.05)/.75,0,1),ease=t*t*(3-2*t);
 const fromY=HEIGHT+spec.height*.7,toY=-spec.height/2;
 const bell=(x,at,w)=>Math.exp(-(((x-at)/w)**2));
 return {
  x:WIDTH/2+170*Math.sin(ease*Math.PI)*(1-ease*.5),
  y:fromY+(toY-fromY)*ease,
  lift:150*Math.sin(Math.min(1,t*1.15)*Math.PI)**.8,
  bank:Math.cos(ease*Math.PI)*.5,
  plate:u>=.34,
  // One flash on the weak point, while the hull is in the middle of the field.
  flash:bell(u,.47,.055)
 };
}
