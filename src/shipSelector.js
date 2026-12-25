import {revealHull,cardImage,prepareReveal} from './ship-reveal.js';
import {prepareSoundEffects} from './audio.js';
import {askPilot} from './pilot-dialog.js';
import {encounterAt,RULES_VERSION,PERKS,MODULES,buildStats,stageAt,BOSSES} from './abyss-simulation.js';
import {shipLoadout} from './abyss-loadout.js';
import {paintFaction,hideFaction} from './faction.js';
import {hullName} from './ship-names.js';
export let selectedShip = null;
export let claimedShip = null;

const spinButton = document.getElementById('spin-button');
const claimButton = document.getElementById('claim-button');
const startButton = document.getElementById('startButton');
const slot = document.getElementById('slot');
const result = document.getElementById('result');
// The account row always says who is signed in. Anything else said to a signed-in pilot is a
// notice that floats over the deck and fades, so the page never jumps under a thumb.
const nameLine=document.getElementById('ship-account-status'),noticeLine=document.getElementById('hangar-notice');
let noticeTimer=0;
const accountStatus={
 get textContent(){return nameLine.textContent;},
 set textContent(value){
  const text=String(value??'');
  if(!noticeLine?.classList||!signedIn||!displayName||text===displayName||text.startsWith(displayName+' · ')){
   nameLine.textContent=text;
   if(noticeLine?.classList){noticeLine.textContent='';noticeLine.hidden=true;}
   return;
  }
  nameLine.textContent=displayName;
  noticeLine.textContent=text;noticeLine.hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{noticeLine.hidden=true;},Math.min(14000,4500+text.length*45));
 }
};
const login=document.getElementById('ship-login');
const logout=document.getElementById('ship-logout');
let guest=false,guestShip=null;
export const getGuestShip=()=>guest&&!signedIn?guestShip:null;
// The hub reads one description of the account and the ship in hand (hubFacts) and is told when it
// may have changed. Presentation only: nothing below is sent anywhere or decides an outcome.
let factionBoard=null,factionMine=null,profileLoaded=false;
const tell=()=>{try{document.dispatchEvent?.(new Event('abyss:hub'));}catch{}};
let encounters=false,signedIn=false,bank=0,warps=null,warpPrice=30,chargers=null,chargerPrice=15;
export const WARP_CAP=3;
const repairButton=document.getElementById('repair');
const progress=new Map();
const key=s=>s.shipNum+'-'+s.color;
// Hangar warp shop: banked shards buy instant extraction warps for the next flight.
// Shown only when signed in and the server reports warps.
const chargerButton=document.getElementById('buy-charger');
const warpShop=document.getElementById('warp-shop'),warpButton=document.getElementById('buy-warp');
export function warpOffer(owned,price,shards,busy=false){
 const full=owned>=WARP_CAP,short=shards<price;
 return {disabled:busy||full||short,owned:'Owned '+owned+'/'+WARP_CAP+' · ◆ '+shards.toLocaleString(),
  reason:full?'Warp bay full':short?'Need '+(price-shards)+' more ◆':''};
}
let workshop;
const upgrades={
 blaster:['Ship blaster','+18% base damage'],suit:['Field suit','+12 HP'],
 rifle:['Strike rifle','+2 strike damage'],pulse:['Pulse array','+8 damage · Faster cooldown']
};
function paintWorkshop(){
 const box=document.getElementById('workshop');
 if(!box)return;
 if(!workshop){box.hidden=true;return;}
 box.hidden=false;
 const title=document.createElement('h3');
 title.textContent='Upgrades · '+workshop.parts+' parts · '+bank+' ◆';
 box.replaceChildren(title);
 const help=document.createElement('p');
 help.textContent='Each recovered component supplies one part. Upgrades apply to all ships.';
 box.append(help);
 for(const {system,rank,price,parts} of workshop.offers){
  const [name,effect]=upgrades[system],btn=document.createElement('button');
  btn.type='button';btn.disabled=saving||rank>=5||bank<price||workshop.parts<parts;
  btn.innerHTML='<span>'+name+' · '+rank+'/5<small>'+effect+'</small></span><b>'+(rank>=5?'MAX':parts+' part'+(parts===1?'':'s')+' · '+price+' ◆')+'</b>';
  btn.onclick=async()=>{
   if(saving)return;
   const status=document.getElementById('warp-status');
   saving=true;paintWarp();
   try{
    const data=await shipAction('upgrade',{system,rank});
    workshop=data.workshop;bank=data.shards;status.textContent=name+' upgraded to rank '+(rank+1);
   }catch(e){status.textContent=e.message;}
   finally{saving=false;paintHull();}
  };
  box.append(btn);
 }
 if(workshop.flights){
  const log=document.createElement('p');log.textContent='Guest flights saved · '+workshop.flights+' · Best score '+workshop.best;box.append(log);
 }
}
function paintWarp(){
 if(!warpShop)return;
 warpShop.hidden=!signedIn||!Number.isSafeInteger(warps);
 if(warpShop.hidden)return;
 paintWorkshop();
 if(chargerButton){
  chargerButton.hidden=!Number.isSafeInteger(chargers);
  if(!chargerButton.hidden){
   document.getElementById('charger-price').textContent=String(chargerPrice);
   document.getElementById('charger-owned').textContent='Owned '+chargers+'/3';
   chargerButton.disabled=saving||chargers>=3||bank<chargerPrice;
   chargerButton.title=chargers>=3?'Shield bay full':bank<chargerPrice?'Need '+(chargerPrice-bank)+' more shards':'Block 2 hits for 12 seconds';
  }
 }
 const offer=warpOffer(warps,warpPrice,bank,saving);
 document.getElementById('warp-price').textContent=String(warpPrice);
 document.getElementById('warp-owned').textContent=offer.owned;
 warpButton.disabled=offer.disabled;warpButton.title=offer.reason;
 warpShop.dataset.full=String(warps>=WARP_CAP);
}
for(const [button,kind] of [[warpButton,'warp'],[chargerButton,'charger']])button?.addEventListener('click',async()=>{
 if(saving||button.disabled)return;
 const status=document.getElementById('warp-status');
 saving=true;status.textContent='';paintWarp();
 try{
  const data=await shipAction(kind);
  if(Number.isSafeInteger(data.chargers))chargers=data.chargers;
  if(Number.isSafeInteger(data.shards))bank=data.shards;
  if(Number.isSafeInteger(data.warps))warps=data.warps;
  status.textContent=kind==='charger'?'Shield ready · tap Shield or press Q in flight':'Warp loaded · it rides with your next flight';
 }catch(e){status.textContent=e.message||'Supply unavailable';}
 finally{saving=false;paintHull();paintWarp();}
});
function paintHull(){
 paintWarp();
 if(!claimedShip)return;
 const h=progress.get(key(claimedShip));
 const panel=document.getElementById('progression');
 panel.hidden=!h;
 if(panel.hidden)return;
 const base=shipLoadout(claimedShip.color);
 const gear=h.gear??0,stats=buildStats(claimedShip.color,h.level,gear);
 const maxArmor=base.armor+h.level-1+stats.armorBonus;
 const damage=h.disabled?maxArmor:h.damage||0;
 const armor=Math.max(0,maxArmor-damage);
 result.textContent='#'+claimedShip.shipNum+' · '+claimedShip.rarity+' · Hull '+armor+'/'+maxArmor+' · Ammo '+(base.ammo+25*(h.level-1));
 const floor=125*h.level*(h.level-1);
 const bar=document.getElementById('hull-xp');
 bar.max=h.next-floor;bar.value=h.xp-floor;
 document.getElementById('hull-progress').textContent='Level '+h.level;
 const shards=document.getElementById('bank');
 shards.textContent='◆ '+bank.toLocaleString();
 shards.setAttribute?.('aria-label',bank.toLocaleString()+' Sheet Shards');
 if(shards.dataset)shards.title='Sheet Shards';
 const station=document.getElementById('station');
 station.textContent='Inventory station · Supplies & SP';
 // The repair has its own button beside the hull bar, so the station is never the amber alert.
 if(station.dataset)station.dataset.state='ready';
 // Hull condition and its repair sit in the hangar itself, not behind the station.
 const hullBar=document.getElementById('hull-hp'),hullText=document.getElementById('hull-hp-text'),quick=document.getElementById('quick-repair');
 if(hullBar){hullBar.max=maxArmor;hullBar.value=armor;if(hullBar.dataset)hullBar.dataset.state=h.destroyed?'lost':!armor?'down':armor/maxArmor<=.5?'low':'ok';}
 if(hullText)hullText.textContent=h.destroyed?'Hull lost':'Hull '+armor+'/'+maxArmor;
 // A sound hull is already in the stat line above; the bar appears when there is something to repair.
 const condition=document.getElementById('hull-condition');
 if(condition)condition.hidden=!damage&&!h.destroyed;
 if(quick){
  quick.hidden=!damage||!!h.destroyed;
  quick.disabled=quick.hidden||bank<h.cost||saving;
  quick.textContent=bank<h.cost?'Repair · '+h.cost+' ◆ · need '+(h.cost-bank)+' more':'Repair hull · '+h.cost+' ◆';
 }
 const state=h.destroyed?'Destroyed':h.chrono?'Time dilation active':h.disabled?'Disabled':damage?'Damaged':'Ready';
 // The rarity and the hull number are on the nameplate; this chip only says what needs attention.
 const chip=document.getElementById('holo-chip');if(chip)chip.textContent=state==='Ready'?'':state;
 document.getElementById('condition').textContent='#'+claimedShip.shipNum+' · '+claimedShip.rarity+' · Lv '+h.level+' · '+bank.toLocaleString()+' ◆';
 document.getElementById('repair-info').textContent='Hull '+armor+'/'+maxArmor+' · '+(h.repairs||0)+' previous repairs. '+(damage?(bank<h.cost?'Need '+(h.cost-bank)+' more shards.':'Repair restores this hull only. Each repair increases its next price.'):'Hull fully restored.');
 repairButton.hidden=!damage;
 repairButton.disabled=!damage||bank<h.cost||saving;
 repairButton.textContent='Repair hull #'+claimedShip.shipNum+' · '+h.cost+' ◆';
 // A checkpoint at Stage 1 is the same flight as a new game, so it is offered as a plain launch.
 const resume=h.saved&&!h.disabled&&h.stage>1;
 startButton.textContent=h.disabled?'Fly free loaner':resume?'Continue expedition — Stage '+h.stage:'Launch — Stage 1';
 startButton.dataset.checkpoint=resume?String(h.stage):'';
 document.body.dataset.tier=claimedShip.color;
 const n=h.disabled?1:h.saved?h.stage:1,sector=stageAt(n);
 let next=encounters?Math.ceil(n/4)*4:n;
 if(!encounters)while(!stageAt(next).boss)next++;
 const roles={scout:'flanking scouts',rock:'asteroids',shooter:'ranged shooters',diver:'divers',interceptor:'interceptors',gunship:'gunships',drone:'drones'};
 const foes=[...new Set(sector.pool.map(item=>roles[item[2]]||item[2]))];
 const intel=document.getElementById('mission-intel');
 if(intel)intel.textContent=(h.disabled?'Loaner':h.saved?'Saved checkpoint':'No saved checkpoint')+' · Stage '+n+' · '+sector.name+'\nThreats · '+foes.join(', ')+(sector.hazard==='core'?(n===3?' · gravity well':' · moving black hole'):sector.hazard==='burn'?' · solar flare':'')+'\n'+(n===next?'Boss on this stage':'Next boss · Stage '+next)+' · '+(encounters?encounterAt(next,true):BOSSES[stageAt(next).boss]).name+(h.disabled&&h.saved?'\nRepair to resume stage '+h.stage+'.':'');
 if(encounters&&intel)intel.textContent+='\n'+encounterAt(n).name+' guards this stage. Repair disabled hulls with banked shards.';
 if(h.destroyed){
  result.textContent='Hull destroyed · Choose a ship or roll again';
  station.textContent='Inventory station · Supplies & SP';
  startButton.dataset.checkpoint='';
  document.getElementById('repair-info').textContent='This wreck cannot be repaired. Choose another ship or roll a free replacement'+(h.saved&&h.stage>1?': continue at Stage '+h.stage+' or start over at Stage 1.':'.');
  repairButton.hidden=repairButton.disabled=true;
  if(quick)quick.hidden=quick.disabled=true;
  if(intel)intel.textContent='Banked shards and your other ships are safe.';
 }
 paintSale();
 document.getElementById('installed').textContent=['Gear '+gear+'/'+MODULES.length,PERKS[claimedShip.color], 'Attack '+stats.attack, ...MODULES.slice(0,gear)].filter(Boolean).join(' · ');
 document.querySelector('.intro-stage').textContent=h.disabled?'Loaner · Stage 1':'Stage '+h.stage+' · Launch';
}
const fleet=document.getElementById('fleet'),dock=document.getElementById('repairDock');
// What a roll can produce, by the server's own rule: the rarity is drawn first,
// then one hull of that rarity the pilot does not own yet. Shown by the roll reel.
const FREE_ROLL={red:10,green:6,blue:3,orange:1,purple:1},BOOSTED_ROLL={red:4,green:4,blue:6,orange:4,purple:3};
function rollPool(weights,taken=[]){
 const pool=[];
 for(const r of rarities){
  const open=[1,2,3].map(shipNum=>findShip({shipNum,color:r.color})).filter(s=>s&&!taken.some(t=>t.shipNum===s.shipNum&&t.color===s.color));
  for(const ship of open)pool.push({ship,weight:weights[r.color]/open.length});
 }
 return pool;
}
// Plain words for why a paid roll is refused, with the server's short code for support.
const ROLL_WHY={'switch-off':'Boosted rolls are switched off on the server','sp-ledger-off':'SP earning is switched off on the server',
 'ledger-function-missing':'The SP ledger is missing its boosted-roll update','ledger-permission-denied':'The SP ledger has not granted boosted rolls to the game',
 'ledger-unreachable':'The SP ledger did not answer','conflicting-order':'The SP ledger holds a different order under this roll',
 'not-a-google-account':'This account type cannot spend SP','bad-receipt':'The SP ledger returned an unreadable receipt','ledger-rejected':'The SP ledger rejected the order'};
