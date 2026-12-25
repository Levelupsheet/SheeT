// The roll: a reel of what this roll could have been, then the hull arriving on the pad in the
// bay, its nameplate, and what the pilot can do next. Presentation only: the result is the receipt
// the caller already holds (the server's, or the offline guest's own draw) and nothing here can
// change it, draw it or write it.
import {shipLoadout} from './abyss-loadout.js';
import {clearBackdrop} from './hull.js';
import {loadShipImage} from './ship-image.js';
import {playHullScan,playHullArrival,playClick,playUi} from './audio.js';
import {icon} from './ui-kit/icons.js';
import {hullClass,hullPart,hullLine,rarityMark,RARITY_KIT} from './ship-names.js';
// The hangar's 3D stage, handed over by hangar3d.js. Inert until then, and in tests.
let stage3d={active:false,shown:()=>false,failed:()=>false,rollShow(){},rollLock(){}};
export function bindStage(stage){stage3d=stage;}

const rank=['red','green','blue','orange','purple'];
const tierNames={red:'Common',green:'Uncommon',blue:'Rare',orange:'Epic',purple:'SHEET'};
const wait=ms=>new Promise(done=>setTimeout(done,ms));
// Reduced motion: the Settings switch first, then the system (the same rule as the debrief).
function calm(){
 const root=globalThis.document?.documentElement?.classList;
 if(root?.contains('ak-reduce-motion'))return true;
 return !root?.contains('ak-allow-motion')&&!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// ── Pictures ──
// A hull is never shown before its picture has loaded and decoded: not as a reel card, not on
// the nameplate. Each picture is asked for up to three times, kept for the session, and the
// hangar asks for the whole catalogue when it opens (prepareReveal), so a roll waits for nothing.
const pictures=new Map();
export function hullPicture(ship){
 let entry=pictures.get(ship.image);
 if(entry&&(entry.ok||entry.pending))return entry.promise;
 entry={ok:false,pending:true,src:ship.image,image:null,promise:null};
 pictures.set(ship.image,entry);
 entry.promise=(async()=>{
  for(let turn=0;turn<3&&!entry.ok;turn++){
   try{
    let image=await loadShipImage(new Image(),turn?ship.image+'?retry='+turn:ship.image,8000),src=image.src;
    // The one JPEG hull has a white backdrop: cut it out once so its card matches the others
    // (the source used for gameplay never changes).
    if(/\.jpe?g$/i.test(ship.image)){
     const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
     const ctx=c.getContext('2d');ctx.drawImage(image,0,0);clearBackdrop(ctx,c.width,c.height);
     src=c.toDataURL();image=new Image();image.src=src;
    }
    await image.decode?.();
    Object.assign(entry,{ok:true,src,image});
   }catch{await wait(250*(turn+1));}
  }
  entry.pending=false;
  return entry;
 })();
 return entry.promise;
}
const pictured=ship=>!!pictures.get(ship.image)?.ok;
// The ship manager's thumbnails use the same cut-out picture.
export const cardImage=ship=>hullPicture(ship).then(entry=>entry.src);
/** Called once when the hangar opens, with every hull in the catalogue. */
export function prepareReveal(ships){
 const seen=new Set();
 const list=ships.filter(s=>s?.image&&!seen.has(s.image)&&seen.add(s.image));
 return Promise.all(list.map(hullPicture)).then(entries=>{try{primeReveal(list);}catch{}return entries;});
}

// ── The reel's honesty ──
// Chance of each rarity for this roll, from the same weights the server draws with.
export function tierChances(pool){
 const total=pool.reduce((n,p)=>n+p.weight,0)||1,by={};
 for(const p of pool)by[p.ship.color]=(by[p.ship.color]||0)+p.weight/total;
 return by;
}
export const REEL=Object.freeze({COUNT:30,WIN:24});
/** One draw from the pool, by its weights. */
export function drawHull(pool,random=Math.random){
 let at=random()*pool.reduce((n,p)=>n+p.weight,0);
 for(const p of pool){at-=p.weight;if(at<=0)return p.ship;}
 return pool[pool.length-1].ship;
}
/** The cells of one reel. The stop is the result it was given. Every other cell, the ones beside
 *  the stop included, is one independent draw from the same weights: no cell knows the result,
 *  its neighbours or its own place on the strip. */
export function buildReel(pool,ship,random=Math.random){
 const cells=[];
 for(let i=0;i<REEL.COUNT;i++)cells.push(i===REEL.WIN?ship:drawHull(pool,random));
 return cells;
}
/** Where on the winning card the mark comes to rest, as a share of the card's width from its
 *  centre: uniform, and never near an edge, so the mark cannot seem to hang over a neighbour. */
export const stopOffset=(random=Math.random)=>(random()-.5)*.4;

// The reel's easing, in script as well as in the animation, so the card under the mark is known
// each frame without asking the browser for the strip's computed transform.
const EASE=[.12,.62,.1,1];
function eased(t){
 const [x1,y1,x2,y2]=EASE,bez=(u,a,b)=>3*(1-u)*(1-u)*u*a+3*(1-u)*u*u*b+u*u*u;
 let lo=0,hi=1,u=t;
 for(let i=0;i<22;i++){u=(lo+hi)/2;if(bez(u,x1,x2)<t)lo=u;else hi=u;}
 return bez(u,y1,y2);
}
// Timings, in ms. The reel turns for the same time whatever it lands on; a rarer hull gets a
// longer lock and a longer arrival. Common: about 2.5 s to the nameplate; the rarest: about 3.8 s.
const CHARGE=350,SPIN=1600,LOCK=[220,300,450,700,950],CARD=[380,430,520,700,900],SKIP_AFTER=500;

const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
function rarityTag(ship,size=12){
 const tag=el('span','ak-rarity-mark ak-rarity--'+RARITY_KIT[ship.color]);
 tag.innerHTML=icon('rarity-'+RARITY_KIT[ship.color],{size});tag.append(tierNames[ship.color]);
 return tag;
}

// The roll's page: the heading, the reel's band, the stage the bay's pad is framed in, the
// nameplate and its controls. `tag` is 'dialog' for a roll; the primer below builds the same page
// in a plain box.
function compose(tag,ship,kind,actions,note){
 const {armor,ammo}=shipLoadout(ship.color),best=shipLoadout('purple');
 const tier=rank.indexOf(ship.color)+1,kit=RARITY_KIT[ship.color];
 const reel=el(tag,'hull-reel ak-root');
 reel.dataset.cue='none';reel.dataset.paint=ship.color;reel.dataset.tier=String(tier);
 reel.setAttribute('aria-label','Ship roll');
 const bay=el('div','reveal-bay'),heading=el('p','reveal-heading ak-label ak-label--accent',kind);
 const frame=el('div','reveal-reel');frame.setAttribute('aria-hidden','true');
 frame.append(el('div','reel-strip'),el('b','reel-mark'));
 const slot=el('div','reveal-slot'),image=el('img');image.alt='';slot.append(image);
 // ── The nameplate ──
 const card=el('section','reveal-card reveal-data ak-panel ak-rarity--'+kit);card.setAttribute('role','status');
 const pips=el('div','reveal-rank');pips.setAttribute('aria-hidden','true');pips.innerHTML='<i></i>'.repeat(tier);
 const head=el('div','reveal-card__head'),crest=el('span','ak-frame ak-frame--lg');crest.innerHTML=icon('hangar',{size:30});
 const title=el('div','reveal-card__title'),mark=rarityTag(ship,14);mark.append(' · '+rarityMark(ship));
 title.append(mark,el('h2','reveal-name ak-display',hullClass(ship)),el('p','reveal-part',hullPart(ship)+' · '+hullLine(ship)));
 head.append(crest,title);
 const stats=el('div','reveal-stats');
 const stat=(label,value,top,meter)=>{
  const row=el('div','ak-readout'),bar=el('span','ak-meter ak-meter--'+meter),number=el('span','ak-readout__value','0');
  bar.append(el('span','ak-meter__fill'));row.append(el('span','ak-label',label),bar,number);stats.append(row);
  return {bar,number,value,top};
 };
 const figures=[stat('Armor',armor,best.armor,'hull'),stat('Ammo',ammo,best.ammo,'ammo')];
 const controls=el('div','reveal-actions');
 actions.forEach((a,i)=>{
  const b=el(tag==='dialog'?'button':'span','ak-btn '+(i?'ak-btn--quiet':'ak-btn--primary'),a.label);b.type='button';b.dataset.act=a.id;b.dataset.cue=i?'press':'confirm';controls.append(b);
 });
 card.append(pips,head,stats);
 if(note)card.append(el('p','reveal-note',note));
 card.append(controls);
 const skipButton=el(tag==='dialog'?'button':'span','reveal-skip ak-btn ak-btn--quiet ak-btn--sm','Skip');skipButton.type='button';
 bay.append(heading,frame,slot,card,skipButton);reel.append(bay);
 image.alt=tierNames[ship.color]+' '+hullClass(ship)+' '+hullPart(ship);
 return {reel,bay,frame,image,controls,figures,skipButton};
}
function reelCard(ship){
 const card=el('div','reel-card ak-rarity--'+RARITY_KIT[ship.color]);
 const im=el('img');im.alt='';im.decoding='sync';im.draggable=false;im.src=pictures.get(ship.image).src;
 card.append(im,rarityTag(ship,11));
 return card;
}
// The browser builds a program in its GPU process the first time each kind of paint is drawn (a
// gradient with so many stops, a masked band, a shadowed picture, a clipped frame): frames of 130
// to 220 ms with no long task, at the reel's first frame, at the landing and under the nameplate
// (qa/v32, the first roll of a browser session). So the same paints are drawn once when the
// hangar opens: the whole page of a roll, in a corner, at a fifth of its size and almost no
// opacity, for a moment. Nothing is kept but the programs.
function primeReveal(ships){
 if(!document.body?.append||!ships.every(pictured))return;
 const sample=rank.map(color=>ships.find(s=>s.color===color)).filter(Boolean);
 const {reel,frame,figures}=compose('div',sample.at(-1),'Roll',[{id:'keep',label:'Keep ship'},{id:'again',label:'Roll again'}],'Prepared');
 reel.classList.add('hull-reel--prime');reel.setAttribute('aria-hidden','true');reel.inert=true;
 frame.firstElementChild.append(...sample.map(reelCard));
 frame.firstElementChild.lastElementChild.classList.add('won');
 for(const f of figures)f.bar.style.setProperty('--ak-value','.6');
 document.body.append(reel);
 setTimeout(()=>reel.remove(),900);
}

async function spinReel(reel,frame,cells,control){
 const strip=frame.firstElementChild;
 for(const s of cells){
  strip.append(reelCard(s));
 }
 const first=strip.children[0],second=strip.children[1];
 const step=second.offsetLeft-first.offsetLeft,width=first.offsetWidth;
 if(!step||!width||typeof strip.animate!=='function')return;
 const centre=frame.clientWidth/2,origin=first.offsetLeft;
 const travel=strip.children[REEL.WIN].offsetLeft+width/2-centre+stopOffset()*width;
 const motion=strip.animate([{transform:'translateX(0)'},{transform:'translateX('+-travel+'px)'}],
  {duration:SPIN,easing:'cubic-bezier('+EASE.join(',')+')',fill:'forwards'});
 let passed=-1,frameId=0;
 const follow=()=>{
  const x=travel*eased(Math.min(1,(Number(motion.currentTime)||0)/SPIN));
  const index=Math.max(0,Math.min(REEL.COUNT-1,Math.floor((x+centre-origin+(step-width)/2)/step)));
  if(index!==passed){
   passed=index;playClick();
   // The hologram over the pad is the hull under the mark: the same draw, shown twice.
   stage3d.rollShow?.(cells[index].image,cells[index].color);
  }
  frameId=requestAnimationFrame(follow);
 };
 frameId=requestAnimationFrame(follow);
 control.skip=()=>{control.skipped=true;motion.finish();};
 try{await motion.finished;}catch{}
 cancelAnimationFrame(frameId);control.skip=null;
 stage3d.rollShow?.(cells[REEL.WIN].image,cells[REEL.WIN].color);
 strip.children[REEL.WIN].classList.add('won');
}

/** Shows a roll's result. `ship` is the receipt; `pool` lists what this roll could have produced
 *  ([{ship,weight}], the weights the draw used); `options.actions` are the controls under the
 *  nameplate ([{id,label}], the first is the primary) and `options.note` one line above them.
 *  Resolves with the id of the action the pilot chose. */
export async function revealHull(ship,kind,pool=null,options={}){
 if(!ship)return 'keep';
 const tier=rank.indexOf(ship.color)+1,still=calm();
 const actions=options.actions?.length?options.actions:[{id:'keep',label:'Continue'}];
 const hangar=document.getElementById('startScreen'),previous=document.activeElement,before=hangar.inert;
 const {reel,bay,frame,image,controls,figures,skipButton}=compose('dialog',ship,kind,actions,options.note);
 // The flat picture of the rolled hull is what a browser without the 3D bay shows.
 const flat=hullPicture(ship).then(entry=>{if(entry.ok)image.src=entry.src;return entry.ok;});
 // The result is not shown before its ship can be drawn: on the pad in 3D, or as the flat
 // picture. Bounded, so a picture that never arrives cannot hold a roll that is already saved.
 const hullReady=limit=>Promise.race([wait(limit),new Promise(done=>{
  let flatOk=false;flat.then(ok=>{flatOk=ok;});
  const poll=()=>{
   if(!reel.isConnected||(stage3d.active&&!stage3d.failed(ship.image)?stage3d.shown(ship.image):flatOk))done();
   else setTimeout(poll,50);
  };
  poll();
 })]);
 const control={skip:null,skipped:false};
 const pause=ms=>control.skipped||ms<=0?Promise.resolve():new Promise(done=>{
  const timer=setTimeout(()=>{control.skip=null;done();},ms);
  control.skip=()=>{control.skipped=true;clearTimeout(timer);control.skip=null;done();};
 });
 let phase='roll',opened=0,choose,counting=0;
 const chosen=new Promise(done=>{choose=done;});
 const skip=()=>{if(performance.now()-opened>=SKIP_AFTER)control.skip?.();};
 function showFigures(now){
  const k=still||control.skipped?1:Math.min(1,(now-counting)/620),e=1-Math.pow(1-k,3);
  for(const f of figures){f.number.textContent=String(Math.round(f.value*e));f.bar.style.setProperty('--ak-value',String(f.value/f.top*e));}
  if(k<1&&reel.isConnected)requestAnimationFrame(showFigures);
 }
 if(!still)reel.classList.add('charging');
 try{
  hangar.inert=true;
  document.body.append(reel);
  document.body.classList.add('revealing-hull');
  try{reel.showModal();}catch{reel.setAttribute('open','');}
  opened=performance.now();
  // Escape, or B on a controller: skip the build-up, or keep the ship once it is shown.
  reel.addEventListener('cancel',e=>{e.preventDefault();if(phase==='card')choose(actions[0].id);else skip();});
  reel.addEventListener('click',e=>{
   const b=e.target.closest?.('[data-act]');
   if(b){if(phase==='card')choose(b.dataset.act);return;}
   if(phase!=='card')skip();
  });
  reel.addEventListener('keydown',e=>{if(phase!=='card'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();skip();}});
  skipButton.focus({preventScroll:true});
  // Ask for the 3D hull now, so it is on the pad the moment the reel has landed.
  stage3d.shown(ship.image);
  // The reel turns only when every hull it could show has its picture. Otherwise there is no
  // reel at all: a card is never drawn without its hull.
  let spin=!still&&pool?.length>1;
  if(spin){
   await Promise.race([Promise.all(pool.map(p=>hullPicture(p.ship))),wait(2500)]);
   spin=pictured(ship)&&pool.every(p=>pictured(p.ship));
  }
  if(spin){
   playHullScan();
   await pause(CHARGE);
   reel.classList.replace('charging','spinning');
   const turning=spinReel(reel,frame,buildReel(pool,ship),control).catch(()=>{});
   if(control.skipped)control.skip?.();
   await Promise.race([turning,wait(SPIN+3000)]);
   // The pad's ring locks on the result's colour; a rarer hull holds the lock longer.
   stage3d.rollLock?.(ship.color);
   reel.classList.add('locking');
   await pause(LOCK[tier-1]);
  }
  await hullReady(control.skipped?2500:8000);
  if(!reel.isConnected)return actions[0].id;
  phase='landing';
  reel.classList.remove('charging','spinning','locking');reel.classList.add('landed');
  // When the 3D hull is ready the flat picture never shows, not even for one frame.
  if(stage3d.active&&stage3d.shown(ship.image))bay.classList.add('mesh-ready');
  // hangar3d.js reads this: the hull goes on the pad, and it is the ship that stays there.
  reel.dataset.source=ship.image;
  document.body.classList.add('hull-landed');
  playHullArrival(tier);
  await pause(still?0:CARD[tier-1]);
  phase='card';control.skip=null;
  reel.classList.add('unsealed');
  if(control.skipped||still)reel.classList.add('at-rest');
  skipButton.hidden=true;
  playUi('reveal'+tier);
  counting=performance.now();showFigures(counting);
  controls.firstElementChild.focus({preventScroll:true});
  return await chosen;
 }finally{
  document.body.classList.remove('revealing-hull','hull-landed');
  try{reel.close?.();}catch{}
  reel.remove();hangar.inert=before;
  if(previous?.isConnected)previous.focus?.({preventScroll:true});
 }
}
