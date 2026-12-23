import {shipLoadout} from './abyss-loadout.js';
import {clearBackdrop} from './hull.js';
import {playHullScan,playHullArrival} from './audio.js';

const accents={red:'#a9eaff',green:'#73ffbf',blue:'#62c6ff',orange:'#ffb76a',purple:'#d792ff'};
const rank=['red','green','blue','orange','purple'];

// All four paths pass their actual receipt. No second random draw, no decoy
// ships to download and no profile writes from the presentation.
export async function revealHull(ship,kind){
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
 // A single JPEG in the collection has white padding. Match the 3D mesh
 // on canvas-only devices, too. Never change the source used for gameplay.
 if(ship.image.endsWith('.jpg'))image.onload=()=>{
  const c=document.createElement('canvas');
  c.width=image.naturalWidth;c.height=image.naturalHeight;
  const ctx=c.getContext('2d');if(!ctx)return;
  ctx.drawImage(image,0,0);clearBackdrop(ctx,c.width,c.height);
  image.onload=null;image.src=c.toDataURL();
 };
 image.src=ship.image;
 const before=hangar.inert;
 let arrival,deadline;
 try{
  hangar.inert=true;
  reel.dataset.source=ship.image;
  document.body.append(reel);
  document.body.classList.add('revealing-hull');
  button.focus({preventScroll:true});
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
   deadline=setTimeout(close,calm?1500:3900);
   if(calm)settle();
   else{playHullScan();arrival=setTimeout(settle,1280);}
  });
 }finally{
  clearTimeout(arrival);clearTimeout(deadline);
  document.body.classList.remove('revealing-hull');
  reel.remove();hangar.inert=before;
  if(previous?.isConnected)previous.focus({preventScroll:true});
 }
}
