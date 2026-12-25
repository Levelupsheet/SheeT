// First paints, before the launch (frame gate, play:flight).
// The browser builds a program for its own rasteriser the first time a kind of paint is used: a
// gradient with many stops, a rounded and clipped bar, a stroked ring. It does that in its GPU
// process, so the page sees no long task, only frames that do not arrive. Measured in the flight
// (headless Chromium, D3D11; a trace of the GPU process names the paint each time):
//   the instruments' first frame                         270 ms
//   the dock's first repaint, 0.5 to 1.2 s in             50 ms
//   the quota bar's first sliver of fill, 2.9 s in       170 ms
//   the boss bar, when the guardian arrives              200 ms
//   the wormhole's gas, stream and tunnel, baked on
//   three canvases at the moment the guardian dies       100 ms and 270 ms
// So each of those is painted once behind the launch, while the Start button says Launching: the
// instruments over the hub at one hundredth opacity (`hud-priming` in instruments.css), in every
// state a flight puts them in, and the wormhole's three kinds of paint on a small canvas
// (wormhole.js). Everything is put back exactly as it was; nothing here touches the simulation or
// the 3D stage. The cost is paid once a page, at the first launch: about 1.5 s more of Launching
// in the gate's browser (3.0 s from the press to play before, 4.5 to 4.8 s after).
import {primeWormholeArt} from './wormhole.js';