let rollReason='';
const rollWhy=()=>rollReason?(ROLL_WHY[rollReason]||'The SP ledger reported an error')+' ('+rollReason+').':'';
// A saved roll is never charged twice. Say whether the pilot can do anything about it.
const rollWaiting=()=>rerollsEnabled?'A boosted roll is waiting to finish. It will not be charged twice.':
 ('Your boosted roll is saved and will finish once the SP ledger is updated. It will not be charged twice. '+rollWhy()).trim();
// The ledger may only have been slow. Try a saved roll again by itself a few times before asking the pilot to.
const ROLL_RETRY=[5000,15000,45000];
let rollRetries=0,rollTimer=0;
function retryRollSoon(){
 clearTimeout(rollTimer);
 if(!respinRequest||!rerollsEnabled||rollRetries>=ROLL_RETRY.length||!['','ledger-unreachable','ledger-error'].includes(rollReason))return;
 rollTimer=setTimeout(()=>{
  // Only from a quiet hangar: never over a flight, a dialog or another save.
  if(!respinRequest||saving||document.body.classList.contains('playing')||document.querySelector('dialog[open]')){rollRetries++;retryRollSoon();return;}
  rollRetries++;void respinShip();
 },ROLL_RETRY[rollRetries]);
}
// No percentages on the way into a roll: the one Drop rates card is in the field guide.
const odds=()=>'Drop rates are in the field guide.';
// The weights the server draws with, for that card.
export const rollWeights=()=>({free:{...FREE_ROLL},boosted:{...BOOSTED_ROLL}});
function manageShip(){
 if(!claimedShip||saving||fleet.open)return;
 const roll=document.getElementById('fleet-roll');
 const note=document.getElementById('roll-odds');
 if(note){
  // A disabled button's title is inaccessible on touch screens.
  const balance=pointsBalance===null?'Balance unavailable':pointsBalance.toLocaleString()+' SP available';
  const reason=respinRequest?rollWaiting():
   !rerollsEnabled?'Boosted rolls unavailable. '+rollWhy():ownedCount>3?'Legacy hangar exceeds the limit.':
   pointsBalance!==null&&pointsBalance<50?'Earn '+(50-pointsBalance)+' more SP for a boosted roll.':'';
  // No odds here: the one Drop rates card is in the field guide.
  note.textContent=[balance,reason].filter(Boolean).join(' · ');
  roll.setAttribute('aria-describedby','roll-odds');
 }
 // With one hull and a saved roll there is nothing to choose: say what is waiting.
 const heading=document.getElementById('fleet-title');
 if(heading)heading.textContent=respinRequest&&ownedCount<2?'Boosted roll pending':'Choose a ship';
 roll.disabled=spinButton.disabled;roll.textContent=spinButton.textContent;
 document.getElementById('fleet-list').append(document.getElementById('previousClaimsList'));
 fleet.showModal();
}
fleet.addEventListener('close',()=>{
 document.getElementById('previousClaimsBox').append(document.getElementById('previousClaimsList'));
});
document.getElementById('salvage-hull')?.addEventListener('click',manageShip);
slot.addEventListener('click',manageShip);
slot.addEventListener('keydown',e=>{
 if(e.key==='Enter'||e.key===' '){e.preventDefault();manageShip();}
});
document.getElementById('fleet-roll').onclick=()=>{fleet.close();spinButton.click();};
const saleCount=document.getElementById('sale-count'),sell=document.getElementById('sell-shards'),saleStatus=document.getElementById('sale-status');
let saleRequest=null;
function paintSale(){
 if(!sell||!saleCount)return;
 const points=Number(saleCount.value);
 const valid=Number.isInteger(points)&&points>=1&&points<=50;
 sell.disabled=saving||!rewardFlights||!valid||(!saleRequest&&points*200>bank);
 saleCount.disabled=Boolean(saleRequest)||saving;
 sell.textContent=saleRequest?'Retry sale':!valid?'Choose 1–50 SP':'Sell '+(points*200).toLocaleString()+' ◆ for '+points+' SP';
}
saleCount?.addEventListener('input',paintSale);
if(sell)sell.onclick=async()=>{
 if(saving||sell.disabled)return;
 const points=Number(saleCount.value);
 if(!saleRequest&&!await askPilot('Exchange shards?',(200*points).toLocaleString()+' banked shards will be exchanged for '+points+' SP.','Receive '+points+' SP'))return;
 if(saving||sell.disabled)return;
 saleRequest??={action:'sellShards',points,requestId:crypto.randomUUID()};
 saving=true;paintSale();saleStatus.textContent='Saving sale…';
 try{
  const response=await fetch('/api/sheet/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(saleRequest)});
  const data=await response.json();
  if(!response.ok){
   if(response.status<500)saleRequest=null;
   throw Error(data.error||'Sale unavailable.');
  }
  saleRequest=null;bank=data.shards;
  saleStatus.textContent=data.receipt?.status==='saved'?'Sold for '+points+' SP.':'Sale recorded. SP credit pending.';
  if(data.receipt?.status==='saved')setBalance(data.receipt.balance);
 }catch(e){saleStatus.textContent=saleRequest?'Connection lost. Retry the same sale safely.':e.message;}
 finally{saving=false;lockConfirmed();}
};
document.getElementById('station').onclick=()=>{paintSale();dock.showModal();};
document.getElementById('dock-change').onclick=()=>{dock.close();manageShip();};
async function repairHull(){
 if(saving||!claimedShip)return;
 const quick=document.getElementById('quick-repair');
 saving=true;startButton.disabled=repairButton.disabled=true;if(quick)quick.disabled=true;
 try{
  await shipAction('repair',{shipNum:claimedShip.shipNum,color:claimedShip.color});
  await loadProfile();
  accountStatus.textContent='Hull #'+claimedShip.shipNum+' repaired';
 }catch(e){document.getElementById('repair-info').textContent=e.message;accountStatus.textContent=e.message||'Repair unavailable';}
 finally{saving=false;startButton.disabled=false;lockConfirmed();}
}
repairButton.onclick=repairHull;
document.getElementById('quick-repair')?.addEventListener('click',repairHull);
let rewardFlights=false;
export function rewardFlightsEnabled(){return rewardFlights;}
let displayName="Player";
let saving=false,pointsBalance=null,rerollsEnabled=false,ownedCount=0,respinRequest=null,ownedShips=[],removeShip=null;
const wrecked=()=>!!claimedShip&&!!progress.get(key(claimedShip))?.destroyed;
function lockConfirmed(){
 paintHull();
 const wreck=!!claimedShip&&!!progress.get(key(claimedShip))?.destroyed;
 const rescue=document.getElementById('salvage-hull');
 if(rescue)rescue.hidden=!wreck;
 startButton.disabled=wreck||!rewardFlights||saving;
 spinButton.disabled=!signedIn||!rerollsEnabled||(!respinRequest&&(pointsBalance===null||pointsBalance<50||ownedCount>3))||saving;
 spinButton.textContent=signedIn?(respinRequest?(rerollsEnabled?'Finish boosted roll':'Boosted roll saved'):'Boosted roll · 50 SP'):'Ship confirmed';
 spinButton.title=respinRequest?rollWaiting():!signedIn?'':ownedCount>3?'Legacy hangar exceeds limit':!rerollsEnabled?('Boosted rolls unavailable. '+rollWhy()).trim():pointsBalance===null?'Balance unavailable':pointsBalance<50?'Earn more SP for a boosted roll':'Unlock another ship for 50 SP';
 const info=document.getElementById('roll-availability');
 if(info){
  info.hidden=!signedIn||!spinButton.disabled||saving;
  info.textContent=info.hidden?'':pointsBalance!==null&&pointsBalance<50&&rerollsEnabled?
   'Earn '+(50-pointsBalance)+' more SP for a boosted roll.':spinButton.title;
 }
 spinButton.hidden=!signedIn;
 // The labelled way into the ship manager, with the count of hulls to choose from.
 const pick=document.getElementById('choose-ship');
 if(pick){
  pick.hidden=!signedIn;
  const name=pick.querySelector?.('b');
  if(name)name.textContent=ownedCount>1?ownedCount+' owned':'Manage';
 }
 claimButton.style.display='none';startButton.style.display=wreck?'none':'inline-block';
 tell();
}
const findShip=ship=>ships.find(s=>s.shipNum===ship?.shipNum&&s.color===ship?.color);
async function shipAction(action,ship,requestId){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),9500);
 try{
  const payload=['upgrade','joinFaction'].includes(action)?{action,...ship}:requestId?
   {action,requestId,...(removeShip?{removeShip}:{})}:ship?{action,ship}:{action};
  const response=await fetch('/api/sheet/profile',{
   method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
  });
  const data=await response.json();
  if(!response.ok){
   const error=Error(data.error||'Ship action unavailable');
   error.status=response.status;error.data=data;throw error;
  }
  return data;
 }catch(e){
  if(e.name==='AbortError')throw Error(requestId?'Roll unconfirmed. Recover the same roll.':'Request timed out. Check the hangar.');
  throw e;
 }finally{clearTimeout(timeout);}
}
const rarities = [
  { color: 'red', rarity: 'Common', weight: 10 },
  { color: 'green', rarity: 'Uncommon', weight: 6 },
  { color: 'blue', rarity: 'Rare', weight: 3 },
  { color: 'orange', rarity: 'Epic', weight: 1 },
  { color: 'purple', rarity: 'SHEET', weight: 1 }
];

