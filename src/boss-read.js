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
// For the boss bar: what a shot does now (`word`), then what to do about the attack (`hint`).
export function bossRead(b,tick){
 const m=bossMood(b,tick);if(!m)return null;
 const mode=b.warning?.mode||b.act?.mode;
 let hint=mode?HINTS[mode]||'':'';
 if(b.hazards?.some(h=>h.kind==='burn'&&tick>=h.from-SENTINEL_SHEETS.solar.flare.burnAfter))hint='Pockets burn · get out';
 else if(m.mood==='stagger'||m.mood==='open'&&!hint)hint='hit now';
 else if(m.mood==='guarded'&&!hint)hint=b.nodes?.some(n=>n.part==='anchor'&&n.hp>0)?'break both anchors':'hold fire';
 else if(m.mood==='cloaked'&&!hint)hint='shots pass through';
 else if(m.mood==='armoured'&&!hint)hint=b.repair?'a door is mending':b.nodes?.some(n=>n.hp>0&&n.part!=='debris')?'break a part':'wait for the window';
 else if(m.mood==='inbound')hint=b.name;
 return {...m,word:WORD[m.mood],hint,rage:!!b.enraged};
}
// The same as one line of text.
export function bossLine(b,tick){
 const r=bossRead(b,tick);
 return r&&{...r,text:r.word+(r.hint?' · '+r.hint:'')};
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

// ---- The boss's death (directive D-6): one sequence of 1.4 s, the same beats for every boss and a
// family table for what differs. Pure: the renderers ask where the sequence is and draw it.
// Nothing here decides anything: the kill, the cargo and the clock are the rules'.
export const DEATH_MS=1400;
/** Seconds: the hull holds still, cracks spread, the chain of small explosions walks along it, one
 *  flash and one ring, then the pieces tumble away while the cargo is drawn to the ship. */
export const DEATH=Object.freeze({freeze:.08,crack:.5,chainFrom:.12,chainTo:.54,flash:.56,flashSpan:.22,breakAt:.6,drawFrom:.74,drawTo:1.3,reward:1.1,end:DEATH_MS/1000});
// tint: the family's light. hot: the core of a blast. pops: how many small explosions walk the hull.
// axis: the line they walk (x across, y along, o around). pieces: hull fragments (a phone draws at most six).
// spin: how fast they tumble. style: what the break-up is (see the renderers).
export const DEATH_FAMILY=Object.freeze({
 lancer:{tint:0xb48cff,hot:0xf3e6ff,pops:5,axis:'y',pieces:6,spin:7,style:'break',wave:0xc9a6ff},
 foundry:{tint:0xffa24a,hot:0xfff0c8,pops:8,axis:'x',pieces:8,spin:3,style:'bays',wave:0xffc27a},
 mantle:{tint:0xff6a1c,hot:0xffe9a0,pops:6,axis:'o',pieces:8,spin:4,style:'rock',wave:0xff8a3a},
 veil:{tint:0x9fe6ff,hot:0xffffff,pops:5,axis:'y',pieces:6,spin:6,style:'cloak',wave:0xbfefff},
 graviton:{tint:0xc77dff,hot:0xf6e4ff,pops:6,axis:'o',pieces:0,spin:0,style:'implode',wave:0xd9a6ff},
 rift:{tint:0xed73ff,hot:0xffe6ff,pops:8,axis:'y',pieces:7,spin:5,style:'segments',wave:0x8fd0ff},
 solar:{tint:0xffd24a,hot:0xfff6d0,pops:7,axis:'x',pieces:8,spin:9,style:'plates',wave:0xffe08a},
 void:{tint:0xff2d46,hot:0xffd0d6,pops:7,axis:'o',pieces:7,spin:4,style:'dark',wave:0xff5a6c},
 machine:{tint:0xffb65c,hot:0xfff0c8,pops:6,axis:'x',pieces:6,spin:5,style:'break',wave:0xffd9a0}
});
export const deathFamily=kind=>DEATH_FAMILY[kind]||DEATH_FAMILY.machine;
const ramp=(t,a,b)=>clamp((t-a)/(b-a),0,1);
/**
 * Where the sequence is `t` seconds after the killing hit. With motion reduced the same beats play
 * without the tumble, the shake or the hit-stop, and the flash is a third as bright.
 * hold: the hull is frozen (hit-stop of its picture, never of the rules). crack: 0..1, how far the
 * cracks of light have spread. pops: how many of the chain's explosions are due. flash: 0..1, the one
 * flash (the renderers cap its brightness). ring: 0..1, the shockwave. hull: 1 while the hull is whole.
 * apart: 0..1, the pieces' flight. draw: 0..1, the cargo's way to the ship. reward: the reward beat is due.
 */
export function deathBeat(t,pops=6,calm=false){
 const D=DEATH,flash=t<D.flash?0:1-ramp(t,D.flash,D.flash+D.flashSpan);
 return {
  hold:!calm&&t<D.freeze,
  crack:ramp(t,D.freeze,D.crack),
  pops:t<D.chainFrom?0:Math.min(pops,1+Math.floor(ramp(t,D.chainFrom,D.chainTo)*(pops-1)+1e-9)),
  flash:t>=D.end?0:flash*flash*(calm?.34:1),
  ring:ramp(t,D.flash,D.flash+.5),
  hull:t<D.breakAt?1:0,
  apart:ramp(t,D.breakAt,D.end),
  draw:ramp(t,D.drawFrom,D.drawTo),
  reward:t>=D.reward,
  done:t>=D.end
 };
}
// The killing hit, from the state: the rules leave it on `clear.impact` with the tick it landed.
// Null when there is none, or when it is older than the sequence (a flight joined afterwards).
export function deathOf(state){
 const i=state?.clear?.impact;
 if(!i||!Number.isFinite(i.tick))return null;
 const age=(state.tick||0)-i.tick;
 return age>=0&&age<=DEATH_MS*.06+6?{...i,age,seq:state.clear.seq||i.tick}:null;
}
// When the i-th explosion of a chain of `pops` goes off (seconds).
export const popAt=(i,pops)=>DEATH.chainFrom+(DEATH.chainTo-DEATH.chainFrom)*i/Math.max(1,pops-1);
// Where the n-th explosion of the chain sits on a hull of this size (field units from its centre).
export function chainPoint(family,i,width,height){
 const n=Math.max(1,family.pops-1),k=i/n;
 if(family.axis==='x')return [(k-.5)*width*.84,(i%2?-.16:.16)*height];
 if(family.axis==='y')return [(i%2?-.14:.14)*width,(k-.5)*height*.84];
 const a=k*Math.PI*2*1.25+.6,r=.16+.3*((i*7)%5)/5;
 return [Math.cos(a)*width*r,Math.sin(a)*height*r];
}
// Where hull piece `i` of `count` is at flight fraction `u`: out from its own place on the hull,
// fast at first and then drifting, turning as it goes. With motion reduced it only eases a little apart.
export function piecePose(i,count,u,family,width,height,calm=false){
 const cols=count>6?4:3,rows=Math.ceil(count/cols),cx=i%cols,cy=Math.floor(i/cols);
 const u0=cx/cols,v0=cy/rows,ox=((cx+.5)/cols-.5)*width,oy=((cy+.5)/rows-.5)*height;
 const a=Math.atan2(oy,ox||.01)+((i*37)%11-5)*.07,reach=(calm?.12:.9+((i*13)%7)*.09)*Math.max(width,height);
 const out=1-(1-u)**2.4;
 return {u0,v0,u1:u0+1/cols,v1:v0+1/rows,x:ox+Math.cos(a)*reach*out,y:oy+Math.sin(a)*reach*out,
  turn:calm?0:(i%2?1:-1)*family.spin*out*(.6+((i*5)%4)*.2),lift:calm?0:60*Math.sin(Math.PI*Math.min(1,u*1.2))*(.4+(i%3)*.3),
  scale:1-.35*u,alpha:u<.55?1:1-ramp(u,.55,1)};
}
// The class an enemy hull dies as (directive D-8: small pop, medium break-up, large chain), from the
// longer side of its hit rectangle in field units: drones and divers, the line ships, gunships.
export const hullClass=size=>size>=96?'large':size>=60?'medium':'small';
