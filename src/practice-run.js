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
const fmt=n=>Number(n||0).toLocaleString();
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
export function renderFlightReport({level,outcome,runId,receipt,stats={},records=null,note=null}){
 const host=document.getElementById('flightReport');
 document.body.classList.remove('playing');
 const info=OUTCOMES[outcome]||OUTCOMES.interrupted,kept=(!stats.guest||stats.onlineGuest)&&['extracted','completed','timeout'].includes(outcome);
 const card=el('section','run-results');card.dataset.outcome=outcome;card.dataset.tone=info.tone;
 card.append(el('div','run-kicker',stats.guest?'SHEETY ABYSS · GUEST FLIGHT':'SHEETY ABYSS · '+info.kicker.toUpperCase()));
 card.append(el('h1','',stats.guest&&outcome==='death'?'Flight ended':stats.destroyed&&outcome==='death'?'Ship destroyed':info.title));
 const loot=el('div','run-loot');
 loot.append(el('span','run-loot-label',stats.guest&&!stats.onlineGuest?'Shards collected':kept?'Shards banked':'Shards lost'));
 const lootValue=el('strong','run-loot-value',(kept?'+':'')+fmt(stats.guest||kept?stats.loot:(stats.lootLost??stats.loot)));loot.append(lootValue);
 card.append(loot);
 if(stats.destroyed&&!stats.guest&&outcome==='death')card.append(el('p','run-records','The singularity took this hull and everything aboard. Roll a free replacement in the hangar, then continue on this level or start a new game at Level 1.'));
 if(outcome==='timeout'&&stats.lootLost)card.append(el('p','run-records','Unsecured boss shards lost · '+fmt(stats.lootLost)));
 const metrics=el('div','run-metrics');
 const metric=(label,value,id)=>{const m=el('div');m.append(el('span','',label));const b=el('b','',value);if(id)b.id=id;m.append(b);metrics.append(m);};
 metric('Score',fmt(stats.score));metric('Stage reached',String(level),'run-level');
 metric('Enemies destroyed',fmt(stats.kills));metric('Accuracy',stats.shots?Math.min(100,Math.round(stats.hits/stats.shots*100))+'%':'—');
 metric('Bosses defeated',String(stats.bossesDown||0));metric('Flight time',stats.seconds?Math.floor(stats.seconds/60)+':'+String(stats.seconds%60).padStart(2,'0'):'—');
 card.append(metrics);
 if(stats.modules?.length)card.append(el('p','run-records','Installed · '+stats.modules.join(' · ')));
 if(stats.bonus&&['death','extracted','timeout','completed'].includes(outcome))card.append(el('p','run-records','Boss cache · +'+fmt(stats.bonus)+' hull XP'));
 if(records){const r=el('p','run-records',records.newBest?'★ New personal best on this device':'Best on this device: '+fmt(records.best));card.append(r);}
 const sp=el('div','run-ledger');
 const spRow=el('div','run-sp');spRow.append(el('span','','SheeT Points'));const points=el('strong','','—');points.id='run-points';spRow.append(points);
 const balanceRow=el('div','run-sp');balanceRow.append(el('span','','SP balance'));const balance=el('strong','','—');balance.id='run-balance';balanceRow.append(balance);
 const id=el('code','',runId||'');id.id='run-id';id.hidden=!!stats.guest;
 const status=el('p','',' ');status.id='run-save-status';status.setAttribute('role','status');
 spRow.hidden=balanceRow.hidden=!receipt;sp.append(spRow,balanceRow,id,status);card.append(sp);
 const actions=el('div','run-actions');
 const again=el('button','primary',stats.guest?'Restart game':'Fly again');again.dataset.restart='';again.dataset.action='again';
 const hangar=el('button','','Hangar');hangar.dataset.action='hangar';
 if(stats.onlineGuest){
  const link=el('button','primary','Sign in & save');
  link.onclick=()=>location.assign('/api/sheet/login');
  actions.append(link);
 }
 if(stats.onlineGuest)hangar.hidden=true;actions.append(again,hangar);card.append(actions);
 host.replaceChildren(card);host.hidden=false;
 document.getElementById('startScreen').style.display='none';
 updateFlightReceipt(receipt,runId,stats.onlineGuest?'Sign in to save banked loot and progress to your profile.':stats.guest?'Offline flight · No account rewards.':note);
 again.focus({preventScroll:true});
 return host;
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