const frame=()=>new Promise(done=>{
 // A page that is not being drawn gets no animation frames: never wait on one alone.
 const late=setTimeout(done,80);
 requestAnimationFrame(()=>{clearTimeout(late);done();});
});
// The plain quota bar, empty and then with its first sliver of fill (the first kill of a flight
// repaints that one bar in place), then the boss bar's states (flight-v13.css), then the route window.
const MOODS=[null,null,'inbound','armoured','open','stagger','guarded','cloaked',null];
const pick=(list,step)=>list[step%list.length];
let primed=false;
/** Paint the flight's first-use pictures once. Runs once a page; resolves when the page is as it was. */
export async function primeFlight(doc=globalThis.document){
 if(primed||!doc?.body||doc.hidden)return;
 primed=true;
 // A frame first, so the Start button is seen to say Launching before anything here waits on the GPU.
 await frame();
 try{await primeWormholeArt(frame);}catch{/* first painted at the route window instead */}
 const $=id=>doc.getElementById(id),body=doc.body;
 const hud=$('hud'),dock=$('dock'),quota=$('hud-quota'),fill=$('hud-quota-fill'),toasts=$('hud-toasts');
 if(!hud||!dock||!quota||!fill||!toasts||body.classList.contains('playing'))return;
 const undo=[];
 const show=(el,on=true)=>{if(!el||el.hidden===!on)return;const was=el.hidden;el.hidden=!on;undo.push(()=>{el.hidden=was;});};
 const flag=(el,name,on=true)=>{if(!el)return;const was=el.classList.contains(name);if(was===on)return;el.classList.toggle(name,on);undo.push(()=>{el.classList.toggle(name,was);});};
 const data=(el,key,value)=>{
  if(!el)return;
  const had=key in el.dataset,was=el.dataset[key];
  if(value===null)delete el.dataset[key];else el.dataset[key]=value;
  undo.push(()=>{if(had)el.dataset[key]=was;else delete el.dataset[key];});
 };
 const prop=(el,name,value)=>{if(!el)return;const was=el.style.getPropertyValue(name);el.style.setProperty(name,value);undo.push(()=>{if(was)el.style.setProperty(name,was);else el.style.removeProperty(name);});};
 // Leaves only: an element with children keeps them.
 const text=(el,value)=>{if(!el||el.firstElementChild)return;const was=el.textContent;el.textContent=value;undo.push(()=>{el.textContent=was;});};
 const attr=(el,name,value)=>{if(!el)return;const was=el.getAttribute(name);el.setAttribute(name,value);undo.push(()=>{if(was===null)el.removeAttribute(name);else el.setAttribute(name,was);});};
 const add=(parent,el)=>{parent.append(el);undo.push(()=>{el.remove();});return el;};
 const make=(tag,name,...kids)=>{const el=doc.createElement(tag);el.className=name;el.append(...kids);return el;};
 try{
  flag(body,'hud-priming');
  show(hud);show(dock);
  const charger=$('charger'),immune=$('immune'),warp=$('warp'),extract=$('hud-extract'),banner=$('hud-banner');
  const timer=$('hud-timer'),armor=$('hud-armor-fill'),ammo=$('hud-ammo-fill'),vignette=$('hud-vignette');
  const fire=$('fireButton'),leave=$('extractButton');
  // The name plate and the tip are made by the first flight (flight-v13-hud.js): stand-ins until then.
  const plate=doc.querySelector('.boss-plate')||add(body,make('div','boss-plate',make('small',''),make('b','')));
  const tip=doc.querySelector('.flight-tip')||add(body,make('p','flight-tip'));
  // Nothing painted here is said: the instruments, the toasts (a live region) and the tip (a
  // status) are out of the accessibility tree until they are as they were.
  for(const el of [hud,dock,toasts,banner,extract,plate,tip])attr(el,'aria-hidden','true');
  attr(toasts,'aria-live','off');
  const toast=add(toasts,make('div','hud-toast',make('b',''),make('span','')));
  prop(toast,'--c','#ffbc7b');
  const chip=add($('hud-effects')||hud,make('div','hud-chip',make('span',''),make('i','')));
  prop(chip,'--c','#8fefff');
  for(let step=0;step<MOODS.length;step++){
   const mark=undo.length,mood=MOODS[step];
   data(quota,'mode',mood?'boss':step<2?'quota':'route');data(quota,'boss',mood);data(quota,'rage',step===3||step===6?'1':null);
   // A bar narrower than its own rounded ends (it eases up from nothing at the first kill) is drawn
   // through its track's rounded clip, which a wider bar never needs: that is a paint of its own.
   prop(fill,'width',['0%','.6px','100%','67%','34%','.6px','50%','8%','100%'][step]);
   text($('hud-stage-name'),['Asteroid Run · 0/40','Asteroid Run · 1/40','Sentinel inbound · 4s','Armoured · wait for the core','Core exposed · 0123456789','Staggered','Void shield','Cloaked','Route window · 12s'][step]);
   text($('hud-score'),['0','150','2,340','18,765','90,112','4,608','7','33,333','150'][step]);
   show(plate,step===2||step===3);data(plate,'major',step===3?'1':null);
   text(plate.querySelector('small'),step===3?'Boss':'Guardian');text(plate.querySelector('b'),'Relay Sentinel');
   show(tip,step===4);text(tip,'Auto shield: a stored charge fires by itself at half hull. 20 s recharge.');
   show(charger);data(charger,'state',['ready','cooling','up'][step%3]);prop(charger,'--ready',['1.000','0.350','1.000'][step%3]);
   text(charger,'Shield ×2'+(step%3===1?' · 13s':''));
   show(immune,step%2===1);show(warp,step%2===1);text(immune,'Aegis ×1');text(warp,'Warp ×1');
   show(extract,step===2||step===5);prop(extract,'--k',step===2?'0.3':'0.8');
   show(banner,step===0||step===4);data(banner,'tone',step===4?'boss':step===0?'':'win');
   text(banner?.querySelector('.kicker'),'Stage 4');text(banner?.querySelector('h2'),'Relay Sentinel');
   text(toast.firstChild,pick(['Spread','Shield up','Phase 2','Laser','Auto shield','Missiles','Warp'],step));text(toast.lastChild,step%2?'Level 2':'2 hits · 12 s');
   flag(toast,'out',step===8);
   text(chip.firstChild,pick(['12s','×2','●●○','−20%','3s','●','9s'],step));prop(chip.lastChild,'--k',String(pick([1,.6,.3,.1,.8,.5,.2],step)));flag(chip,'ending',step===5);
   prop(armor,'width',pick(['100%','64%','30%','.6px','100%','50%','75%'],step));data(armor,'level',pick(['ok','mid','low','low','ok','mid','ok'],step));
   prop(ammo,'width',pick(['100%','99%','10%','0%','.6px','60%','90%'],step));data(ammo,'level',step===2||step===3?'low':'ok');
   text($('hud-seconds'),String(80-step*9));text($('hud-armor'),pick(['20/20','13/20','6/20'],step));text($('hud-ammo'),String(500-step*37));
   prop(timer,'--k',String(pick([.5333,.5267,.5,.09,.6,.4,.2],step)));flag(timer,'low',step===3);flag(timer,'dilated',step===4);
   flag(body,'hud-danger',step===3||step===4);flag(vignette,'hit',step===3);
   // The dock: the ammunition gauge on the trigger is one flat colour until the first shot, then a
   // two-colour bar (that first shot was the 170 ms frame); the trigger held; each weapon's face;
   // the extraction button armed and held.
   prop(fire,'--ammo',pick(['1','0.9989','0.62','0.15','0','0.8'],step));flag(fire,'is-firing',step%2===1);
   data(fire,'weapon',pick(['blaster','blaster','spread','laser','plasma'],step));
   text($('fire-weapon'),pick(['Blaster','Blaster','Spread','Laser','Plasma'],step));text($('fire-pips'),pick(['','','●○○','●●○','●●●'],step));
   flag(leave,'is-armed',step===4||step===5);flag(leave,'is-holding',step===5);prop(leave,'--hold',step===5?'0.6':'0');
   if(leave&&'disabled' in leave){const was=leave.disabled;leave.disabled=step%3===0;undo.push(()=>{leave.disabled=was;});}
   // Twice: as a change to what is on the page, then after a blank frame, on new tiles. The
   // rasteriser's program for a repaired tile is not its program for a new one.
   await frame();
   flag(body,'hud-blank');await frame();
   flag(body,'hud-blank',false);await frame();
   while(undo.length>mark)undo.pop()();
  }
 }finally{
  while(undo.length)undo.pop()();
  body.classList.remove('hud-priming','hud-blank');
  // Two frames for the browser to finish what was asked of it before the launch goes on.
  await frame();await frame();
 }
}
