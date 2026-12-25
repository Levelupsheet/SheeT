// Flight report, drawn as a debrief over the hub's bay (directive V2.0, package H).
// Local flights never write account scores or earn SP; verified flights show SP only after the
// server returns a saved receipt. Every figure here is the flight's own: nothing is computed
// that the server or the simulation did not report. The staging (beats, count-up, the bay
// behind) is debrief.js; this file builds the finished screen, so it reads the same at rest,
// with motion reduced, and in a test without a browser.
import {icon} from './ui-kit/icons.js';
import {placed} from './race-result.js';
import {stageDebrief,endDebrief} from './debrief.js';
const OUTCOMES={
 extracted:{title:'Extraction complete',kicker:'Loot secured',tone:'win',scope:'success',end:'Extracted',mark:'confirm'},
 completed:{title:'Campaign complete',kicker:'Eclipse Engine defeated',tone:'win',scope:'success',end:'Campaign complete',mark:'trophy'},
 timeout:{title:'Out of time',kicker:'Cargo banked · checkpoint unchanged',tone:'neutral',scope:'timeout',end:'Out of time',mark:'clock'},
 death:{title:'Hull lost',kicker:'Shards lost',tone:'loss',scope:'loss',end:'Hull lost',mark:'warning'},
 abandoned:{title:'Flight abandoned',kicker:'Shards lost',tone:'loss',scope:'loss',end:'Abandoned',mark:'close'},
 interrupted:{title:'Flight interrupted',kicker:'Connection lost',tone:'loss',scope:'offline',end:'Interrupted',mark:'warning'}
};
// Why an unsaved flight ended, in the pilot's words. The server decides; this only explains.
const WHY={
 away:['Away too long','The game was in the background past the pause limit, so this flight could not be saved.'],
 pauses:['No pauses left','The game went to the background with no pauses left, so this flight could not be saved.'],
 hidden:['Game in background','The game went to the background, so this flight could not be saved.'],
 connection:['Connection lost','The connection did not come back in time, so this flight could not be saved.']
};
const fmt=n=>Number(n||0).toLocaleString();
const many=(n,one,more)=>fmt(n)+' '+(n===1?one:more);
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
// Icons are the kit's drawings. A node without markup support (a test double) simply has none.
function art(node,name,size){try{node.innerHTML=icon(name,{size});}catch{}node.setAttribute('aria-hidden','true');return node;}
const visitsOf=stats=>Array.isArray(stats?.visits)?stats.visits:[];
const trailOf=stats=>Array.isArray(stats?.trail)?stats.trail.filter(e=>e&&(e.kind==='planet'||e.kind==='race')):[];
const whole=n=>Number.isSafeInteger(n)&&n>0?n:0;
// Race places, in the order they were flown: the server's route when the flight carries one.
function racesOf(stats){
 const trail=trailOf(stats);
 const ranks=trail.length?trail.filter(e=>e.kind==='race').map(e=>e.rank):Array.isArray(stats?.races)?stats.races:[];
 return ranks.map(whole).filter(Boolean);
}

// What was kept, what was lost and why, in one line.
function verdict(outcome,stats,kept,why){
 if(why)return why[1];
 if(outcome==='extracted'||outcome==='completed')return kept?'Kept: every shard aboard. Nothing was lost.':'You warped out with everything aboard.';
 if(outcome==='timeout')return (kept?'Kept: the shards aboard. The stage clock ran out, so the checkpoint did not move.':'The stage clock ran out.')+
  (stats.lootLost?' Lost: '+many(stats.lootLost,'unsecured boss shard','unsecured boss shards')+'.':'');
 const cargo=visitsOf(stats).length||trailOf(stats).some(e=>e.kind==='planet')?' Kept: planet cargo, banked when you boarded.':'';
 if(outcome==='death')return 'Lost: the shards aboard. The hull went down before you extracted.'+cargo;
 if(outcome==='abandoned')return 'Lost: the shards aboard. You left before extracting.'+cargo;
 return '';
}

