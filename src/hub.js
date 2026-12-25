// The station hub's interface: the nameplate, the chips, the first-flight steps and the
// first-launch briefing. Presentation only. Ships, rolls, pledges and launches are still
// decided by the code that always decided them (shipSelector.js, faction.js, intro.js);
// this file reads their state and presses their buttons.
import {hubFacts,refreshAccount} from './shipSelector.js';
import {hubStage} from './hub-scene.js';
import {icon} from './ui-kit/icons.js';
import {setValue,hydrate} from './ui-kit/kit.js';
import {PILOTS,storedPilot,storePilot} from './pilots.js';
import {LOADOUT,KIT_LINE,paintPilot,paintSwatch} from './loadout-row.js';
import {hullClass,hullPart,RARITY_KIT} from './ship-names.js';
import {pledgeTo} from './faction.js';
import {records,settings,onSettings,touchPrimary} from './settings.js';
import {bindDebrief} from './debrief.js';
import './field-guide.js';
import './universe-return.js';

const $=id=>document.getElementById(id);
const hub=$('startScreen');
const store={
 get(key){try{return localStorage.getItem(key);}catch{return null;}},
 set(key,value){try{localStorage.setItem(key,value);}catch{}}
};
const FIRST_KEY='abyss.hub.first.v1',BRIEFED_KEY='abyss.hub.briefed.v1',SIDE_KEY='abyss.hub.faction.v1';
const SIDES=['concord','dominion'];
const storedSide=()=>{const id=store.get(SIDE_KEY);return SIDES.includes(id)?id:null;};

// Icons are drawn from the kit's set; the markup only names them.
for(const node of document.querySelectorAll('[data-icon]')){
 try{node.outerHTML=icon(node.dataset.icon,{size:Number(node.dataset.iconSize)||24});}catch{node.remove();}
}
hydrate(document);

// ── Motion: follows the system unless Settings says otherwise ──
function applyMotion(){
 const mode=settings.motion;
 document.documentElement.classList.toggle('ak-reduce-motion',mode==='reduce');
 document.documentElement.classList.toggle('ak-allow-motion',mode==='full');
 hubStage.setCalm(mode==='reduce'?true:mode==='full'?false:null);
}
applyMotion();
onSettings(applyMotion);

// ── The nameplate and the chips ──
const strip=$('faction-strip'),factionChip=$('faction-open'),sideChip=$('hub-faction'),shipChip=$('choose-ship');
if(shipChip)shipChip.querySelector('i').innerHTML=icon('hangar',{size:22});
function paint(){
 if(!hub)return;
 const f=hubFacts(),ship=f.ship;
 hub.dataset.account=f.mode;hub.dataset.ship=f.state;
 hub.dataset.status=$('ship-account-status')?.textContent.trim()==='Sign in to save progress.'?'prompt':'news';
 const kit=ship?RARITY_KIT[ship.color]:null;
 if(kit)hub.style.setProperty('--hub-rarity','var(--ak-rarity-'+kit+')');else hub.style.removeProperty('--hub-rarity');
 $('hub-ship-name').textContent=ship?hullClass(ship):f.loaded?'No ship yet':'Opening the hangar';
 const mark=$('hub-ship-rarity');
 mark.className='ak-rarity-mark'+(kit?' ak-rarity--'+kit:'');
 mark.innerHTML=kit?icon('rarity-'+kit,{size:14}):'';
 if(ship)mark.append(ship.rarity);
 $('hub-ship-sub').textContent=!ship?(f.loaded?'Roll for your first hull.':''):
  [hullPart(ship),'Ammo '+f.ammo,f.state==='pending'?'Rolled · confirm to keep it':f.state==='wreck'?'Destroyed':''].filter(Boolean).join(' · ');
 if(ship){
  // Bars are a share of the best hull in the catalogue at the same level and gear.
  setValue($('hub-armor'),f.armor/f.bestArmor);
  $('hub-armor-value').textContent=f.armor<f.maxArmor?f.armor+'/'+f.maxArmor:String(f.maxArmor);
  setValue($('hub-attack'),f.attack/f.bestAttack);
  $('hub-attack-value').textContent=String(f.attack);
 }
 // The faction chip belongs to members whose server has factions on.
 if(factionChip&&strip){factionChip.hidden=strip.hidden;factionChip.dataset.faction=strip.dataset.faction||'none';}
 // A guest may fly under a side's colours when the server tells guests about factions.
 const guestSides=f.mode==='guest'&&!!f.factions;
 if(sideChip){
  sideChip.hidden=!guestSides;
  const side=guestSides?storedSide():null,row=side&&f.factions.find(x=>x.id===side);
  sideChip.dataset.faction=side||'none';
  sideChip.querySelector('b').textContent=row?row.name:'Choose side';
  sideChip.querySelector('i').innerHTML=icon(side||'concord',{size:22});
 }
 hubStage.setFaction(f.mode==='member'?f.faction:guestSides?storedSide():null);
 firstFlight(f);
 offerPledge(f);
}
if(strip)new MutationObserver(paint).observe(strip,{attributes:true,attributeFilter:['hidden','data-faction']});
{const line=$('ship-account-status');if(line)new MutationObserver(paint).observe(line,{childList:true,characterData:true,subtree:true});}
hubStage.setPilot(storedPilot());
// The flight report is laid over this bay and reads the hangar's figures (debrief.js).
bindDebrief({stage:hubStage,facts:hubFacts,refresh:refreshAccount});

