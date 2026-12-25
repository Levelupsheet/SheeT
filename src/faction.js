// Hangar faction panel. The server owns everything shown here: which side the pilot
// flies for, what waits in their vault and what it is worth. Nothing is inferred locally
// and a deposit carries no amount; see Ondapulse- server/abyss-faction-store.js.
import {askPilot} from './pilot-dialog.js';

const $=id=>document.getElementById(id);
const fmt=n=>Number(n||0).toLocaleString('en-US');
export const FACTION_LOOK=Object.freeze({
 concord:{tone:'concord',mark:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4.2a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6Zm0 3.3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z'},
 dominion:{tone:'dominion',mark:'M12 1.5 21.5 8v8L12 22.5 2.5 16V8Zm0 3.7L6 9.3v5.4l6 4.1 6-4.1V9.3Zm0 2.6 3.4 5.4L12 16.9l-3.4-3.7Z'}
});
const ROMAN=['','I','II','III','IV','V','VI','VII','VIII','IX'];
export const typeLabel=n=>n>39?'Type '+n:'Type '+'X'.repeat(Math.floor(n/10))+ROMAN[n%10];
function crest(id,size=22){
 const look=FACTION_LOOK[id];if(!look)return '';
 return '<svg viewBox="0 0 24 24" width="'+size+'" height="'+size+'" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+look.mark+'"/></svg>';
}
// A standings row is trusted only if it is one of the two known sides with whole numbers.
function standingFor(board,id){
 const row=board?.standings?.find?.(r=>r?.id===id);
 if(!row||!Number.isSafeInteger(row.total)||!Number.isSafeInteger(row.level)||row.level<1||
    !Number.isSafeInteger(row.levelInto)||!Number.isSafeInteger(row.levelNeed)||row.levelNeed<1)return null;
 return row;
}
export function vaultLabel(vault){
 const n=vault?.crystals||0;
 return n?fmt(n)+' boss '+(n===1?'crystal':'crystals')+' · +'+fmt(vault.fxp)+' FXP':'';
}

let state=null;
// `data` is the profile answer. `post(action,extra)` resolves with the server's answer or
// throws an Error carrying its message. `changed()` re-reads the profile afterwards.
export function paintFaction(data,{post,changed,busy=()=>false,say=()=>{}}={}){
 const strip=$('faction-strip');
 if(!strip)return;
 const board=data?.factions;
 const open=data?.signedIn===true&&Array.isArray(board?.factions)&&board.factions.length===2&&Array.isArray(board.standings);
 strip.hidden=!open;
 if(!open){state=null;return;}
 state={board,mine:data.faction||null,vault:data.vault||{crystals:0,fxp:0},post,changed,busy,say,hasShip:Boolean(data.ship)};
 paint();
}
export function hideFaction(){const strip=$('faction-strip');if(strip)strip.hidden=true;state=null;}

function paint(){
 if(!state)return;
 const {board,mine,vault}=state;
 const openButton=$('faction-open'),deposit=$('faction-deposit'),name=$('faction-name'),line=$('faction-line'),bar=$('faction-bar'),mark=$('faction-crest');
 const strip=$('faction-strip');
 strip.dataset.faction=mine?.id||'none';
 const waiting=vaultLabel(vault);
 if(mine){
  const row=standingFor(board,mine.id);
  name.textContent=mine.name;
  line.textContent=(row?'Level '+row.level+' · ':'')+'You gave '+fmt(mine.contributed)+' FXP';
  if(mark)mark.innerHTML=crest(mine.id);
  if(bar){bar.hidden=!row;if(row){bar.max=row.levelNeed;bar.value=row.levelInto;}}
  // The hangar offers the deposit only when there is loot; the sheet always explains it.
  // After a deposit the button stays where it was and says what it did, so nothing below it moves.
  deposit.hidden=!vault.crystals&&!state.done;
  deposit.disabled=!vault.crystals||state.busy();
  deposit.textContent=vault.crystals?'Deposit '+waiting:state.done||'';
  if(deposit.dataset){if(vault.crystals)delete deposit.dataset.done;else deposit.dataset.done='';}
  openButton.setAttribute('aria-label',mine.name+', faction standings');
 }else{
  name.textContent='Choose';
  line.textContent=waiting?waiting.replace(' · ',' waiting · '):'Pledge to The Concord or The Dominion';
  if(mark)mark.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2 3 7v10l9 5 9-5V7Zm0 2.3 6.9 3.8L12 11.9 5.1 8.1Z"/></svg>';
  if(bar)bar.hidden=true;
  deposit.hidden=true;
  openButton.setAttribute('aria-label','Choose your faction');
 }
}

function standingsNote(board){
 const [a,b]=['concord','dominion'].map(id=>standingFor(board,id));
 if(!a||!b||!(a.total+b.total))return 'No crystals deposited yet. The first deposit takes the lead.';
 if(a.total===b.total)return 'The war is level at '+fmt(a.total)+' FXP each.';
 const lead=a.total>b.total?a:b,trail=lead===a?b:a;
 return lead.name+' leads by '+fmt(lead.total-trail.total)+' FXP.';
}
function card(faction){
 const {board,mine}=state,row=standingFor(board,faction.id);
 const box=document.createElement('article');
 box.className='faction-card ak-scope-'+faction.id;box.dataset.faction=faction.id;
 if(mine?.id===faction.id)box.dataset.mine='true';
 const head=document.createElement('header');
 head.innerHTML='<i class="faction-crest">'+crest(faction.id,30)+'</i>';
 const title=document.createElement('h3');title.textContent=faction.name;
 head.append(title);
 if(mine?.id===faction.id){const tag=document.createElement('span');tag.className='faction-tag';tag.textContent='Your faction';head.append(tag);}
 const creed=document.createElement('p');creed.className='faction-creed';creed.textContent=faction.creed||'';
 box.append(head,creed);
 if(row){
  const type=Math.floor(row.level/5);
  const stat=document.createElement('p');stat.className='faction-stat';
  stat.textContent='Level '+row.level+(type?' · '+typeLabel(type):'')+' · '+fmt(row.total)+' FXP';
  const bar=document.createElement('progress');bar.max=row.levelNeed;bar.value=row.levelInto;
  bar.setAttribute('aria-label',faction.name+' progress to level '+(row.level+1));
  const next=document.createElement('small');
  next.textContent=fmt(row.levelNeed-row.levelInto)+' FXP to level '+(row.level+1)+' · '+typeLabel(type+1)+' at level '+row.nextTypeLevel;
  box.append(stat,bar,next);
 }
 if(!mine){
  const pledge=document.createElement('button');
  pledge.type='button';pledge.className='ak-btn ak-btn--primary ak-btn--block primary';pledge.textContent='Pledge to '+faction.name;
  pledge.disabled=!state.hasShip||state.busy();
  pledge.onclick=()=>join(faction);
  box.append(pledge);
 }else if(mine.id===faction.id){
  const gave=document.createElement('p');gave.className='faction-gave';gave.textContent='You have given '+fmt(mine.contributed)+' FXP.';
  box.append(gave);
 }
 return box;
}
function paintSheet(){
 if(!state)return;
 const {board,mine,vault}=state;
 $('faction-title').textContent=mine?mine.name:'Choose your faction';
 $('faction-kicker').textContent=mine?'Your faction':'Two sides · one Abyss';
 $('faction-note').textContent=standingsNote(board)+(mine?'':state.hasShip?' Your choice is permanent.':' Claim your first ship, then choose. The choice is permanent.');
 const [a,b]=['concord','dominion'].map(id=>standingFor(board,id));
 const war=$('faction-war');
 if(war){
  const total=(a?.total||0)+(b?.total||0);
  war.hidden=!a||!b;
  // Even split until the first crystal lands; never show an empty side as zero width.
  const share=total?Math.min(94,Math.max(6,Math.round(100*a.total/total))):50;
  // The split is a custom property set through the CSSOM: no style attribute in markup.
  war.innerHTML='<i></i><span>The Concord '+(total?Math.round(100*(a?.total||0)/total):50)+'%</span><span>'+(total?100-Math.round(100*(a?.total||0)/total):50)+'% The Dominion</span>';
  war.style.setProperty('--share',share+'%');
 }
 $('faction-cards').replaceChildren(...board.factions.map(card));
 const top=$('faction-top'),pilots=Array.isArray(board.pilots)?board.pilots.filter(p=>typeof p?.pilot==='string'&&FACTION_LOOK[p.faction]&&Number.isSafeInteger(p.value)).slice(0,10):[];
 $('faction-top-title').hidden=!pilots.length;
 top.hidden=!pilots.length;
 top.replaceChildren(...pilots.map(p=>{
  const item=document.createElement('li');item.dataset.faction=p.faction;
  const rank=document.createElement('b');rank.textContent='#'+p.rank;
  const who=document.createElement('bdi');who.textContent=p.pilot;
  const value=document.createElement('span');value.textContent=fmt(p.value)+' FXP';
  item.append(rank,who,value);return item;
 }));
 const act=$('faction-sheet-deposit');
 if(act){
  act.hidden=!mine;
  act.disabled=!vault.crystals||state.busy();
  act.textContent=vault.crystals?'Deposit '+vaultLabel(vault):'No boss loot to deposit';
 }
}
async function join(faction){
 if(!state||state.busy())return;
 const ok=await askPilot('Pledge to '+faction.name+'?','This choice is permanent. Every boss crystal you deposit will count for '+faction.name+'.','Pledge to '+faction.name);
 if(!ok||!state)return;
 const status=$('faction-status');
 try{
  const answer=await state.post('joinFaction',{faction:faction.id});
  state.mine=answer.faction;if(answer.vault)state.vault=answer.vault;
  if(status)status.textContent='You fly for '+answer.faction.name+'.';
  state.say('You fly for '+answer.faction.name);
 }catch(e){if(status)status.textContent=e.message||'Could not join. Try again.';}
 paint();paintSheet();
 state?.changed?.();
}
// The hub offers the side a new pilot picked in the bay. Same rule and the same permanent-choice
// confirm as the sheet's button; false when a pledge is not possible right now.
export function pledgeTo(id){
 const faction=state?.board?.factions?.find(f=>f.id===id);
 if(!faction||state.mine||!state.hasShip||state.busy())return false;
 void join(faction);return true;
}
export async function depositLoot(){
 if(!state?.mine||!state.vault.crystals||state.busy())return null;
 const status=$('faction-status'),button=$('faction-deposit');
 // Progress is said on the button itself; the line under it only changes for news worth a line.
 if(button){button.disabled=true;button.textContent='Depositing…';}
 try{
  const answer=await state.post('depositLoot');
  const d=answer.deposited||{crystals:0,fxp:0};
  state.mine=answer.faction||state.mine;state.vault=answer.vault||{crystals:0,fxp:0};
  // Keep the open board in step without waiting for the next profile read.
  if(answer.standing&&state.board?.standings){
   const others=state.board.standings.filter(r=>r.id!==answer.standing.id);
   state.board={...state.board,standings:[answer.standing,...others].sort((x,y)=>y.total-x.total)};
  }
  const up=d.levels?' · '+state.mine.name+' reached level '+answer.standing?.level:'';
  const types=d.types?.length?' · '+typeLabel(d.types.at(-1))+' civilization':'';
  const text=d.fxp?'+'+fmt(d.fxp)+' FXP for '+state.mine.name+up+types:'Nothing new to deposit.';
  if(d.fxp)state.done='Deposited · +'+fmt(d.fxp)+' FXP';
  if(status&&(!d.fxp||up||types)){status.textContent=text;status.dataset.tone=d.fxp?'win':'';}
  if(d.fxp)state.say(text,true);
  paint();if($('factionSheet')?.open)paintSheet();
  state.changed?.();
  return answer;
 }catch(e){
  if(status)status.textContent=e.message||'Deposit failed. Your loot is still in the vault.';
  paint();return null;
 }
}
const sheet=$('factionSheet');
$('faction-open')?.addEventListener('click',()=>{
 if(!state||!sheet)return;
 paintSheet();
 try{sheet.showModal();}catch{sheet.setAttribute('open','');}
});
$('faction-deposit')?.addEventListener('click',()=>{void depositLoot();});
$('faction-sheet-deposit')?.addEventListener('click',()=>{void depositLoot();});