// The route flown, as a strip: each planet (after the guardian that opened it) and each wormhole
// race in order, then where the flight ended. With no route from the server (an offline guest
// flight, an older server) it falls back to this page's own tally, which has no stage numbers.
export function routeOf(stats,level,outcome){
 const info=OUTCOMES[outcome]||OUTCOMES.interrupted,steps=[{kind:'launch',icon:'hangar',label:'Launch',note:''}];
 const trail=trailOf(stats);
 const race=rank=>({kind:'race',icon:'warp',label:'Wormhole',note:whole(rank)?placed(whole(rank))+' place':'Not finished',tone:whole(rank)&&rank<=3?'win':''});
 if(trail.length){
  for(const e of trail){
   const stage=whole(e.stage);
   if(e.kind==='race'){steps.push(race(e.rank));continue;}
   steps.push({kind:'guardian',icon:'objective',label:'Guardian',note:stage?'Stage '+stage:'Beaten',tone:'win'});
   steps.push({kind:'planet',icon:'pad',label:'Planet',note:e.won?'Boarded':'Left early',tone:e.won?'win':'miss'});
  }
 }else{
  for(const v of visitsOf(stats))steps.push({kind:'planet',icon:'pad',label:'Planet',note:Number(v?.shards)>0?'Boss beaten':'Visited',tone:Number(v?.shards)>0?'win':''});
  for(const rank of racesOf(stats))steps.push(race(rank));
 }
 steps.push({kind:'end',icon:info.mark,label:'Stage '+(whole(Number(level))||1),note:info.end,tone:info.tone==='win'?'win':info.tone==='loss'?'miss':'hold'});
 return steps;
}

// What the sortie brought home beyond shards, one card a source. Names and uses are the
// game's own wording (the station workshop, the faction sheet); counts are the receipts'.
// These items carry no rarity on the server, so the frame marks the kind, never a rarity.
export function haulOf(stats,kept){
 const cards=[],visits=visitsOf(stats),trail=trailOf(stats).filter(e=>e.kind==='planet');
 const parts=visits.length?visits.reduce((n,v)=>n+(Array.isArray(v?.items)?v.items.length:0),0):trail.reduce((n,e)=>n+whole(e.items),0);
 const crystals=visits.length?visits.reduce((n,v)=>n+whole(v?.shards),0):trail.reduce((n,e)=>n+whole(e.shards),0);
 if(crystals)cards.push({icon:'shards',frame:'epic',name:'Boss crystal',type:'Planet cargo',count:'×'+fmt(crystals),use:'Dropped by the planet boss and banked when you boarded.'});
 if(parts)cards.push({icon:'part',frame:'common',name:'Recovered component',type:'Planet salvage',count:'×'+fmt(parts),use:'Each one supplies one part for station upgrades.'});
 const vault=stats?.bossLoot?.crystals||0;
 if(vault&&kept&&!stats.guest)cards.push({icon:'cargo',frame:'rare',name:'Boss crystal',type:'Flight loot',count:'×'+fmt(vault),use:'Waits in your vault. Deposit it to turn it into faction XP.'});
 for(const name of Array.isArray(stats?.modules)?stats.modules:[])cards.push({icon:'part',frame:'uncommon',name,type:'Ship module',count:'',use:'Installed on this hull.'});
 return cards;
}

// A grade the pilot can check: four plain criteria, one point each. Proposal (directive H-2.5).
export function gradeOf(stats,outcome){
 if(!['extracted','completed','timeout','death'].includes(outcome))return null;
 const bosses=bossesBeaten(stats),races=racesOf(stats),best=races.length?Math.min(...races):0;
 const checks=[
  {label:'Hull intact',met:outcome!=='death'},
  {label:'Beat the clock',met:outcome!=='timeout'},
  {label:bosses?many(bosses,'boss beaten','bosses beaten'):'No boss beaten',met:bosses>0},
  {label:best?'Race: '+placed(best)+' place':'No wormhole race',met:best>0&&best<=3}
 ];
 const points=checks.filter(c=>c.met).length;
 return {letter:'DCBAS'[points],points,checks};
}