// ── The news line: at the foot of the open bay. In a first-flight step the open area is the
// step's view, which only layout knows, so its place is measured and handed to hub.css. ──
const newsLine=$('hangar-notice'),stepView=$('step-view');
function placeNotice(){
 if(!newsLine?.style?.setProperty)return;
 if(newsLine.hidden||!hub.dataset.step||!stepView?.getClientRects().length){
  for(const name of ['--notice-top','--notice-left','--notice-max'])newsLine.style.removeProperty(name);
  return;
 }
 const view=stepView.getBoundingClientRect(),box=hub.getBoundingClientRect();
 newsLine.style.setProperty('--notice-max',Math.max(120,Math.round(view.width-16))+'px');
 newsLine.style.setProperty('--notice-left',Math.round(view.left+view.width/2-box.left)+'px');
 newsLine.style.setProperty('--notice-top',Math.round(Math.max(view.top,view.bottom-newsLine.offsetHeight-8)-box.top)+'px');
}
if(newsLine&&typeof MutationObserver==='function'){
 new MutationObserver(placeNotice).observe(newsLine,{attributes:true,attributeFilter:['hidden'],childList:true,characterData:true,subtree:true});
 addEventListener('resize',()=>requestAnimationFrame(placeNotice));
}

// ── Steps: one decision a screen, in the bay ──
const stepEl=$('hub-step'),stepBody=$('step-body'),confirm=$('step-confirm'),back=$('step-back');
let flow=null;
function show(kind){
 if(!flow)return;
 hub.dataset.step=kind;stepEl.hidden=false;
 const count=flow.steps.length>1?'Step '+(flow.index+1)+' of '+flow.steps.length:flow.first?'First flight':'';
 $('step-count').textContent=count;$('step-count').hidden=!count;
 back.hidden=!flow.single&&flow.index===0;
 back.textContent=flow.single?'Cancel':'Back';
 STEPS[kind]();
 hubStage.setView(kind==='ship'?'hub':kind);
 dispatchEvent(new Event('resize'));
 (stepBody.querySelector('[aria-pressed="true"]')||confirm).focus({preventScroll:true});
}
function open(steps,{single=false,first=false}={}){
 if(flow||!stepEl||!steps.length)return;
 flow={steps,index:0,single,first,returnTo:document.activeElement};
 show(steps[0]);
}
function close(){
 if(!flow)return;
 const target=flow.returnTo;flow=null;
 delete hub.dataset.step;stepEl.hidden=true;stepBody.replaceChildren();
 hubStage.setView('hub');hubStage.setPilot(storedPilot());
 dispatchEvent(new Event('resize'));
 paint();
 (target?.isConnected&&!target.hidden?target:$('startButton'))?.focus?.({preventScroll:true});
}
function next(){
 if(!flow)return;
 if(flow.index+1>=flow.steps.length){if(flow.first)store.set(FIRST_KEY,'done');close();return;}
 flow.index++;show(flow.steps[flow.index]);
}
back?.addEventListener('click',()=>{
 if(!flow)return;
 if(flow.single||flow.index===0){close();return;}
 flow.index--;show(flow.steps[flow.index]);
});
function head(title,lead){$('step-title').textContent=title;$('step-lead').textContent=lead;}
function option({title,line,pressed}){
 const button=document.createElement('button');button.type='button';button.className='hub-option';
 button.setAttribute('aria-pressed',String(pressed));
 const mark=document.createElement('i'),name=document.createElement('b'),small=document.createElement('small');
 mark.setAttribute('aria-hidden','true');name.textContent=title;small.textContent=line;
 button.append(mark,name,small);return button;
}
function choose(list,button){for(const b of list.children)b.setAttribute('aria-pressed',String(b===button));}
const STEPS={
 pilot(){
  head('Choose your pilot','Your pilot fights on the planet surface after each boss. The suit decides health, speed and strike power.');
  let picked=storedPilot();
  const list=document.createElement('div');list.className='hub-options';
  const detail=document.createElement('p');detail.className='hub-step__detail';detail.setAttribute('aria-live','polite');
  const select=(pilot,button)=>{
   picked=pilot;choose(list,button);detail.textContent=pilot.summary;
   confirm.textContent='Confirm '+pilot.name;hubStage.setPilot(pilot);
  };
  for(const pilot of PILOTS){
   const button=option({title:pilot.name,line:KIT_LINE[pilot.id]||LOADOUT[pilot.loadout],pressed:pilot.id===picked.id});
   paintSwatch(button.querySelector('i'),pilot);
   button.onclick=()=>select(pilot,button);
   list.append(button);
   if(pilot.id===picked.id)select(pilot,button);
  }
  stepBody.replaceChildren(list,detail);
  confirm.disabled=false;
  confirm.onclick=()=>{storePilot(picked.id);paintPilot();hubStage.setPilot(picked);next();};
 },
 faction(){
  const f=hubFacts(),member=f.mode==='member',sides=f.factions||[];
  head('Choose your faction',member?
   'Two powers fight over the Abyss. Your side sets your colours and which side your boss crystals feed. A pledge is permanent.':
   "Guests fly under a faction's colours. Faction XP needs an account.");
  let picked=sides.find(x=>x.id===storedSide())||null;
  const list=document.createElement('div');list.className='hub-options';
  const detail=document.createElement('p');detail.className='hub-step__detail';detail.setAttribute('aria-live','polite');
  detail.textContent='Pick a side to hear its creed.';
  const select=(side,button)=>{
   picked=side;choose(list,button);detail.textContent=side.creed||'';
   confirm.disabled=false;confirm.textContent='Fly for '+side.name;
   hubStage.setFaction(side.id,{choosing:true});
  };
  confirm.disabled=true;confirm.textContent='Choose a side';
  for(const side of sides){
   const button=option({title:side.name,line:side.id==='concord'?'Teal and silver':'Magenta and gold',pressed:false});
   button.dataset.faction=side.id;button.querySelector('i').innerHTML=icon(side.id,{size:26});
   button.onclick=()=>select(side,button);
   list.append(button);
   if(picked?.id===side.id)select(side,button);
  }
  if(!picked)hubStage.setFaction(null,{choosing:true});
  stepBody.replaceChildren(list,detail);
  // Colours only. A member's permanent pledge keeps its own confirm, offered once they hold a ship.
  confirm.onclick=()=>{if(!picked)return;store.set(SIDE_KEY,picked.id);if(member)store.set(SIDE_KEY+'.offer','1');next();};
 },
 ship(){
  const f=hubFacts();
  head('Roll your first ship','One free roll decides your first hull. Every hull flies the whole campaign; rarer hulls carry more armor and ammo.');
  const note=document.createElement('p');note.className='hub-step__detail';
  note.textContent=f.mode==='guest'?'A guest pilot has three rolls and keeps the last one.':'You keep every hull you roll, up to three of each rarity.';
  stepBody.replaceChildren(note);
  shipStep(f);
 }
};
// The roll itself is the hangar's own button; this step only presses it.
let watch=0;
function shipStep(f){
 const spin=$('spin-button'),claim=$('claim-button');
 if(f.state==='pending'){
  confirm.disabled=false;confirm.textContent='Use this ship';
  confirm.onclick=()=>claim.click();
 }else if(f.busy||document.body.classList.contains('revealing-hull')){
  confirm.disabled=true;confirm.textContent='Rolling…';
 }else if(spin.disabled||spin.hidden){
  // No roll is on offer (the server is away, or the rolls are spent): never strand the player here.
  confirm.disabled=false;confirm.textContent='Continue to the hangar';
  confirm.onclick=()=>next();
 }else{
  confirm.disabled=false;confirm.textContent='Roll';
  confirm.onclick=()=>{
   confirm.disabled=true;confirm.textContent='Rolling…';spin.click();
   // A roll that fails says so on the status line and changes nothing else: look again.
   clearInterval(watch);
   watch=setInterval(()=>{
    if(!flow||flow.steps[flow.index]!=='ship'){clearInterval(watch);return;}
    firstFlight(hubFacts());
   },700);
  };
 }
}
// A new player is taken through faction (where the server offers one), pilot and ship, in that
// order. Anyone who already has a ship has been here before.
function firstFlight(f){
 if(!f.loaded||f.mode==='loading')return;
 if(flow){
  if(flow.steps[flow.index]!=='ship')return;
  if(f.ship&&f.state!=='pending')next();else shipStep(f);
  return;
 }
 if(f.ship){store.set(FIRST_KEY,'done');return;}
 if(store.get(FIRST_KEY)==='done'||f.state!=='none')return;
 if(document.body.matches('.playing,.planet-active,.revealing-hull')||document.querySelector('dialog[open]'))return;
 const sides=f.factions&&!f.faction&&(f.mode==='member'||!storedSide());
 open([...(sides?['faction']:[]),'pilot','ship'],{first:true});
}
// The side picked during the first flight is offered as the pledge, once, with the same
// permanent-choice confirm as the faction sheet. Nothing is pledged for the player.
function offerPledge(f){
 if(flow||f.mode!=='member'||f.faction||!f.ship||f.state==='pending'||store.get(SIDE_KEY+'.offer')!=='1')return;
 if(document.querySelector('dialog[open]')||document.body.matches('.playing,.revealing-hull'))return;
 // Never over the flight report: the offer waits for the hangar.
 if(document.getElementById('flightReport')?.hidden===false)return;
 const side=storedSide();
 if(side&&pledgeTo(side))store.set(SIDE_KEY+'.offer','0');
}
$('choose-pilot')?.addEventListener('click',()=>open(['pilot'],{single:true}));
sideChip?.addEventListener('click',()=>open(['faction'],{single:true}));
stepEl?.addEventListener('keydown',e=>{if(e.key==='Escape'&&flow?.single){e.preventDefault();close();}});

