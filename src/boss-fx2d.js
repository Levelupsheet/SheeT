// Flight rules v13 on the canvas fallback. The same language as the 3D stage (boss-read.js):
// an outlined amber shape that fills as it nears, solid when live, teal for shelter, violet for a blocker.
// Draws in field coordinates; the caller has already set the transform and the clip.
import {TONE,LANE,WELL,telegraphs,flashGate,ringRadius,ringAlive,bossMood,partOf,aimOf,spawnsOf,SPAWN_Y,clamp,DEATH,deathOf,deathBeat,deathFamily,chainPoint,piecePose,popAt} from './boss-read.js';
import {BOSS_RULES,SENTINEL_SHEETS,WIDTH,HEIGHT} from './abyss-simulation.js';
import {sentinelArt} from './sentinel-art.js';

const css=(color,a=1)=>'rgba('+(color>>16&255)+','+(color>>8&255)+','+(color&255)+','+a+')';
const blend=(a,b,k)=>(Math.round((a>>16&255)+((b>>16&255)-(a>>16&255))*k)<<16)|(Math.round((a>>8&255)+((b>>8&255)-(a>>8&255))*k)<<8)|Math.round((a&255)+((b&255)-(a&255))*k);
const marks=telegraphs(),flash=flashGate();
const glow=Array.from({length:6},()=>({x:0,until:0})),held=[],aims=[],spawns=[];
let heldAt=0,flare=null,flareGlow=0,shieldSeq=null,shieldAt=-Infinity,staggerId=0,staggerAt=-Infinity;