const ships = [];
for (let shipNum = 1; shipNum <= 3; shipNum++) {
  rarities.forEach(r => {
    for (let i = 0; i < r.weight; i++) {
      ships.push({
        image: `./Sprites/playerShip${shipNum}_${r.color}.${shipNum === 1 && r.color === "green" ? "jpg" : "png"}`,
        rarity: r.rarity,
        color: r.color,
        shipNum: shipNum
      });
    }
  });
}

// One entry per hull (the list above repeats each by its weight, for the offline guest's draw).
export const catalogue=()=>[1,2,3].flatMap(shipNum=>rarities.map(r=>findShip({shipNum,color:r.color})));
// Every hull's picture is loaded and decoded when the hangar opens: a roll never shows a hull
// whose picture has not arrived.
try{if(typeof Image==='function')void prepareReveal(catalogue());}catch{}

function getRandomShip() {
  const next=ships[Math.floor(Math.random()*ships.length)];
  if(!guestShip||key(guestShip)!==key(next))return next;
  // Preserve rarity odds, but a guest reroll must visibly change the ship.
  return findShip({color:next.color,shipNum:1+(next.shipNum+Math.floor(Math.random()*2))%3});
}

function resetSlotBorder() {
  slot.style.borderColor = 'rgba(139, 69, 19, 1)';
  slot.style.boxShadow = 'none';
  slot.style.animation = 'none';
}