// ── The first launch: three cards, once, skippable ──
const briefing=$('briefing'),launch=$('startButton');
const CARDS=()=>{
 const member=hubFacts().mode==='member';
 return [
  ['blaster','Fly and fire',touchPrimary?'Drag anywhere: your ship rides just above your finger. Hold Fire to shoot.':
   'Steer with the arrow keys, WASD or a drag. Hold Space, Fire or the mouse to shoot.'],
  ['shards','Loot, then extract','Collect shards. With enough of them, hold Extract and survive the warp to bank your haul.'],
  ['hull','If the hull goes down',member?'You lose unbanked shards and the hull is disabled. Repair it at the station or fly a free loaner.':
   'Guests can retry with their last ship. Sign in to keep banked progress.']
 ];
};
let passing=false;
if(briefing&&launch){
 let cards=[],at=0;
 const draw=()=>{
  const [art,title,text]=cards[at];
  $('briefing-count').textContent='First flight · '+(at+1)+' of '+cards.length;
  $('briefing-heading').textContent=title;$('briefing-text').textContent=text;
  $('briefing-art').innerHTML=icon(art,{size:52});
  $('briefing-next').textContent=at===cards.length-1?'Launch':'Next';
 };
 const go=()=>{
  store.set(BRIEFED_KEY,'1');
  if(briefing.open)briefing.close();
  passing=true;try{launch.click();}finally{passing=false;}
 };
 launch.addEventListener('click',event=>{
  if(passing||launch.disabled||store.get(BRIEFED_KEY)==='1')return;
  // Anyone who has flown, or holds a checkpoint, has seen the game.
  if(records().flights>0||launch.dataset.checkpoint){store.set(BRIEFED_KEY,'1');return;}
  if(!hubFacts().ship)return;
  event.stopImmediatePropagation();event.preventDefault();
  cards=CARDS();at=0;draw();
  briefing.showModal();
  $('briefing-next').focus({preventScroll:true});
 },true);
 $('briefing-next').addEventListener('click',()=>{if(at<cards.length-1){at++;draw();}else go();});
 $('briefing-skip').addEventListener('click',go);
}