export function resetBossFx2d(){
 marks.clear();held.length=0;heldAt=0;flare=null;flareGlow=0;shieldSeq=null;shieldAt=staggerAt=-Infinity;staggerId=0;
 for(const g of glow)g.until=0;
}
// A warning: outline, and a fill that grows from `from` (top, left or right) and reddens.
function warn(c,x,y,w,h,k,from='top',holes){
 const color=blend(TONE.warn,TONE.near,k*k);
 c.save();
 if(holes){c.beginPath();c.rect(x,y,w,h);for(const r of holes)c.rect(r.x,r.y,r.width,r.height);c.clip('evenodd');}
 c.fillStyle=css(color,.06);c.fillRect(x,y,w,h);
 c.fillStyle=css(color,.3);
 if(from==='left')c.fillRect(x,y,w*k,h);else if(from==='right')c.fillRect(x+w*(1-k),y,w*k,h);else c.fillRect(x,y,w,h*k);
 c.restore();
 c.strokeStyle=css(color,.98);c.lineWidth=5;c.strokeRect(x+2.5,y+2.5,w-5,h-5);
}
function live(c,x,y,w,h,alpha=1,holes){
 c.save();
 if(holes){c.beginPath();c.rect(x,y,w,h);for(const r of holes)c.rect(r.x,r.y,r.width,r.height);c.clip('evenodd');}
 c.fillStyle=css(TONE.live,.78*alpha);c.fillRect(x,y,w,h);
 c.restore();
 c.strokeStyle=css(TONE.hot,alpha);c.lineWidth=5;c.strokeRect(x+2.5,y+2.5,w-5,h-5);
}
function safe(c,x,y,w,h,alpha=1){
 c.fillStyle=css(TONE.safe,.1*alpha);c.fillRect(x,y,w,h);
 c.strokeStyle=css(TONE.safe,.95*alpha);c.lineWidth=4;c.setLineDash([26,14]);c.strokeRect(x+2,y+2,w-4,h-4);c.setLineDash([]);
}
function reticle(c,x,y,r,color){
 c.strokeStyle=css(color,.98);c.lineWidth=5;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
 c.beginPath();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){c.moveTo(x+dx*(r-10),y+dy*(r-10));c.lineTo(x+dx*(r+14),y+dy*(r+14));}c.stroke();
}
// A ring is drawn as its two arcs outside the gap column.
function ringArcs(c,r,radius,width,gapX,gap,stroke,fillK){
 c.save();c.beginPath();c.rect(0,0,Math.max(0,gapX-gap),HEIGHT);c.rect(gapX+gap,0,Math.max(0,WIDTH-gapX-gap),HEIGHT);c.clip();
 if(fillK===undefined){c.strokeStyle=stroke;c.lineWidth=width*2;c.beginPath();c.arc(r.x,r.y,radius,0,Math.PI*2);c.stroke();
  c.strokeStyle=css(TONE.hot,.9);c.lineWidth=width*.6;c.beginPath();c.arc(r.x,r.y,radius,0,Math.PI*2);c.stroke();}
 else{
  c.strokeStyle=stroke.replace(/[\d.]+\)$/,(.08+.34*fillK)+')');c.lineWidth=width*2;c.beginPath();c.arc(r.x,r.y,radius,0,Math.PI*2);c.stroke();
  c.strokeStyle=stroke;c.lineWidth=4;
  for(const edge of [-width,width]){c.beginPath();c.arc(r.x,r.y,radius+edge,0,Math.PI*2);c.stroke();}
 }
 c.restore();
}
// Everything that lies on the field under the ships: call after the shots are drawn.
export function bossField2d(c,state,now,calm){
 const b=state.boss,tick=state.tick||0;
 marks.begin();
 if(!b||!Array.isArray(b.rings)||!Array.isArray(b.hazards)){marks.end();if(!b){held.length=0;flare=null;}return false;}
 const cx=b.x+b.width/2,cy=b.y+b.height/2,w=b.warning,act=b.act,p=state.player;
 if(b.dark&&tick<b.dark.until&&p){
  // Dim the field, never below what can still be read, and leave the lit circle on the ship.
  const k=clamp(Math.min((tick-b.dark.from)/16,(b.dark.until-tick)/16),0,1)*(calm?.42:.58);
  const x=p.x+p.width/2,y=p.y+p.height/2,g=c.createRadialGradient(x,y,b.dark.radius*.8,x,y,b.dark.radius*1.3);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,'+k+')');
  c.fillStyle=g;c.fillRect(0,0,WIDTH,HEIGHT);
 }
 if(b.rifts)for(const r of b.rifts){
  const turn=calm?0:now*.0016;
  c.fillStyle=css(TONE.portal,.22);c.beginPath();c.arc(r.x,r.y,r.radius,0,Math.PI*2);c.fill();
  c.strokeStyle=css(TONE.portal,1);c.lineWidth=5;c.beginPath();c.arc(r.x,r.y,r.radius-3,0,Math.PI*2);c.stroke();
  c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=3;
  for(let i=0;i<3;i++){c.beginPath();c.arc(r.x,r.y,r.radius*(.3+.2*i),turn+i*2.1,turn+i*2.1+2.2);c.stroke();}
 }
 if(b.zone){
  const z=b.zone;
  c.save();c.beginPath();c.rect(z.x,z.y,z.width,z.height);c.clip();
  c.fillStyle=css(TONE.block,.34);c.fillRect(z.x,z.y,z.width,z.height);
  c.strokeStyle=css(TONE.block,.85);c.lineWidth=5;c.beginPath();
  for(let i=-z.height;i<z.width+z.height;i+=20){c.moveTo(z.x+i,z.y);c.lineTo(z.x+i+z.height,z.y+z.height);c.moveTo(z.x+i+z.height,z.y);c.lineTo(z.x+i,z.y+z.height);}
  c.stroke();c.restore();
  c.strokeStyle=css(TONE.block,1);c.lineWidth=4;c.strokeRect(z.x+2,z.y+2,z.width-4,z.height-4);
 }
 const pending=b.hazards.find(h=>h.kind==='flare'&&tick<h.from);
 if(pending)flare={from:pending.from,holes:pending.safe};
 for(const [i,h] of b.hazards.entries()){
  if(h.kind==='flare'){
   if(tick>=h.from)continue;
   warn(c,h.x,h.y,h.width,h.height,marks.fill(2e8+h.from*16+i,h.from,tick),'top',h.safe);
   for(const r of h.safe)safe(c,r.x,r.y,r.width,r.height);
  }else if(h.kind==='burn'){
   if(pending)continue;
   if(tick>=h.from)live(c,h.x,h.y,h.width,h.height);
   else warn(c,h.x,h.y,h.width,h.height,clamp(1-(h.from-tick)/SENTINEL_SHEETS.solar.flare.burnAfter,0,1));
  }else if(tick>=h.from)live(c,h.x,h.y,h.width,h.height,.9);
  else warn(c,h.x,h.y,h.width,h.height,marks.fill(2e8+h.from*16+i,h.from,tick));
 }
 if(flare&&tick>=flare.from){if(flash(now))flareGlow=now+260;flare.fired=true;}
 if(flare?.fired){
  const k=(flareGlow-now)/260;
  if(k>0)live(c,0,0,WIDTH,HEIGHT,(calm?.45:.8)*k,flare.holes);else flare=null;
 }
 if(w?.mode==='dash'&&w.band)warn(c,0,w.band.y,WIDTH,w.band.height,clamp((tick-w.start)/Math.max(1,w.at-w.start),0,1),w.dir<0?'right':'left');
 else if(act?.mode==='dash')live(c,0,b.y-8,WIDTH,b.height+16,.85);
 const pulse=b.pulse,age=tick-pulse?.at,well=pulse?.mode==='well'&&age>=0&&age<48;
 const top=b.kind==='graviton'?Math.max(0,b.y+b.height*.83-120):0;
 if(w?.at!==heldAt){
  if(held.length&&tick>=heldAt&&!well)for(const [i,x] of held.entries())if(i<glow.length){glow[i].x=x;glow[i].until=tick+10;}
  held.length=0;heldAt=w?.at||0;
 }
 if(w&&w.mode!=='sweep'&&w.mode!=='well'){held.length=0;for(const x of w.lanes)held.push(x);}
 if(well)for(const x of pulse.lanes)live(c,x-WELL/2,top,WELL,HEIGHT-top);
 if(w&&w.mode!=='sweep')for(const [i,x] of w.lanes.entries())warn(c,x-LANE/2,top,LANE,HEIGHT-top,marks.fill(1e8+w.at*16+i,w.at,tick));
 for(const g of glow)if(g.until>tick)live(c,g.x-LANE/2,top,LANE,HEIGHT-top,(g.until-tick)/10);
 if(w){
  const k=marks.fill(4e8+w.at*16,w.at,tick),color=blend(TONE.warn,TONE.near,k*k);
  aimOf(b,p,aims);spawnsOf(b,spawns);
  for(let i=0;i<aims.length;i+=4){
   const x0=aims[i],y0=aims[i+1],x1=aims[i+2],y1=aims[i+3];
   if(!b.decoys){
    c.lineCap='butt';c.strokeStyle=css(color,.4);c.lineWidth=14;c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();
    c.strokeStyle=css(color,.95);c.beginPath();c.moveTo(x0,y0);c.lineTo(x0+(x1-x0)*k,y0+(y1-y0)*k);c.stroke();
   }
   if(w.mode!=='molten')reticle(c,x1,y1,44-14*k,color);
  }
  for(const x of spawns)reticle(c,x,SPAWN_Y,22-6*k,color);
 }
 const rule=BOSS_RULES.ring;
 for(const r of b.rings){
  if(!ringAlive(r,tick))continue;
  safe(c,r.gapX-r.gap,0,r.gap*2,HEIGHT,.55);
  ringArcs(c,r,ringRadius(r,tick),rule.width,r.gapX,r.gap,css(TONE.live,.95));
 }
 let next=null;
 if(w&&!w.tailed&&w.mode==='rings')next={gap:w.gaps[w.pulse],k:marks.fill(3e8+w.at*16,w.at,tick)};
 else if(w&&w.mode==='ring'&&(w.pulse===0||b.kind==='graviton'))next={gap:cx,k:marks.fill(3e8+w.at*16,w.at,tick)};
 else if(act?.mode==='collapse')next={gap:cx,k:clamp((tick-act.start)/Math.max(1,act.end-act.start),0,1)};
 if(next){
  safe(c,next.gap-rule.gap,0,rule.gap*2,HEIGHT);
  ringArcs(c,{x:cx,y:cy},rule.start,rule.width,next.gap,rule.gap,css(blend(TONE.warn,TONE.near,next.k*next.k),.98),next.k);
 }
 marks.end();
 return true;
}
const SHAPES=[
 (c)=>{c.rect(-19,-16,38,32);},
 (c)=>{c.moveTo(0,-22);c.lineTo(22,0);c.lineTo(0,22);c.lineTo(-22,0);c.closePath();},
 (c)=>{for(let i=0;i<7;i++){const a=i*Math.PI*2/7,r=17+5*Math.sin(i*2.3+1);i?c.lineTo(Math.cos(a)*r,Math.sin(a)*r):c.moveTo(Math.cos(a)*r,Math.sin(a)*r);}c.closePath();},
 (c)=>{c.arc(0,0,21,Math.PI*.15,Math.PI*.85,true);c.quadraticCurveTo(0,-6,Math.cos(Math.PI*.15)*21,Math.sin(Math.PI*.15)*21);c.closePath();},
 (c)=>{c.arc(0,0,20,0,Math.PI*2);},
 (c)=>{c.moveTo(6,-24);c.lineTo(11,2);c.lineTo(-6,24);c.lineTo(-11,-2);c.closePath();},
 (c)=>{c.moveTo(-20,-20);c.lineTo(20,-20);c.lineTo(20,20);c.lineTo(9,20);c.lineTo(9,-6);c.lineTo(-9,-6);c.lineTo(-9,20);c.lineTo(-20,20);c.closePath();}
];
// Parts for every boss, guardians included, each kind with its own outline and a health arc.
export function bossParts2d(c,b,tick,now,calm){
 if(!b?.nodes)return;
 for(const [i,n] of b.nodes.entries()){
  if(n.y<-60)continue;
  const part=partOf(n),x=n.x+n.width/2,y=n.y+n.height/2,mending=b.repair?.part===i;
  c.save();c.translate(x,y);c.beginPath();SHAPES[part.index](c);
  if(n.hp>0){
   c.fillStyle=css(part.tint,1);c.fill();c.lineWidth=3;c.strokeStyle='#ffffff';c.stroke();
   c.fillStyle='rgba(5,8,20,.75)';
   if(part.index===0)for(const dy of [-9,0,9])c.fillRect(-15,dy-2,30,4);
   else if(part.index===5)c.fillRect(-2,-16,3,32);
   else{c.beginPath();c.arc(0,part.index===6?-12:0,5,0,Math.PI*2);c.fill();}
  }else{
   c.lineWidth=3;c.strokeStyle='rgba(160,170,190,.55)';c.setLineDash([6,5]);c.stroke();c.setLineDash([]);
   c.beginPath();c.moveTo(-12,-12);c.lineTo(12,12);c.moveTo(12,-12);c.lineTo(-12,12);c.stroke();
  }
  const k=mending?clamp((tick-b.repair.from)/Math.max(1,b.repair.at-b.repair.from),0,1):n.hp/(n.max||n.hp||1);
  if(mending||n.hp>0){
   c.lineWidth=5;c.strokeStyle='rgba(255,255,255,.2)';c.beginPath();c.arc(0,0,31,0,Math.PI*2);c.stroke();
   c.strokeStyle=mending?'#6fffae':css(part.tint,1);c.beginPath();c.arc(0,0,31,-Math.PI/2,-Math.PI/2+Math.PI*2*k);c.stroke();
  }
  c.restore();
 }
}
// What a shot does now, drawn round the hull; decoys; the cloak; enrage; the 67% and 34% notches.
export function bossMood2d(c,b,tick,now,calm){
 if(!b||!Array.isArray(b.rings)||b.dying!==undefined)return;
 const cx=b.x+b.width/2,cy=b.y+b.height/2,mood=bossMood(b,tick),reach=Math.max(b.width,b.height)*.6+(b.kind==='graviton'?40:6);
 const art=sentinelArt(b.kind);
 if(b.decoys&&art)for(const d of b.decoys)c.drawImage(art,d.x,d.y,d.width,d.height);
 if(b.stagger&&b.stagger.id!==staggerId){staggerId=b.stagger.id;if(b.staggered&&flash(now))staggerAt=now;}
 const burst=(now-staggerAt)/500;
 if(burst>=0&&burst<1){c.strokeStyle=css(TONE.stagger,1-burst);c.lineWidth=10;c.beginPath();c.arc(cx,cy,reach*(1+burst*1.6),0,Math.PI*2);c.stroke();}
 if(!mood)return;
 c.save();c.translate(cx,cy);
 const ring=(r,width,color,dash)=>{c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash||[]);c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();c.setLineDash([]);};
 if(b.enraged)ring(reach+24,8,css(TONE.rage,calm?.75:.6+.25*Math.sin(now*.004)),[18,9]);
 const seg=reach*Math.PI*2;
 if(mood.mood==='armoured')ring(reach,12,css(TONE.armour,.85),[seg/12*.86,seg/12*.14]);
 else if(mood.mood==='open'||mood.mood==='stagger'){
  const r=reach*(calm?1:1+.045*Math.sin(now*.007)),color=css(mood.mood==='stagger'?TONE.stagger:TONE.open,1);
  ring(r,13,color,[seg/4*.84,seg/4*.16]);ring(r-16,3,color);
 }else if(mood.mood==='guarded'){ring(reach,10,css(TONE.guard,1));ring(reach-15,4,css(TONE.guard,.8));}
 else if(mood.mood==='cloaked')ring(reach,5,css(TONE.cloak,.8),[10,10]);
 c.restore();
 if(mood.mood==='cloaked'&&b.decoys)for(const d of b.decoys){
  c.strokeStyle=css(TONE.cloak,.8);c.lineWidth=5;c.setLineDash([10,10]);c.beginPath();c.arc(d.x+d.width/2,d.y+d.height/2,reach,0,Math.PI*2);c.stroke();c.setLineDash([]);
 }
}
export function bossNotches2d(c,b){
 if(!b||!Array.isArray(b.rings))return;
 c.fillStyle='#f4f8ff';
 for(const at of BOSS_RULES.thresholds)c.fillRect(b.x+b.width*at-1.5,b.y-19,3,15);
}
// The entrance, from encounter.introFrom to encounter.until (boss-read.js introOf).
export function bossIntro2d(c,intro,calm){
 if(!intro)return;
 if(intro.kind==='graviton'){
  for(let i=0;i<3;i++){
   const k=(intro.u*1.6+i/3)%1;
   c.strokeStyle=css(TONE.portal,.75*Math.sin(k*Math.PI));c.lineWidth=5;c.beginPath();c.arc(WIDTH/2,40,60+300*(1-k),0,Math.PI*2);c.stroke();
  }
  return;
 }
 const art=sentinelArt(intro.kind);if(!art)return;
 const near=1+intro.lift/520,w=intro.width*near,h=intro.height*near;
 c.save();
 c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(intro.x,intro.y+intro.lift*.5,intro.width*.45,intro.height*.3,0,0,Math.PI*2);c.fill();
 c.translate(intro.x,intro.y);c.rotate(Math.PI);c.drawImage(art,-w/2,-h/2,w,h);c.restore();
 if(intro.flash>.03){
  const r=46+90*(1-intro.flash);
  c.fillStyle=css(TONE.hot,(calm?.4:.7)*intro.flash);c.beginPath();c.arc(intro.x,intro.y,34,0,Math.PI*2);c.fill();
  c.strokeStyle=css(TONE.hot,intro.flash);c.lineWidth=4;c.beginPath();c.arc(intro.x,intro.y,r,0,Math.PI*2);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){c.moveTo(intro.x+dx*(r-10),intro.y+dy*(r-10));c.lineTo(intro.x+dx*(r+14),intro.y+dy*(r+14));}
  c.stroke();
 }
}
// A burst round the ship when a stored shield fires (shieldUp.seq changes).
export function shieldBurst2d(c,state,now){
 const seq=state.shieldUp?.seq||0,p=state.player;
 if(shieldSeq!==null&&seq>shieldSeq&&flash(now))shieldAt=now;
 shieldSeq=seq;
 const k=(now-shieldAt)/600;
 if(!p||k<0||k>=1)return;
 c.strokeStyle='rgba(143,239,255,'+(1-k)+')';c.lineWidth=10*(1-k)+2;
 c.beginPath();c.arc(p.x+p.width/2,p.y+p.height/2,p.width*(.7+k*2.4),0,Math.PI*2);c.stroke();
}
// Embers (stationary, 30 x 54, gone at `until`) and molten bolts.
export function hostileKind2d(c,b,tick){
 const x=b.x+b.width/2,y=b.y+b.height/2;
 if(b.kind==='ember'){
  const k=clamp((b.until-tick)/30,0,1);
  c.fillStyle='rgba(255,74,18,'+(.35+.4*k)+')';c.beginPath();c.ellipse(x,y,26,40,0,0,Math.PI*2);c.fill();
  c.fillStyle='rgba(255,233,160,'+(.4+.6*k)+')';c.beginPath();c.ellipse(x,y+4,12,24,0,0,Math.PI*2);c.fill();
  return true;
 }
 if(b.kind==='molten'){
  c.fillStyle='rgba(255,74,16,.6)';c.beginPath();c.arc(x,y,24,0,Math.PI*2);c.fill();
  c.fillStyle='#fff0b0';c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.fill();
  c.strokeStyle='#ff8a2a';c.lineWidth=3;c.stroke();
  return true;
 }
 return false;
}