export function renderFlightReport({level,outcome,runId,receipt,stats={},records=null,note=null}){
 const host=document.getElementById('flightReport');
 document.body.classList.remove('playing');
 const info=OUTCOMES[outcome]||OUTCOMES.interrupted,kept=(!stats.guest||stats.onlineGuest)&&['extracted','completed','timeout'].includes(outcome);
 const why=outcome==='interrupted'?WHY[stats.reason]||WHY.connection:null;
 const card=el('section','run-results debrief ak-root ak-scope-'+info.scope);card.dataset.outcome=outcome;card.dataset.tone=info.tone;

 // ── Beat 1 · the headline ──
 const head=el('header','debrief__head');head.dataset.beat='head';
 head.append(art(el('i','debrief__burst'),info.mark,30));
 head.append(el('div','run-kicker ak-label ak-label--accent',stats.guest?'SHEETY ABYSS · GUEST FLIGHT':'SHEETY ABYSS · '+(why?why[0]:info.kicker).toUpperCase()));
 head.append(el('h1','debrief__title ak-display',info.title));
 const line=verdict(outcome,stats,kept,why);
 if(line)head.append(el('p','debrief__line',line));
 const bay=el('div','debrief__stage');bay.setAttribute('aria-hidden','true');

 // ── Beat 2 · the run ──
 const run=el('section','debrief__beat');run.dataset.beat='run';
 run.append(el('h2','ak-label','The run'));
 const metrics=el('div','run-metrics');
 const metric=(label,value,id)=>{const m=el('div','ak-stat');m.append(el('span','ak-stat__label',label));const b=el('b','ak-stat__value',value);if(id)b.id=id;m.append(b);metrics.append(m);};
 metric('Stage reached',String(level),'run-level');
 metric('Time',stats.seconds?Math.floor(stats.seconds/60)+':'+String(stats.seconds%60).padStart(2,'0'):'—');
 // Bosses beaten anywhere on the route: guardians and majors in space, and each planet's boss
 // (a visit's receipt carries its boss crystal only when that boss fell).
 metric('Bosses beaten',String(bossesBeaten(stats)));
 metric('Score',fmt(stats.score));metric('Enemies',fmt(stats.kills));
 metric('Accuracy',stats.shots?Math.min(100,Math.round(stats.hits/stats.shots*100))+'%':'—');
 run.append(metrics);
 const route=el('ol','debrief__route');route.setAttribute('aria-label','Route flown');
 routeOf(stats,level,outcome).forEach((step,i)=>{
  const item=el('li','debrief-step');item.dataset.kind=step.kind;if(step.tone)item.dataset.tone=step.tone;
  item.style?.setProperty?.('--i',String(i));
  item.append(art(el('i','debrief-step__icon'),step.icon,18),el('b','',step.label),el('small','',step.note));
  route.append(item);
 });
 run.append(route);

 // ── Beat 3 · the haul ──
 const haul=el('section','debrief__beat');haul.dataset.beat='haul';
 haul.append(el('h2','ak-label','The haul'));
 const loot=el('div','run-loot');
 loot.append(art(el('i','run-loot-icon'),'shards',26));
 loot.append(el('span','run-loot-label ak-label',stats.guest&&!stats.onlineGuest?'Shards collected':kept?'Shards banked':'Shards lost'));
 const lootCount=stats.guest||kept?stats.loot:(stats.lootLost??stats.loot);
 const lootValue=el('strong','run-loot-value ak-display',(kept?'+':'')+fmt(lootCount));
 if(lootValue.dataset){lootValue.dataset.count=String(Number(lootCount)||0);if(kept)lootValue.dataset.sign='+';if(!Number(lootCount))lootValue.dataset.none='';}
 loot.append(lootValue);
 haul.append(loot);
 const cards=haulOf(stats,kept);
 if(cards.length){
  const list=el('ul','debrief__cards ak-list');
  cards.forEach((c,i)=>{
   const item=el('li','debrief-card ak-item ak-rarity--'+c.frame);item.style?.setProperty?.('--i',String(i));
   const text=el('span','ak-item__text');
   text.append(el('span','ak-item__name',c.name),el('span','ak-item__type',c.type),el('span','ak-item__use',c.use));
   item.append(art(el('span','ak-frame'),c.icon,24),text,el('span','ak-item__count',c.count));
   list.append(item);
  });
  haul.append(list);
 }
 const races=racesOf(stats);
 if(races.length)haul.append(el('p','run-records','Wormhole race: '+races.map(r=>placed(r)||'P'+r).join(', ')+' of 6 · wave skipped '+races.map(r=>Math.max(15,105-r*15)+'%').join(', ')));
 if(stats.bonus&&['death','extracted','timeout','completed'].includes(outcome))haul.append(el('p','run-records','Boss cache · +'+fmt(stats.bonus)+' hull XP'));
 if(stats.destroyed&&!stats.guest&&outcome==='death')haul.append(el('p','run-records','The singularity took this hull and everything aboard. Roll a free replacement in the hangar, then continue from this stage or start over at Stage 1.'));
 if(records)haul.append(el('p','run-records',records.newBest?'★ New personal best on this device':'Best on this device: '+fmt(records.best)));

 // ── Beat 4 · progress ──
 const progress=el('section','debrief__beat');progress.dataset.beat='progress';
 progress.append(el('h2','ak-label','Progress'));
 // Hull XP is the hangar's own figure, read before and after the account is refreshed (debrief.js).
 const xp=el('div','debrief-row');xp.dataset.row='xp';xp.hidden=true;
 const meter=el('span','ak-meter ak-meter--xp');meter.append(el('span','ak-meter__fill'));
 xp.append(el('span','debrief-row__label ak-label','Hull XP'),meter,el('b','debrief-row__value',''),el('small','debrief-row__note',''));
 progress.append(xp);
 // Boss loot for the faction and hull wear to repair, when the server settled this flight.
 const next=nextSteps(stats,kept);
 for(const step of next){
  const row=el('div','debrief-row run-next');row.dataset.row=step.action;
  const hull=stats.hull,button=el('button','ak-btn ak-btn--sm '+step.tone,step.label);button.dataset.action=step.action;
  if(step.action==='repair'){
   const wear=el('span','ak-meter ak-meter--hull');wear.append(el('span','ak-meter__fill'));
   wear.style?.setProperty?.('--ak-value',String(Math.max(0,Math.min(1,(hull.max-hull.wear)/hull.max))));
   row.append(el('span','debrief-row__label ak-label','Hull wear'),wear,button,el('small','debrief-row__note',''));
  }else row.append(el('span','debrief-row__label ak-label','Faction XP ready'),button);
  progress.append(row);
 }
 const sp=el('div','run-ledger');
 const spRow=el('div','run-sp');spRow.append(el('span','ak-label','SheeT Points'));const points=el('strong','','—');points.id='run-points';spRow.append(points);
 const balanceRow=el('div','run-sp');balanceRow.append(el('span','ak-label','SP balance'));const balance=el('strong','','—');balance.id='run-balance';balanceRow.append(balance);
 // A support reference, not a headline: the first block of the flight id, small and copyable.
 const id=el('code','',runId?String(runId).slice(0,8).toUpperCase():'');id.id='run-id';id.hidden=!!stats.guest||!runId;id.title=runId||'';if(id.dataset)id.dataset.nativeTouch='';
 const status=el('p','',' ');status.id='run-save-status';status.setAttribute('role','status');
 spRow.hidden=balanceRow.hidden=!receipt;sp.append(spRow,balanceRow,status,id);progress.append(sp);

 // ── Beat 5 · the grade ──
 const grade=gradeOf(stats,outcome);
 let medal=null;
 if(grade){
  medal=el('section','debrief__beat debrief-grade');medal.dataset.beat='grade';medal.dataset.grade=grade.letter;
  const mark=el('div','debrief-grade__mark');
  mark.append(el('span','ak-label','Grade'),el('strong','ak-display',grade.letter));
  mark.setAttribute('aria-label','Grade '+grade.letter+', '+grade.points+' of 4');
  const list=el('ul','debrief-grade__checks');
  for(const check of grade.checks){
   const item=el('li','',check.label);item.dataset.met=String(check.met);
   list.append(item);
  }
  medal.append(mark,list);
 }

 // ── The buttons: three, always in the same places. A guest's flight continues from its
 // checkpoint like a member's, so it says "Fly again" too. ──
 const actions=el('div','run-actions ak-actions');
 const again=el('button','ak-btn ak-btn--primary primary','Fly again');again.dataset.restart='';again.dataset.action='again';
 const hangar=el('button','ak-btn','Hangar');hangar.dataset.action='hangar';
 const universe=el('button','ak-btn','Return to Universe');universe.dataset.action='universe';
 actions.append(again,hangar,universe);
 let signIn=null;
 if(stats.onlineGuest){
  signIn=el('button','ak-btn ak-btn--quiet run-signin','Sign in to keep this');signIn.dataset.action='signin';
  signIn.onclick=()=>location.assign('/api/sheet/login');
 }
 const body=el('div','debrief__body');
 body.append(run,haul,progress);if(medal)body.append(medal);
 const foot=el('footer','debrief__foot');
 foot.append(actions);if(signIn)foot.append(signIn);
 const panel=el('div','debrief__panel ak-panel ak-panel--strong ak-panel--flush');
 panel.append(body,foot);
 const skip=el('p','debrief__skip ak-label','Tap to skip');skip.setAttribute('aria-hidden','true');
 card.append(head,bay,panel,skip);
 host.replaceChildren(card);host.hidden=false;
 document.getElementById('startScreen').style.display='none';
 // A lost flight banks nothing to sell: say why it ended instead.
 const fallback=why?why[1]:kept&&stats.loot>0?null:outcome==='death'||outcome==='abandoned'?'Nothing from this flight was banked.':null;
 updateFlightReceipt(receipt,runId,stats.onlineGuest?'Sign in to save banked loot and progress to your profile.':stats.guest?'Offline flight · No account rewards.':note||fallback);
 again.focus({preventScroll:true});
 body.scrollTop=0;
 stageDebrief(host,card,{outcome,tone:info.tone,member:!stats.guest&&!!stats.hull,wreck:outcome==='death'});
 return host;
}
export function bossesBeaten(stats){
 const visits=Array.isArray(stats?.visits)?stats.visits:[];
 return (Number(stats?.bossesDown)||0)+visits.filter(v=>Number(v?.shards)>0).length;
}
// Boss loot waiting for the faction and hull wear to repair, when the server settled this flight.
export function nextSteps(stats,kept){
 if(!kept||stats.guest)return [];
 const visits=Array.isArray(stats.visits)?stats.visits:[],steps=[];
 const crystals=(stats.bossLoot?.crystals||0)+visits.reduce((n,v)=>n+(v?.loot?.crystals||0),0),fxp=(stats.bossLoot?.fxp||0)+visits.reduce((n,v)=>n+(v?.loot?.fxp||0),0);
 if(crystals)steps.push({action:'deposit',tone:'gold',label:'Deposit '+fmt(crystals)+' '+(crystals===1?'crystal':'crystals')+' · +'+fmt(fxp)+' FXP'});
 const hull=stats.hull;
 if(hull&&hull.max>0&&hull.wear>0)steps.push({action:'repair',tone:'',label:'Repair hull · '+(hull.max-hull.wear)+'/'+hull.max});
 return steps;
}
export function updateFlightReceipt(receipt,runId,note=null){
 const host=document.getElementById('flightReport'),status=host.querySelector('#run-save-status');
 if(!status)return;
 if(receipt?.status==='saved'){
  for(const row of host.querySelectorAll?.('.run-sp')||[])row.hidden=false;
  host.querySelector('#run-points').textContent='+'+receipt.points.toLocaleString()+' SP';
  host.querySelector('#run-balance').textContent=receipt.balance.toLocaleString()+' SP';
  status.textContent='✓ SP saved to your account';
 }else if(receipt?.status==='pending'){status.textContent='Saving SP…';}
 else {status.textContent=note||(runId?'Sell banked shards in Inventory Station. 200 shards earn 1 SP.':'Connection interrupted.');}
}
export function closeFlightReport(){
 const host=document.getElementById('flightReport');host.hidden=true;host.replaceChildren();
 endDebrief();
 document.getElementById('startScreen').style.display='flex';
 // The hub frames its ship again now that it is back on screen.
 try{globalThis.dispatchEvent?.(new Event('resize'));}catch{}
}
// Test builds only: draw a debrief from given figures, so every outcome can be captured without
// a server. The production build resolves the condition to false and drops this.
if(import.meta.env?.MODE==='test')globalThis.__debrief=renderFlightReport;