// ── Keys (J-4). Tab walks the hub in reading order as it always did; the arrows go to the nearest
// control in that direction on the screen, so the left dock, the bay and the right dock are one
// step apart on a desktop. On the ship itself left and right turn it (hangar3d.js), so the arrows
// pass over it sideways; Tab, or up and down, reach it.
const CONTROLS='button,a[href],select,input,[role="button"]';
export function nearest(from,boxes,key){
 const cx=from.left+from.width/2,cy=from.top+from.height/2,side=key==='ArrowLeft'||key==='ArrowRight',sign=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
 let best=-1,score=Infinity;
 boxes.forEach((b,i)=>{
  const dx=b.left+b.width/2-cx,dy=b.top+b.height/2-cy,along=(side?dx:dy)*sign,across=Math.abs(side?dy:dx);
  // Ahead means ahead: past this control's own edge, and more ahead than aside by a wide margin.
  const edge=side?(sign>0?b.left-from.left:from.left+from.width-b.left-b.width):(sign>0?b.top-from.top:from.top+from.height-b.top-b.height);
  if(along<=1||edge<=0)return;
  const overlap=side?Math.min(b.top+b.height,from.top+from.height)-Math.max(b.top,from.top):Math.min(b.left+b.width,from.left+from.width)-Math.max(b.left,from.left);
  const cost=along+across*(overlap>0?.35:2.2);
  if(cost<score){score=cost;best=i;}
 });
 return best;
}
document.addEventListener('keydown',e=>{
 if(!/^Arrow(Left|Right|Up|Down)$/.test(e.key)||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 if(!hub?.getClientRects().length||hub.inert||document.querySelector('dialog[open]')||document.body.classList.contains('playing'))return;
 const at=document.activeElement,side=e.key==='ArrowLeft'||e.key==='ArrowRight';
 if(at&&(/^(SELECT|TEXTAREA)$/.test(at.tagName)||at.tagName==='INPUT'&&!/^(button|checkbox|radio)$/.test(at.type)))return;
 const list=[$('universe-return'),...hub.querySelectorAll(CONTROLS)].filter(el=>el&&!el.disabled&&el.tabIndex>=0&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible'&&!(side&&el.id==='slot'));
 if(!list.length||at?.id==='slot'&&side)return;
 e.preventDefault();
 const here=list.includes(at)||at?.id==='slot'?at:null;
 // Nothing held yet: the arrows start at the thing to do.
 const start=()=>list.find(el=>el.matches('.hub-launch,#step-confirm,.hub-roll'))||list[0];
 const i=here?nearest(here.getBoundingClientRect(),list.map(el=>el.getBoundingClientRect()),e.key):-1;
 const to=here?list[i]:start();
 if(to){to.focus({preventScroll:true,focusVisible:true});to.scrollIntoView?.({block:'nearest',inline:'nearest'});}
});

document.addEventListener('abyss:hub',paint);
paint();
