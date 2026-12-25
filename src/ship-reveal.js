import {shipLoadout} from './abyss-loadout.js';
import {clearBackdrop} from './hull.js';
import {playHullScan,playHullArrival,playClick} from './audio.js';
// The hangar's 3D stage, handed over by hangar3d.js. Inert until then, and in tests.
let stage3d={active:false,shown:()=>false,showcase(){}};
export function bindStage(stage){stage3d=stage;}

// The UI kit's rarity colours (ui-kit/tokens.css), keyed by the catalogue's paint.
const accents={red:'#e8edf2',green:'#5fe08a',blue:'#6ab4ff',orange:'#c08fff',purple:'#ffc94a'};
const rank=['red','green','blue','orange','purple'];

const tierNames={red:'Common',green:'Uncommon',blue:'Rare',orange:'Epic',purple:'SHEET'};
const cleaned=new Map();
// The one JPEG hull has a white backdrop: cut it out once so its reel card matches the others.
export function cardImage(ship){
 if(!ship.image.endsWith('.jpg'))return Promise.resolve(ship.image);
 if(!cleaned.has(ship.image))cleaned.set(ship.image,new Promise(resolve=>{
  const image=new Image();
  image.onload=()=>{
   try{
    const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0);clearBackdrop(ctx,c.width,c.height);resolve(c.toDataURL());
   }catch{resolve(ship.image);}
  };
  image.onerror=()=>resolve(ship.image);image.src=ship.image;
 }));
 return cleaned.get(ship.image);
}
// Chance of each rarity for this roll, from the same weights the server draws with.
export function tierChances(pool){
 const total=pool.reduce((n,p)=>n+p.weight,0)||1,by={};
 for(const p of pool)by[p.ship.color]=(by[p.ship.color]||0)+p.weight/total;
 return by;
}
// The reel shows what this roll could have been. Every card is drawn from the real odds
// (no number is printed: the owner asked for the percentages to come off the roll),
// the winning card is the receipt the server already saved, and nothing here can change it.
async function spinReel(reel,ship,pool,stop){
 const bay=reel.firstElementChild;
 const frame=document.createElement('div');frame.className='reveal-reel';frame.setAttribute('aria-hidden','true');
 const strip=document.createElement('div');strip.className='reel-strip';
 const total=pool.reduce((n,p)=>n+p.weight,0);
 const draw=()=>{let at=Math.random()*total;for(const p of pool){at-=p.weight;if(at<=0)return p.ship;}return pool[pool.length-1].ship;};
 const COUNT=44,WIN=38,cards=[];
 let last=null;
 for(let i=0;i<COUNT;i++){
  let pick=i===WIN?ship:draw();
  // Never the same hull twice in a row: a repeated card reads as a stuck reel.
  for(let tries=0;i!==WIN&&pool.length>1&&tries<6&&(pick===last||(i===WIN-1&&pick===ship));tries++)pick=draw();
  last=pick;cards.push(pick);
 }
 const sources=new Map();
 await Promise.race([
  Promise.all([...new Set(cards)].map(async s=>{
   const src=await cardImage(s);sources.set(s,src);
   const im=new Image();im.src=src;await im.decode().catch(()=>{});
  })),
  new Promise(r=>setTimeout(r,1600))
 ]);
 for(const s of cards){
  const card=document.createElement('div');card.className='reel-card';card.dataset.tier=s.color;card.style.setProperty('--c',accents[s.color]);
  const im=document.createElement('img');im.alt='';im.decoding='sync';im.onerror=()=>{im.style.visibility='hidden';};im.src=sources.get(s)||s.image;
  const tag=document.createElement('span');tag.textContent=tierNames[s.color];
  card.append(im,tag);strip.append(card);
 }
 const mark=document.createElement('b');mark.className='reel-mark';
 frame.append(strip,mark);bay.append(frame);
 const first=strip.children[0],second=strip.children[1];
 const step=second.offsetLeft-first.offsetLeft,width=first.offsetWidth;
 if(!step||!width)return;
 const jitter=(Math.random()-.5)*width*.56;
 const travel=strip.children[WIN].offsetLeft+width/2-frame.clientWidth/2+jitter;
 const motion=strip.animate([{transform:'translateX(0)'},{transform:'translateX('+-travel+'px)'}],
  {duration:3900,easing:'cubic-bezier(.1,.58,.1,1)',fill:'forwards'});
 let passed=-1,frameId=0;
 const follow=()=>{
  const x=-new DOMMatrixReadOnly(getComputedStyle(strip).transform).m41;
  const index=Math.max(0,Math.min(COUNT-1,Math.floor((x+frame.clientWidth/2)/step)));
  if(index!==passed){
   passed=index;playClick();
  }
  frameId=requestAnimationFrame(follow);
 };
 frameId=requestAnimationFrame(follow);
 stop.skip=()=>motion.finish();
 try{await motion.finished;}catch{}
 cancelAnimationFrame(frameId);stop.skip=null;
 strip.children[WIN].classList.add('won');
 // A short beat on the winning card, then straight to the ship: no dead second.
 await new Promise(r=>{stop.skip=r;setTimeout(r,360);});
 stop.skip=null;
}