// ---- The boss's death (directive D-6), on the 2D canvas. The same timeline and family table as the
// 3D stage (boss-read.js), drawn from the rules' record of the killing hit and their clock alone:
// nothing is kept between frames, so nothing is made in play. Simpler than the 3D form: flat discs
// for light, the hull's picture cut in six for the break-up.
const disc=(c,x,y,r,color,a)=>{if(r<=0||a<=0)return;c.globalAlpha=Math.min(1,a);c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
const hoop=(c,x,y,r,width,color,a)=>{if(r<=0||a<=0)return;c.globalAlpha=Math.min(1,a);c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();};
/** Draws the sequence; returns what the caller needs: null when none runs, else {implode} (0..1, a black hole closing). */
export function bossDeath2d(c,state,art,now,calm){
 const d=deathOf(state);if(!d)return null;
 const fam=deathFamily(d.kind),t=d.age/60,beat=deathBeat(t,fam.pops,calm),w=d.width,h=d.height,big=Math.max(w,h);
 const tint=css(fam.tint),hot=css(fam.hot),ring=css(fam.wave);
 c.save();
 // The hull, whole: still for the hit, then shaking as the cracks spread.
 if(art&&beat.hull){
  const shiver=calm||beat.hold?0:beat.crack;
  c.drawImage(art,d.x-w/2+Math.sin(now*.061)*2.2*shiver,d.y-h/2+Math.cos(now*.053)*1.6*shiver,w,h);
 }
 c.globalCompositeOperation='lighter';
 if(beat.hull){
  for(let i=0;i<fam.pops;i++){
   const grow=clamp(beat.crack*fam.pops-i*.8,0,1);if(grow<=0)continue;
   const at=chainPoint(fam,i,w,h),lit=i<beat.pops;
   disc(c,d.x+at[0],d.y+at[1],big*(lit?.11:.03+.05*grow),lit?hot:tint,lit?.8:.35+.4*grow);
  }
 }
 // The chain: each explosion is a tinted disc and a thin ring for a third of a second.
 for(let i=0;i<beat.pops;i++){
  const k=(t-popAt(i,fam.pops))/.36;if(k<0||k>=1)continue;
  const at=chainPoint(fam,i,w,h),x=d.x+at[0],y=d.y+at[1];
  disc(c,x,y,big*.17*(.45+1.1*k),tint,.75*(1-k*k));hoop(c,x,y,8+(big*.3-8)*(1-(1-k)**3),3,hot,(1-k)**1.5);
 }
 // The one flash and its shockwave.
 if(beat.flash>.01){disc(c,d.x,d.y,big*(1.1+1.2*(1-beat.flash)),hot,.5*beat.flash);disc(c,d.x,d.y,big*(.6+.5*(1-beat.flash)),'#fff',.42*beat.flash);}
 if(t>=DEATH.flash&&beat.ring<1){
  const r=40+(WIDTH*.85-40)*(1-(1-beat.ring)**3);
  hoop(c,d.x,d.y,r,7,ring,.85*(1-beat.ring)**1.5);
  if(fam.style==='bays'||fam.style==='dark'||fam.style==='cloak'||fam.style==='implode')hoop(c,d.x,d.y,r*.62,4,tint,.6*(1-beat.ring));
 }
 c.globalCompositeOperation='source-over';
 // The hull, in six pieces, each turning away from its own place.
 if(art&&fam.pieces>0&&!beat.hull&&!beat.done){
  for(let i=0;i<6;i++){
   const pose=piecePose(i,6,beat.apart,fam,w,h,calm);if(pose.alpha<=.02)continue;
   const sw=art.width/3,sh=art.height/2,pw=w/3*pose.scale,ph=h/2*pose.scale;
   c.save();c.globalAlpha=pose.alpha;c.translate(d.x+pose.x,d.y+pose.y-pose.lift*.25);c.rotate(pose.turn);
   c.drawImage(art,(i%3)*sw,Math.floor(i/3)*sh,sw,sh,-pw/2,-ph/2,pw,ph);c.restore();
  }
 }
 // The reward beat: the cargo's light flies to the ship, which answers with a ring.
 const p=state.player;
 if(p){
  const tx=p.x+p.width/2,ty=p.y+p.height/2;
  c.globalCompositeOperation='lighter';
  if(beat.draw>0&&beat.draw<1)for(let i=0;i<6;i++){
   const k=clamp(beat.draw*1.5-i*.06,0,1);if(k<=0||k>=1)continue;
   const at=chainPoint(fam,i%fam.pops,w*1.3,h*1.3),sx=d.x+at[0],sy=d.y+at[1],e=k*k;
   disc(c,sx+(tx-sx)*e+Math.sin(k*Math.PI)*(i%2?60:-60),sy+(ty-sy)*e,9-4*k,i%3?'#7fe9ff':hot,Math.min(1,k*6)*.9);
  }
  const k=(t-DEATH.reward)/.5;
  if(k>=0&&k<1)hoop(c,tx,ty,12+84*(1-(1-k)**3),4,'#8bf8cf',(1-k)**1.5);
 }
 c.restore();
 return {implode:d.kind==='graviton'&&beat.hull?Math.min(1,t/DEATH.breakAt):0,x:d.x,y:d.y};
}
