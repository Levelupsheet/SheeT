// Flight report. Local flights never write account scores or earn SP; verified
// flights show SP only after the server returns a saved receipt.
const OUTCOMES={
 extracted:{title:'Extraction complete',kicker:'Loot secured',tone:'win'},
 completed:{title:'Campaign complete',kicker:'Eclipse Engine defeated',tone:'win'},
 timeout:{title:'Time expired',kicker:'Cargo banked · checkpoint unchanged',tone:'neutral'},
 death:{title:'Ship disabled',kicker:'Shards lost',tone:'loss'},
 abandoned:{title:'Flight abandoned',kicker:'Shards lost',tone:'loss'},
 interrupted:{title:'Flight interrupted',kicker:'Connection lost',tone:'loss'}
};
// Why an unsaved flight ended, in the pilot's words. The server decides; this only explains.
const WHY={
 away:['Away too long','The game was in the background past the pause limit, so this flight could not be saved.'],
 pauses:['No pauses left','The game went to the background with no pauses left, so this flight could not be saved.'],
 hidden:['Game in background','The game went to the background, so this flight could not be saved.'],
 connection:['Connection lost','The connection did not come back in time, so this flight could not be saved.']
};
const fmt=n=>Number(n||0).toLocaleString();
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
export function renderFlightReport({level,outcome,runId,receipt,stats={},records=null,note=null}){
 const host=document.getElementById('flightReport');
 document.body.classList.remove('playing');
 const info=OUTCOMES[outcome]||OUTCOMES.interrupted,kept=(!stats.guest||stats.onlineGuest)&&['extracted','completed','timeout'].includes(outcome);
 const why=outcome==='interrupted'?WHY[stats.reason]||WHY.connection:null;
 const card=el('section','run-results');card.dataset.outcome=outcome;card.dataset.tone=info.tone;
 card.append(el('div','run-kicker',stats.guest?'SHEETY ABYSS · GUEST FLIGHT':'SHEETY ABYSS · '+(why?why[0]:info.kicker).toUpperCase()));
 card.append(el('h1','',stats.guest&&outcome==='death'?'Flight ended':stats.destroyed&&outcome==='death'?'Ship destroyed':info.title));
 const loot=el('div','run-loot');
 loot.append(el('span','run-loot-label',stats.guest&&!stats.onlineGuest?'Shards collected':kept?'Shards banked':'Shards lost'));
 const lootCount=stats.guest||kept?stats.loot:(stats.lootLost??stats.loot);
 const lootValue=el('strong','run-loot-value',(kept?'+':'')+fmt(lootCount));if(!Number(lootCount)&&lootValue.dataset)lootValue.dataset.none='';loot.append(lootValue);
 card.append(loot);
 if(stats.destroyed&&!stats.guest&&outcome==='death')card.append(el('p','run-records','The singularity took this hull and everything aboard. Roll a free replacement in the hangar, then continue from this stage or start over at Stage 1.'));
 if(outcome==='timeout'&&stats.lootLost)card.append(el('p','run-records','Unsecured boss shards lost · '+fmt(stats.lootLost)));
 const metrics=el('div','run-metrics');
 const metric=(label,value,id)=>{const m=el('div');m.append(el('span','',label));const b=el('b','',value);if(id)b.id=id;m.append(b);metrics.append(m);};
 metric('Score',fmt(stats.score));metric('Stage',String(level),'run-level');
 metric('Time',stats.seconds?Math.floor(stats.seconds/60)+':'+String(stats.seconds%60).padStart(2,'0'):'—');
 metric('Enemies',fmt(stats.kills));metric('Accuracy',stats.shots?Math.min(100,Math.round(stats.hits/stats.shots*100))+'%':'—');
 // Bosses beaten anywhere on the route: guardians and majors in space, and each planet's boss
 // (a visit's receipt carries its boss crystal only when that boss fell).
 metric('Bosses',String(bossesBeaten(stats)));
 card.append(metrics);
 const next=nextSteps(stats,kept);
 const extra=reportExtras(stats,outcome,kept,next);
 if(extra)card.append(extra);
 if(stats.modules?.length)card.append(el('p','run-records','Installed · '+stats.modules.join(' · ')));
 if(stats.bonus&&['death','extracted','timeout','completed'].includes(outcome))card.append(el('p','run-records','Boss cache · +'+fmt(stats.bonus)+' hull XP'));
 if(records){const r=el('p','run-records',records.newBest?'★ New personal best on this device':'Best on this device: '+fmt(records.best));card.append(r);}
 const sp=el('div','run-ledger');
 const spRow=el('div','run-sp');spRow.append(el('span','','SheeT Points'));const points=el('strong','','—');points.id='run-points';spRow.append(points);
 const balanceRow=el('div','run-sp');balanceRow.append(el('span','','SP balance'));const balance=el('strong','','—');balance.id='run-balance';balanceRow.append(balance);
 // A support reference, not a headline: the first block of the flight id, small and copyable.
 const id=el('code','',runId?String(runId).slice(0,8).toUpperCase():'');id.id='run-id';id.hidden=!!stats.guest||!runId;id.title=runId||'';if(id.dataset)id.dataset.nativeTouch='';
 const status=el('p','',' ');status.id='run-save-status';status.setAttribute('role','status');
 spRow.hidden=balanceRow.hidden=!receipt;sp.append(spRow,balanceRow,id,status);card.append(sp);
 const actions=el('div','run-actions');
 // Three buttons, always in the same places. A guest's flight continues from its checkpoint
 // like a member's, so it says "Fly again" too.
 const again=el('button','primary','Fly again');again.dataset.restart='';again.dataset.action='again';
 const hangar=el('button','','Hangar');hangar.dataset.action='hangar';
 const universe=el('button','','Return to Universe');universe.dataset.action='universe';
 actions.append(again,hangar,universe);
 let signIn=null;
 if(stats.onlineGuest){
  signIn=el('button','run-signin','Sign in to keep this');signIn.dataset.action='signin';
  signIn.onclick=()=>location.assign('/api/sheet/login');
 }
 // What to do with what this flight brought home, one tap away.
 if(next.length){
  const row=el('div','run-next');
  for(const step of next){const b=el('button',step.tone,step.label);b.dataset.action=step.action;row.append(b);}
  card.append(row);
 }
 card.append(actions);
 if(signIn)card.append(signIn);
 host.replaceChildren(card);host.hidden=false;
 document.getElementById('startScreen').style.display='none';
 // A lost flight banks nothing to sell: say why it ended instead.
 const fallback=why?why[1]:kept&&stats.loot>0?null:outcome==='death'||outcome==='abandoned'?'Nothing from this flight was banked.':null;
 updateFlightReceipt(receipt,runId,stats.onlineGuest?'Sign in to save banked loot and progress to your profile.':stats.guest?'Offline flight · No account rewards.':note||fallback);
 again.focus({preventScroll:true});
 card.scrollTop=0;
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
// What the sortie brought home beyond shards: planet salvage, race places, boss loot
// for the faction vault and the state of the hull. All figures are the server's.
export function reportExtras(stats,outcome,kept,next=nextSteps(stats,kept)){
 const lines=[];
 const add=(text,tone,sub)=>{const p=el('p','',text);if(tone&&p.dataset)p.dataset.tone=tone;if(sub)p.append(el('small','',sub));lines.push(p);};
 const visits=Array.isArray(stats.visits)?stats.visits:[];
 const parts=visits.reduce((n,v)=>n+(Array.isArray(v?.items)?v.items.length:0),0),crystals=visits.reduce((n,v)=>n+(v?.shards||0),0);
 if(visits.length)add('Planet cargo · '+[crystals?fmt(crystals)+' boss '+(crystals===1?'crystal':'crystals'):'',parts?fmt(parts)+' '+(parts===1?'part':'parts'):''].filter(Boolean).join(' · ')||'Planet visited · nothing recovered',
  'planet',kept?'':'Kept. It was banked when you boarded.');
 const races=Array.isArray(stats.races)?stats.races:[];
 if(races.length)add('Wormhole race · '+races.map(r=>'P'+r).join(', ')+' of 6','race','Wave skipped · '+races.map(r=>Math.max(15,105-r*15)+'%').join(', '));
 // Boss loot and hull wear are offered as buttons (nextSteps) when the flight was settled;
 // an unsettled flight changes neither, so it says nothing about them.
 void next;
 if(!lines.length)return null;
 const box=el('div','run-extra');box.append(...lines);return box;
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
 document.getElementById('startScreen').style.display='flex';
}
