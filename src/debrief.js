// The debrief's staging: the report practice-run.js has already built is shown in beats (the
// headline, the run, the haul, progress, the grade) that a tap skips, over the hub's own bay with
// the ship that flew on the pad. Presentation only. It reads the hangar's figures through what
// hub.js hands it (bindDebrief) and decides nothing; with motion reduced there are no beats, no
// count-up and no flips, and everything is on screen at once.
const TEST=import.meta.env?.MODE==='test';
let deps={stage:null,facts:null,refresh:null};
// hub.js supplies the bay (hub-scene.js), the hangar's read-only facts and its account refresh.
export function bindDebrief(next){deps={...deps,...next};}
let live=null;
const clamp01=v=>Math.max(0,Math.min(1,Number(v)||0));
const fmt=n=>Number(n||0).toLocaleString();
function calm(){
 const root=document.documentElement.classList;
 if(root.contains('ak-reduce-motion'))return true;
 return !root.contains('ak-allow-motion')&&!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export const RETURN_MS=300;
let returning=0;
export function endDebrief(){
 const s=live;live=null;
 if(!s)return;
 s.stop();
 try{deps.stage?.setDebrief?.(null);}catch{}
 // Back in the hub from a report (A-5): the hub's interface arrives in 300 ms over the bay the
 // report was already showing. hub.css draws it; with motion reduced it does nothing.
 const hub=document.getElementById?.('startScreen');
 if(hub?.classList){
  hub.classList.add('hub-returning');clearTimeout(returning);
  returning=setTimeout(()=>hub.classList.remove('hub-returning'),RETURN_MS+40);
 }
}

export function stageDebrief(host,card,{tone='neutral',member=false,wreck=false}={}){
 endDebrief();
 // A test double has no layout and no frames: the finished report is already there.
 if(typeof card?.querySelectorAll!=='function'||typeof requestAnimationFrame!=='function')return;
 const still=calm();
 const beats=[...card.querySelectorAll('[data-beat]')];
 const body=card.querySelector('.debrief__body'),bay=card.querySelector('.debrief__stage');
 const value=card.querySelector('.run-loot-value'),lootBox=card.querySelector('.run-loot');
 const total=Number(value?.dataset.count)||0,sign=value?.dataset.sign||'',final=value?.textContent||'';
 const timers=new Set();
 let raf=0,rest=false,progressIn=false;
 const later=(fn,ms)=>{const t=setTimeout(()=>{timers.delete(t);fn();},ms);timers.add(t);return t;};

 // ── The bay behind: the hub's scene, framed on the open part of this screen ──
 const frame=()=>{const r=bay.getBoundingClientRect();if(r.width>8&&r.height>8)deps.stage?.setFrame?.(r);};
 const sizes=typeof ResizeObserver==='function'?new ResizeObserver(frame):null;
 sizes?.observe(bay);
 addEventListener('resize',frame);
 try{deps.stage?.setDebrief?.({tone,wreck,lean:!still});}catch{}
 frame();

 // ── Progress: hull XP before and after the account is read again ──
 const hullNow=()=>{
  const f=deps.facts?.();
  return f?.mode==='member'&&f.hull&&f.ship?{...f.hull,key:f.ship.shipNum+'-'+f.ship.color}:null;
 };
 const xpRow=card.querySelector('[data-row="xp"]'),xpMeter=xpRow?.querySelector('.ak-meter');
 const ratio=h=>h.next>h.floor?clamp01((h.xp-h.floor)/(h.next-h.floor)):0;
 const setXp=v=>xpMeter?.style.setProperty('--ak-value',String(clamp01(v)));
 let before=member?hullNow():null,after=null,xpDrawn=false;
 function paintProgress(){
  if(!before||!after||!xpRow||(!progressIn&&!rest))return;
  const gained=Math.max(0,after.xp-before.xp),up=after.level>before.level;
  xpRow.hidden=false;
  xpRow.querySelector('.debrief-row__label').textContent='Hull XP · Level '+after.level;
  xpRow.querySelector('.debrief-row__value').textContent=gained?'+'+fmt(gained)+' XP':'No hull XP this flight';
  xpRow.querySelector('.debrief-row__note').textContent=(up?'Level up. ':'')+fmt(Math.max(0,after.next-after.xp))+' XP to level '+(after.level+1);
  if(up)xpRow.dataset.levelup='';
  // What a repair costs is the hangar's figure, shown only once it is known.
  const wear=card.querySelector('[data-row="repair"] .debrief-row__note');
  if(wear&&after.damage>0&&Number.isFinite(after.cost))wear.textContent='A repair costs '+fmt(after.cost)+' ◆ in the hangar.';
  // Skipped or still: the bar is simply where it ends. The level is still marked, because the
  // music reads that mark for its level-up stinger (music-flight.js) whichever way the beats went.
  if(rest||still){if(up)xpRow.classList.add('is-levelup');setXp(ratio(after));return;}
  if(xpDrawn)return;
  xpDrawn=true;
  setXp(up?ratio(before):Math.min(ratio(before),ratio(after)));
  later(()=>{
   if(!up){setXp(ratio(after));return;}
   // Fill to the top, burst, then start the next level's bar.
   setXp(1);
   later(()=>{xpRow.classList.add('is-levelup');xpMeter.classList.add('is-snap');setXp(0);later(()=>{xpMeter.classList.remove('is-snap');setXp(ratio(after));},80);},640);
  },140);
 }
 if(before&&deps.refresh){
  Promise.resolve().then(()=>deps.refresh()).catch(()=>{}).then(()=>{
   if(live!==state)return;
   const h=hullNow();after=h&&h.key===before.key?h:before;paintProgress();
  });
 }else after=before;

 // ── The haul: shards count up, with a few flying into the counter ──
 function count(ms){
  if(!value||!total||!ms)return;
  const from=performance.now();
  for(let i=0;i<Math.min(10,total);i++){
   const s=document.createElement('i');s.className='debrief__shard';s.setAttribute('aria-hidden','true');
   s.style.setProperty('--x',String(Math.round((i%2?1:-1)*(24+((i*37)%90))))+'px');s.style.setProperty('--d',String(i*Math.round(ms/14))+'ms');
   lootBox.append(s);
  }
  const tick=now=>{
   if(rest)return;
   const k=Math.min(1,(now-from)/ms),e=1-Math.pow(1-k,3);
   value.textContent=k<1?sign+Math.round(total*e).toLocaleString():final;
   if(k<1)raf=requestAnimationFrame(tick);
  };
  value.textContent=sign+'0';
  raf=requestAnimationFrame(tick);
 }

 function show(beat){
  beat.classList.add('is-in');card.dataset.at=beat.dataset.beat;
  if(beat.dataset.beat==='haul')count(countMs);
  if(beat.dataset.beat==='progress'){progressIn=true;paintProgress();}
  // Keep the newest beat in view inside the panel; the page itself never scrolls.
  if(body?.contains(beat)){
   const top=beat.offsetTop,target=Math.max(0,Math.min(top,top+beat.offsetHeight-body.clientHeight+12));
   if(target>body.scrollTop)body.scrollTo({top:target,behavior:'smooth'});
  }
 }
 function finish(skipped){
  if(rest)return;
  rest=true;
  for(const t of timers)clearTimeout(t);timers.clear();cancelAnimationFrame(raf);
  if(value)value.textContent=final;
  for(const s of card.querySelectorAll('.debrief__shard'))s.remove();
  for(const beat of beats)beat.classList.add('is-in');
  delete card.dataset.beats;delete card.dataset.at;card.dataset.rest='';
  progressIn=true;paintProgress();
  if(skipped&&body)body.scrollTop=0;
  try{deps.stage?.setDebrief?.({tone,wreck,lean:false});}catch{}
 }
 const onClick=e=>{if(!e.target.closest?.('button,a,code'))finish(true);};
 const onKey=e=>{if(e.key==='Escape')finish(true);};
 card.addEventListener('click',onClick);
 document.addEventListener('keydown',onKey);

 const state=live={stop(){
  rest=true;for(const t of timers)clearTimeout(t);timers.clear();cancelAnimationFrame(raf);
  sizes?.disconnect();removeEventListener('resize',frame);
  card.removeEventListener('click',onClick);document.removeEventListener('keydown',onKey);
 }};

 const cards=card.querySelectorAll('.debrief-card').length,countMs=total?Math.min(1400,520+total*14):0;
 if(still){finish(false);return;}
 // Beats: each waits for the one before it to land.
 const gap={head:0,run:850,haul:1050,progress:Math.max(countMs,cards*170+320)+420,grade:900};
 const hold=TEST?globalThis.__debriefHold:undefined;
 card.dataset.beats='';
 let at=0,stopped=false;
 for(const beat of beats){
  if(stopped)break;
  at+=gap[beat.dataset.beat]??700;
  if(at)later(()=>show(beat),at);else show(beat);
  // A test build can stop the build-up on a named beat to photograph it.
  if(hold===beat.dataset.beat)stopped=true;
 }
 if(!stopped)later(()=>finish(false),at+1000);
}