function determineResult(finalShip) {
  const stats=shipLoadout(finalShip.color);
  result.textContent='#'+finalShip.shipNum+' · '+finalShip.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
  slot.style.borderColor = 'gold';
  claimButton.style.display = 'inline-block';
  selectedShip = finalShip;
  slot.innerHTML = `<img src="${finalShip.image}" style="width:80px;height:auto;">`;
  tell();
}

function queueAccess(available,signedIn){
 const button=document.getElementById('wing-mode');
 if(!button)return;
 button.disabled=!available;
 if(!available){
  button.setAttribute('aria-pressed','false');
  button.textContent=signedIn?'Co-op offline':'Sign in for co-op';
 }else if(button.getAttribute('aria-pressed')!=='true')button.textContent='Join co-op queue';
}

let guestData={},localPilot={rolls:0};
const guestSlot='abyss-solo-pilot-v1';
export const cloudGuest=()=>guest&&!!guestData.guestPilot;
function guestHangar(data={}){
 try{localPilot=JSON.parse(localStorage.getItem(guestSlot))||localPilot;}catch{}
 guestData=data.guestPilot?data:localPilot;
 queueAccess(false,false);
 const rescue=document.getElementById('salvage-hull');if(rescue)rescue.hidden=true;
 guest=true;signedIn=false;rewardFlights=false;rerollsEnabled=false;hideFaction();
 // Q-8: a guest picks a side for its colours only, on this device (hub.js). The hub offers that
 // only when the server's guest profile names the two sides; standings and XP are not for guests.
 {const board=data.guestPilot?data.factions:null;
  factionBoard=Array.isArray(board?.factions)&&board.factions.length===2&&board.factions.every(f=>typeof f?.id==='string'&&typeof f.name==='string')?board:null;factionMine=null;}
 {const pick=document.getElementById('choose-ship');if(pick)pick.hidden=true;}
 claimedShip=selectedShip=guestShip=null;
 setStartingImage();result.textContent='';
 login.hidden=false;logout.hidden=true;
 for(const id of ['progression','sheet-points','previousClaimsBox','warp-shop','roll-availability'])document.getElementById(id).hidden=true;
 document.getElementById('guest-note').hidden=false;
 document.getElementById('holo-chip').textContent='';
 accountStatus.textContent='Sign in to save progress.';
 spinButton.hidden=false;spinButton.disabled=false;spinButton.style.opacity=1;
 spinButton.textContent='Roll a guest ship';spinButton.title='Free guest roll';
 claimButton.style.display=startButton.style.display='none';
 startButton.dataset.checkpoint='';startButton.disabled=true;
 slot.setAttribute('aria-label','Guest ship preview');
 slot.removeAttribute?.('aria-haspopup');
 const ship=findShip(guestData.ship);
 if(ship)showGuest(ship);
 else paintRolls();
 tell();
}
function paintRolls(){
 const left=3-guestData.rolls;
 spinButton.disabled=left<=0;
 spinButton.textContent=!left?'All 3 rolls used':(guestShip?'Roll again':'Roll a guest ship')+' · '+left+' left';
 spinButton.title=left?'Free guest roll':'Continue with this ship';
 document.getElementById('guest-note').textContent=cloudGuest()?
  // One prompt to sign in is enough (the sign-in chip). A guest's shards read as a plain balance.
  (guestData.bank?'◆ '+Number(guestData.bank).toLocaleString()+' shards':''):
  'Offline guest · 3 rolls on this device. Flights cannot sync while offline.';
}
async function rollGuest(){
 if(guestData.rolls>=3||saving)return;
 // Rolling again replaces the ship in hand, so it asks first.
 if(guestShip){
  const left=3-guestData.rolls;
  if(!await askPilot('Replace '+hullName(guestShip)+'?','A new roll replaces this ship: you keep the new one, whatever it is. This uses 1 of your '+left+' remaining '+(left===1?'roll':'rolls')+'.','Roll again'))return;
  if(guestData.rolls>=3||saving)return;
 }
 saving=true;
 let next='keep';
 spinButton.disabled=true;spinButton.textContent='Rolling…';
 startButton.disabled=true;startButton.style.display='none';
 try{
  if(cloudGuest())guestData=await shipAction('roll');
  else{
   const ship=getRandomShip();
   const {shipNum,color}=ship;
   localPilot=guestData={rolls:guestData.rolls+1,ship:{shipNum,color}};
   try{localStorage.setItem(guestSlot,JSON.stringify(localPilot));}catch{}
  }
  // What the pilot can do next: keep the ship, or spend another of the rolls on a new one.
  const left=Math.max(0,3-guestData.rolls);
  next=await revealHull(findShip(guestData.ship),'Guest roll',rollPool(FREE_ROLL),{
   note:left?left+' guest '+(left===1?'roll':'rolls')+' left. Rolling again replaces this ship.':'All three guest rolls are used. This is your ship.',
   actions:[{id:'keep',label:'Keep ship'},...(left?[{id:'again',label:'Roll again · '+left+' left'}]:[])]}).catch(()=>'keep');
  if(guest&&!signedIn)showGuest(findShip(guestData.ship));
 }catch(e){
  await loadProfile();
  if(guest)accountStatus.textContent=e.message||'Check the saved roll before trying again.';
 }finally{saving=false;}
 // Rolling again asks first (it replaces the ship in hand), exactly as the hangar's own button does.
 if(next==='again'&&guest&&!signedIn)void rollGuest();
}
function showGuest(ship){
 guestShip=ship;
 const stats=shipLoadout(ship.color);
 const image=document.createElement('img');image.src=ship.image;image.alt=ship.rarity+' guest ship';
 slot.replaceChildren(image);
 result.textContent='#'+ship.shipNum+' · '+ship.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
 document.body.dataset.tier=ship.color;
 document.getElementById('holo-chip').textContent='';
 paintRolls();
 startButton.textContent='Play as guest';startButton.disabled=false;startButton.style.display='inline-block';
 tell();
}
async function spinSlotMachine() {
  await profileReady;
  if(spinButton.disabled||saving)return;
  prepareSoundEffects();
  if(guest)return rollGuest();
  if(!signedIn)return;
  if(claimedShip){await respinShip();return;}
  if(selectedShip)return;

  startButton.style.display = 'none';
  spinButton.disabled = true;
  spinButton.style.opacity = 0.5;
  claimButton.style.display = 'none';
  result.textContent = '';
  resetSlotBorder();

  let rolled;
  try{rolled=findShip((await shipAction('roll')).pendingShip);if(!rolled)throw Error('Roll unavailable');}catch(e){accountStatus.textContent=e.message;spinButton.disabled=false;spinButton.style.opacity=1;return;}
  const next=await revealHull(rolled,'First ship',rollPool(FREE_ROLL),{
   note:'Your first hull. Confirm it to add it to your hangar.',actions:[{id:'use',label:'Use this ship'}]}).catch(()=>'');
  determineResult(rolled);
  spinButton.disabled=true;spinButton.style.opacity=1;
  // The nameplate's button is the confirmation: the same request the hangar's own button sends.
  if(next==='use')claimButton.click();
}