// All four paths pass their actual receipt. The presentation never draws the prize
// and never writes to the profile. `pool` lists what this roll could have produced.
export async function revealHull(ship,kind,pool=null){
 if(!ship)return;
 const {armor,ammo}=shipLoadout(ship.color);
 const tier=rank.indexOf(ship.color)+1;
 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const reel=document.createElement('section');
 const hangar=document.getElementById('startScreen'),previous=document.activeElement;
 reel.className='hull-reel';
 reel.setAttribute('role','dialog');reel.setAttribute('aria-modal','true');
 reel.setAttribute('aria-label','Ship reveal');
 reel.style.setProperty('--accent',accents[ship.color]);
 reel.dataset.paint=ship.color;
 reel.innerHTML=`<div class="reveal-bay">
   <div class="reveal-heading"><span>SheeTy Abyss</span><b></b></div>
   <div class="reveal-slot"><img alt=""><i></i></div>
   <div class="reveal-data" role="status">
    <div class="reveal-rank" aria-hidden="true"></div>
    <strong></strong>
    <div class="reveal-tier"></div>
    <div class="reveal-spec"><span><small>Armor</small>${armor}</span><span><small>Ammo</small>${ammo}</span></div>
   </div>
   <div class="reveal-scan" aria-hidden="true">Scanning hull</div>
   <button type="button">Skip</button>
 </div>`;
 const image=reel.querySelector('img'),button=reel.querySelector('button');
 reel.querySelector('.reveal-heading b').textContent=kind;
 reel.querySelector('strong').textContent='Hull 0'+ship.shipNum;
 reel.querySelector('.reveal-tier').textContent=ship.rarity;
 reel.querySelector('.reveal-rank').innerHTML='<i></i>'.repeat(tier);
 image.alt=ship.rarity+' hull '+ship.shipNum;
 // The flat picture of the rolled hull, loaded and decoded (a single JPEG in the collection has
 // white padding: cardImage cuts it out once; the source used for gameplay never changes).
 const pictured=cardImage(ship).then(src=>{image.src=src;return image.decode?.();}).catch(()=>{});
 // The result is not shown before its ship can be drawn: on the pad in 3D, or as the flat
 // picture. Bounded, so a slow or failed image never holds a roll that is already saved.
 const hullReady=limit=>Promise.race([pictured,
  new Promise(done=>{const poll=()=>{if(!reel.isConnected||stage3d.active&&stage3d.shown(ship.image))done();else setTimeout(poll,50);};poll();}),
  new Promise(done=>setTimeout(done,limit))]);
 const before=hangar.inert;
 let arrival,deadline;
 const spin=!calm&&pool?.length>1,stop={skip:null};
 // The reel is the first thing on screen: the scan line and the flat hull never flash before it.
 if(spin)reel.classList.add('spinning');
 try{
  hangar.inert=true;
  document.body.append(reel);
  document.body.classList.add('revealing-hull');
  button.focus({preventScroll:true});
  if(spin){
   // The 3D hull stays off the pad until the reel has landed.
   button.onclick=()=>stop.skip?.();
   reel.onkeydown=e=>{if(e.key==='Escape'||e.key==='Enter'||e.key===' ')stop.skip?.();if(e.key==='Tab'){e.preventDefault();button.focus();}};
   playHullScan();
   // Ask for the 3D hull now, so it is loaded by the time the reel lands.
   stage3d.shown(ship.image);
   await Promise.race([spinReel(reel,ship,pool,stop).catch(()=>{}),new Promise(r=>setTimeout(r,9000))]);
   await hullReady(1500);
   // A hull still loading gets a short grace on the winning card; one that failed falls back to the picture.
   for(let waited=0;stage3d.active&&!stage3d.shown(ship.image)&&!stage3d.failed?.(ship.image)&&waited<600;waited+=50)await new Promise(r=>setTimeout(r,50));
   // When the 3D hull is ready the flat picture never shows, not even for the frame
   // before the showcase reports it: that frame was a black silhouette.
   if(stage3d.active&&stage3d.shown(ship.image))reel.firstElementChild.classList.add('mesh-ready');
   button.textContent='Continue';
   reel.classList.remove('spinning');reel.classList.add('landed');
  }
  // With no reel (reduced motion, a single possible hull) the same wait happens here.
  if(!spin)await hullReady(1500);
  reel.dataset.source=ship.image;
  document.body.classList.add('hull-landed');
  await new Promise(resolve=>{
   const settle=()=>{
    reel.classList.add('unsealed');
    button.textContent='Continue';
    playHullArrival(tier);
   };
   const close=()=>resolve();
   button.onclick=close;
   reel.onkeydown=e=>{
    if(e.key==='Escape')close();
    if(e.key==='Tab'){e.preventDefault();button.focus();}
   };
   // The receipt is already saved. Slow image loads and background tabs
   // must never block launch, recovery, or the next available guest roll.
   deadline=setTimeout(close,calm?1500:spin?5200:3900);
   if(calm)settle();
   else if(spin)arrival=setTimeout(settle,520);
   else{playHullScan();arrival=setTimeout(settle,1280);}
  });
 }finally{
  clearTimeout(arrival);clearTimeout(deadline);
  // Drop the large reveal hull before the hangar is uncovered, or it is drawn over the
  // hangar's controls for one frame.
  stage3d.showcase(null);
  document.body.classList.remove('revealing-hull','hull-landed');
  reel.remove();hangar.inert=before;
  if(previous?.isConnected)previous.focus({preventScroll:true});
 }
}