function setBalance(balance){
 if(!Number.isSafeInteger(balance)||balance<0)return;
 pointsBalance=balance;document.getElementById('sheet-points-value').textContent=balance.toLocaleString()+' SP';
}
async function respinShip(){
 if(!signedIn||!rerollsEnabled||(!respinRequest&&(pointsBalance===null||pointsBalance<50||ownedCount>3))||saving)return;
 if(!respinRequest){
  if(ownedCount===3){removeShip=await chooseRemoval();if(!removeShip)return;}
  else {removeShip=null;if(!await askPilot('Boosted roll',odds()+' This uses 50 SP from your account.','Roll for 50 SP'))return;}
 }
 if(saving)return;
 respinRequest??=crypto.randomUUID();
 let openFleet=false;
 saving=true;spinButton.disabled=true;startButton.disabled=true;
 spinButton.textContent='Unlocking…';
 // The hulls this roll can land on: everything not owned, less the one being given up.
 const reelPool=rollPool(BOOSTED_ROLL,ownedShips);
 try{
  const data=await shipAction('respin',null,respinRequest);
  const saved=findShip(data.ship);if(!saved)throw Error('Ship unavailable');
  // The server installs and selects the hull in the same transaction as
  // the receipt. A second select could fail or overwrite a later choice.
  respinRequest=removeShip=null;
  claimedShip=selectedShip=saved;
  const roster=data.ownedShips||[saved];
  for(const item of roster)if(item.progress)progress.set(key(item),item.progress);
  if(!progress.has(key(saved)))progress.set(key(saved),{level:1,xp:0,next:250,stage:1,gear:0});
  for(const id of progress.keys())if(!roster.some(item=>key(item)===id))progress.delete(id);
  const preview=document.createElement('img');preview.src=saved.image;preview.alt='Newly unlocked ship';slot.replaceChildren(preview);
  displayUserClaims(roster);
  pointsBalance=null;
  document.getElementById('sheet-points-value').textContent='Checking SP…';
  setBalance(data.pointsBalance);
  rollReason='';
  const next=await revealHull(saved,'Boosted roll',reelPool,{
   note:'Added to your hangar and equipped.',actions:[{id:'keep',label:'Keep ship'},{id:'fleet',label:'Open hangar'}]}).catch(()=>'keep');
  if(pointsBalance===null)await loadProfile();
  openFleet=next==='fleet';
  if(claimedShip===saved&&rewardFlights)accountStatus.textContent=saved.rarity+' hull #'+saved.shipNum+' equipped';
 }catch(e){
  setBalance(e.data?.pointsBalance);
  rollReason=e.status===503&&typeof e.data?.reason==='string'?e.data.reason:'';
  if(e.status&&e.status<500&&e.status!==429){
   respinRequest=removeShip=null;
   if(e.status===409||e.status===401)await loadProfile();
  }
  // 503: the SP ledger did not confirm. The roll is kept on the server and is never charged twice.
  const later=['','ledger-unreachable','ledger-error'].includes(rollReason)&&rollRetries<ROLL_RETRY.length;
  accountStatus.textContent=e.status===503||!e.status?
   'Boosted roll saved. You will not be charged twice. '+(rollWhy()||'The SP service has not confirmed it yet.')+(later?' Finishing it for you.':'')+(wrecked()?' You can roll the free replacement now.':''):
   e.message||'Boosted roll pending. Try again shortly.';
  if(e.status===503||!e.status)retryRollSoon();
 }finally{saving=false;if(claimedShip)lockConfirmed();}
 if(openFleet)manageShip();
}
function chooseRemoval(){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='hub-sheet ak-root ship-replace';
  const heading=document.createElement('h2');heading.className='ak-panel__title';heading.textContent='Hangar full · 3 / 3';
  const desc=document.createElement('p');desc.className='ak-body ak-body--sm';desc.textContent='Choose a ship to permanently replace. The new hull starts at level 1. '+odds();
  const select=document.createElement('select');select.className='ak-select';select.append(new Option('Select ship to remove',''));
  select.setAttribute('aria-label','Hull to replace');
  ownedShips.forEach((s,i)=>{
   const h=progress.get(key(s));
   const detail=h?' · Lv '+h.level+(h.disabled?' · Disabled':h.saved?' · Stage '+h.stage:''):'';
   select.append(new Option(hullName(s)+' · '+s.rarity+detail,String(i)));
  });
  const warning=document.createElement('p');warning.className='ak-field__note';
  warning.setAttribute('aria-live','polite');warning.hidden=true;
  const confirm=document.createElement('button');confirm.className='ak-btn ak-btn--primary';confirm.textContent='Remove and roll · 50 SP';confirm.disabled=true;
  const cancel=document.createElement('button');cancel.className='ak-btn ak-btn--quiet';cancel.textContent='Cancel';
  let picked=null;select.onchange=()=>{
   confirm.disabled=warning.hidden=select.value==='';
   if(warning.hidden)return;
   const ship=ownedShips[Number(select.value)],h=progress.get(key(ship));
   const parts=[ship===claimedShip?'Active hull':'Stored hull',Number.isFinite(h?.xp)?h.xp.toLocaleString()+' XP':'',
     h?.gear?'Gear '+h.gear:'',h?.chrono?'Time dilation':''].filter(Boolean);
   warning.textContent=(h?parts.join(' · '):'Hull #'+ship.shipNum)+'. Progress won’t transfer to the new ship.'+(h?.chrono?' Time dilation will end.':'');
  };
  confirm.onclick=()=>{const s=ownedShips[Number(select.value)];picked={shipNum:s.shipNum,color:s.color};dialog.close();};
  cancel.onclick=()=>dialog.close();dialog.onclose=()=>{dialog.remove();resolve(picked);};
  const head=document.createElement('header'),body=document.createElement('div'),foot=document.createElement('footer');
  head.className='hub-sheet__head';body.className='hub-sheet__body sheet-stack';foot.className='hub-sheet__foot hub-brief__foot';
  head.append(heading);body.append(desc,select,warning);foot.append(cancel,confirm);
  dialog.append(head,body,foot);document.body.append(dialog);dialog.showModal();
 });
}
function setStartingImage() {
  slot.style.backgroundColor = 'transparent';
  slot.innerHTML = '';
  resetSlotBorder();
}

// Only the first signed-in free roll needs a separate confirmation.
claimButton.addEventListener('click', async () => {
  if(!signedIn||!selectedShip||saving)return;
  const candidate=selectedShip;
  saving=true;claimButton.disabled=true;spinButton.disabled=true;
  try{
    await profileReady;
    if(signedIn){
      const saved=findShip((await shipAction('confirm')).ship);
      if(!saved||saved.shipNum!==candidate.shipNum||saved.color!==candidate.color)throw Error('Save failed');
      accountStatus.textContent=displayName;
    }
    claimedShip=candidate;
    if(signedIn)await loadProfile();
    lockConfirmed();
    claimButton.style.display='none';
    startButton.style.display='inline-block';
  }catch{
    accountStatus.textContent='Ship could not be saved. Please retry.';
  }finally{saving=false;claimButton.disabled=false;if(claimedShip)lockConfirmed();else spinButton.disabled=Boolean(selectedShip);}
});

function serverState(text){const tag=document.getElementById('build-tag');if(tag?.dataset)tag.dataset.server=text;}
async function loadProfile(){
  try{
    const response=await fetch('/api/sheet/profile',{cache:'no-store'});
    if(!response.ok)throw Error('Unavailable');
    const data=await response.json();
    serverState('Server online');
    signedIn=data.signedIn===true;
    startButton.disabled=false;
    spinButton.hidden=false;
    guest=false;guestShip=null;
    document.getElementById('guest-note').hidden=true;
    workshop=data.workshop;
    bank=data.shards??0;
    chargers=Number.isSafeInteger(data.chargers)?data.chargers:null;
    chargerPrice=data.chargerPrice||15;
    warps=Number.isSafeInteger(data.warps)?Math.max(0,data.warps):null;
    warpPrice=Number.isSafeInteger(data.warpPrice)&&data.warpPrice>0?data.warpPrice:30;
    pointsBalance=null;progress.clear();
    for(const ship of data.ownedShips||[])if(ship.progress)progress.set(key(ship),ship.progress);
    rewardFlights=signedIn&&data.rewardsEnabled===true&&data.rulesVersion===RULES_VERSION;
    rerollsEnabled=signedIn&&data.rerollsEnabled===true&&data.rerollPrice===50;
    rollReason=typeof data.pendingRespin?.reason==='string'?data.pendingRespin.reason:typeof data.rerollsOff==='string'?data.rerollsOff:'';
    if(data.pendingRespin?.requestId){
      respinRequest=data.pendingRespin.requestId;
      removeShip=data.pendingRespin.removeShip||null;
    }else if(signedIn){respinRequest=removeShip=null;}
    encounters=data.encounters===true;
    if(!signedIn)encounters=import.meta.env?.VITE_ABYSS_ENCOUNTERS==='1';
    // Factions are drawn only when the server sends its board: two known sides and their standings.
    const board=data.factions;
    factionBoard=Array.isArray(board?.factions)&&board.factions.length===2&&Array.isArray(board.standings)?board:null;
    factionMine=signedIn&&data.faction?.id?data.faction:null;
    displayName=typeof data.displayName==='string'&&data.displayName.trim()?data.displayName.trim().slice(0,100):'Player';
    login.hidden=signedIn;logout.hidden=!signedIn;
    if(!signedIn){
      guestHangar(data);
      if(new URLSearchParams(location.search).get('signin')==='failed')accountStatus.textContent='Sign-in did not finish. Please retry.';
      return;
    }
    queueAccess(rewardFlights,true);
    paintFaction(data,{busy:()=>saving,changed:()=>{if(!saving)void loadProfile();},
     say:text=>{accountStatus.textContent=text;},
     post:async(action,extra)=>{
      saving=true;
      try{const answer=await shipAction(action,extra);if(Number.isSafeInteger(answer.shards))bank=answer.shards;return answer;}
      finally{saving=false;}
     }});
    accountStatus.textContent=rewardFlights?displayName+(data.imported?' · Guest progress saved':''):'Live flights offline · reload to reconnect';
    document.getElementById('play-mode').hidden=true;
    document.getElementById('sheet-points').hidden=false;
    document.getElementById('sheet-points-value').textContent='SP unavailable';
    // Only a verified server-provided balance may be displayed; null is unavailable.
    if(Number.isSafeInteger(data.pointsBalance)&&data.pointsBalance>=0){
      setBalance(data.pointsBalance);
    }
    const saved=ships.find(s=>s.shipNum===data.ship?.shipNum&&s.color===data.ship?.color);
    if(saved){
      selectedShip=claimedShip=saved;
      const image=document.createElement('img');image.src=saved.image;image.alt='Saved ship';image.style.width='80px';slot.replaceChildren(image);
      const stats=shipLoadout(saved.color);result.textContent='#'+saved.shipNum+' · '+saved.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
      displayUserClaims(Array.isArray(data.ownedShips)?data.ownedShips:[saved]);
      lockConfirmed();
    }else if(!saved&&data.pendingShip){const pending=findShip(data.pendingShip);if(pending){determineResult(pending);spinButton.disabled=true;}}
  }catch{rewardFlights=false;startButton.disabled=true;accountStatus.textContent='Account unavailable. Reload to reconnect.';serverState('Server offline');
    if(!signedIn){guestHangar();accountStatus.textContent='Account offline · Guest only';}
  }finally{profileLoaded=true;tell();}
}
logout.addEventListener('click',async()=>{
  try{
    const response=await fetch('/api/sheet/logout',{method:'POST',redirect:'manual'});
    if(!response.ok&&response.type!=='opaqueredirect'&&response.status!==303)throw Error();
    location.replace('/');
  }catch{accountStatus.textContent='Sign-out failed. Please retry.';}
});

spinButton.addEventListener('click', spinSlotMachine);

setStartingImage();
const profileReady=loadProfile();

export function isShipAccountSignedIn(){return signedIn;}
// After a verified flight: show the credited balance, then re-read the account.
export function showBalance(balance){setBalance(balance);}
export function refreshAccount(){return loadProfile();}

export function getSelectedShip() {
  return getGuestShip()||claimedShip;
}

export function setClaimedShip(ship) {
  claimedShip = ship;
}


export function displayUserClaims(claims) {
  const box=document.getElementById('previousClaimsBox'),list=document.getElementById('previousClaimsList');
  const owned=claims.map(findShip).filter(Boolean);ownedCount=owned.length;ownedShips=owned;
  box.hidden=!signedIn||!owned.length;
  if(box.hidden)return;
  document.getElementById('ownedShipCount').textContent='('+owned.length+'/3)';
  const thumbs=document.getElementById('ownedShipThumbs');
  if(thumbs)thumbs.replaceChildren(...owned.map(ship=>{const i=document.createElement('img');i.src=ship.image;i.alt='';return i;}));
  list.replaceChildren();
  for(const ship of owned){
    const button=document.createElement('button'),image=document.createElement('img'),label=document.createElement('span');
    button.type='button';image.src=ship.image;image.alt='';
    // The one JPEG hull has a white backdrop: the ship manager shows it cut out, as the roll does.
    if(ship.image.endsWith('.jpg'))Promise.resolve().then(()=>cardImage(ship)).then(src=>{image.src=src;}).catch(()=>{});
    const h=progress.get(key(ship));
    label.textContent='#'+ship.shipNum+' · '+ship.rarity+(h?' · Lv '+h.level+(h.disabled?' · Disabled':''):'');
    if(h?.destroyed){
      label.textContent='#'+ship.shipNum+' · Wreck · Roll free';
      button.className='wreck';
    }else if(h?.chrono)label.textContent+=' · Time dilation';
    button.append(image,label);
    button.setAttribute('aria-pressed',String(claimedShip?.shipNum===ship.shipNum&&claimedShip?.color===ship.color));
    button.addEventListener('click',async()=>{
      if(saving)return;
      if(h?.destroyed){
        if(!await askPilot('Roll a free replacement?','Retire the destroyed '+hullName(ship)+' and roll a new hull. '+(h.saved&&h.stage>1?'Continue at Stage '+h.stage+' or start over at Stage 1. ':'')+'Hull level and gear start fresh. '+odds(),'Replace for free')||saving)return;
        if(fleet.open)fleet.close();
        saving=true;startButton.disabled=true;
        let message='';
        const reelPool=rollPool(FREE_ROLL,ownedShips);
        try{
          const receipt=await shipAction('salvageHull',{shipNum:ship.shipNum,color:ship.color});
          await revealHull(findShip(receipt.ship),'Free replacement',reelPool,{
           note:'Replacement hull. It starts at level 1 with no gear.',actions:[{id:'keep',label:'Continue'}]}).catch(()=>{});
          if(receipt.pendingRoll==='replaces')message='Free hull ready. Your boosted roll takes this berth when it finishes.';
        }catch(e){message=e.message||'Reload to check your replacement.';}
        finally{
          await loadProfile();saving=false;
          if(claimedShip)lockConfirmed();
          if(message)accountStatus.textContent=message;
        }
        return;
      }
      saving=true;startButton.disabled=true;
      try{
        const saved=findShip((await shipAction('select',{shipNum:ship.shipNum,color:ship.color})).ship);
        if(!saved)throw Error('Selection unavailable');
        selectedShip=claimedShip=saved;
        const preview=document.createElement('img');preview.src=saved.image;preview.alt='Selected ship';slot.replaceChildren(preview);
        const stats=shipLoadout(saved.color);result.textContent='#'+saved.shipNum+' · '+saved.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
        lockConfirmed();displayUserClaims(owned);box.open=false;if(fleet.open)fleet.close();accountStatus.textContent=displayName;
      }catch{accountStatus.textContent='Could not select ship. Try again.';}
      finally{saving=false;startButton.disabled=false;if(claimedShip)lockConfirmed();}
    });
    list.append(button);
  }
}

// Read-only state for the hub's nameplate, chips and first-flight steps.
export function hubFacts(){
 const isGuest=guest&&!signedIn;
 const ship=isGuest?guestShip:claimedShip||selectedShip||null;
 const pending=!isGuest&&!claimedShip&&!!selectedShip;
 const h=!isGuest&&claimedShip?progress.get(key(claimedShip)):null;
 const facts={loaded:profileLoaded,mode:isGuest?'guest':signedIn?'member':'loading',name:signedIn?displayName:'',
  ship:ship?{shipNum:ship.shipNum,color:ship.color,rarity:ship.rarity,image:ship.image}:null,
  state:!ship?'none':pending?'pending':'ready',level:1,stage:1,
  rollsLeft:isGuest?Math.max(0,3-(guestData.rolls||0)):null,cloudGuest:cloudGuest(),
  shards:isGuest?Number(guestData.bank)||0:bank,owned:ownedCount,
  factions:factionBoard?factionBoard.factions.map(f=>({id:f.id,name:f.name,creed:f.creed||''})):null,
  faction:factionMine?.id||null,busy:saving,encounters};
 if(ship){
  const base=shipLoadout(ship.color),level=h?.level||1,gear=h?.gear??0;
  const stats=buildStats(ship.color,level,gear),best=buildStats('purple',level,gear),top=shipLoadout('purple');
  const maxArmor=base.armor+level-1+stats.armorBonus;
  const damage=h?(h.disabled?maxArmor:h.damage||0):0;
  Object.assign(facts,{level,stage:h?.saved&&!h.disabled?h.stage:1,
   armor:Math.max(0,maxArmor-damage),maxArmor,bestArmor:top.armor+level-1+best.armorBonus,
   ammo:base.ammo+25*(level-1),bestAmmo:top.ammo+25*(level-1),attack:stats.attack,bestAttack:best.attack});
  if(h)facts.state=h.destroyed?'wreck':h.disabled?'disabled':damage?'damaged':'ready';
  // Hull XP and wear, for the flight report: the level's floor is the same sum the XP bar uses.
  if(h&&Number.isFinite(h.xp)&&Number.isFinite(h.next))facts.hull={level,xp:h.xp,next:h.next,floor:125*level*(level-1),damage,cost:h.cost};
 }
 return facts;
}
