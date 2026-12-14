// The browser retains only a recovery handle. All verified state lives on the flight service.
import {send} from './authority-client.js';
import {playExtractCharge,playExtractDone} from './audio.js';
import {TICK_HZ} from './abyss-simulation.js';
const handle='abyss-expedition-v1';
const enabled=import.meta.env?.VITE_ABYSS_PLANET==='1';
const remember=value=>{try{if(value)sessionStorage.setItem(handle,JSON.stringify(value));else sessionStorage.removeItem(handle);}catch{}};
export async function recoverVisit(){
 if(!enabled)return;
 let info;
 try{info=JSON.parse(sessionStorage.getItem(handle));}catch{}
 if(!info?.runId)return;
 try{
  const v=await send({...info,op:'resume'});
  return await expedition(info,v.ship,v.state.player.heavy?'warden':'scout');
 }catch(error){
  if([401,403,404,409].includes(error.status)){remember(null);return;}
  throw error;
 }
}
export async function takeOff(session,ship,stage,loadout,rise){
 const info={action:'planet',runId:session.state.runId,stage};
 if(info.runId){
  remember(info);
  try{await send({...info,op:'land',loadout});}
  catch(error){
   // A lost response can follow a successful landing. Ask the server before resuming.
   try{const result=await send({...info,op:'abort'});remember(null);return result.space;}
   catch{if(error.status>=400&&error.status<500){remember(null);return session.state;}throw error;}
  }
 }
 playExtractCharge();
 return expedition(info,ship,loadout,rise());
}
function expedition(info,ship,loadout,rising=Promise.resolve()){
 return new Promise((resolve,reject)=>{
  const frame=document.createElement('iframe'),url=new URL('/orbit/planet.html',location.origin);
  for(const [k,v] of Object.entries({stage:info.stage,hull:ship.shipNum,paint:ship.color,loadout,run:info.runId}))if(v)url.searchParams.set(k,v);
  if(new URLSearchParams(location.search).get('backend')==='webgl')url.searchParams.set('backend','webgl');
  frame.title='Kestrel IX expedition';frame.allow='gamepad; fullscreen';frame.className='planet-surface';
  let settled=false;
  function close(space,error){
   if(settled)return;
   settled=true;clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();
   if(error){reject(error);return;}
   remember(null);playExtractDone();resolve(space);
  }
  async function rollback(){
   if(settled)return;
   try{close(info.runId?(await send({...info,op:'abort'})).space:null);}
   catch(error){close(null,error);}
  }
  function receive(e){
   if(e.source!==frame.contentWindow||e.origin!==location.origin)return;
   switch(e.data?.type){
    case 'k9-ready':clearTimeout(timer);break;
    case 'k9-entry':playExtractDone();break;
    case 'k9-ascent':playExtractCharge();break;
    case 'k9-space':
     if(info.runId&&e.data.space?.runId!==info.runId)return;
     close(e.data.space);break;
   }
  }
  frame.style.visibility='hidden';
  const timer=setTimeout(rollback,20000);
  // Fetch the entry page and dependency graph during the existing extraction rise.
  rising.then(()=>{if(!settled){frame.style.visibility='visible';frame.focus();}},rollback);
  window.addEventListener('message',receive);frame.onerror=rollback;frame.src=url.href;
  document.body.append(frame);
 });
}
export function routes(extract,land,advance){
 const card=document.createElement('section');card.className='planet-route';card.hidden=true;
 card.innerHTML='<small></small><h2>Kestrel IX</h2><p>Refinery · Standard · Vent flares. Defeat the Keeper and extract its epic core at your ship.</p><select aria-label="Suit"><option value="scout">Scout · Fast · 120 HP</option><option value="warden">Warden · Armored · 155 HP</option></select><button type="button" class="go">Land</button><div><button type="button">Continue</button><button type="button">Extract</button></div>';
 document.body.append(card);
 const [go,next,exit]=card.querySelectorAll('button'),kit=card.querySelector('select');
 let last=0,hidden=0,clock='';
 next.onclick=()=>{hidden=last;card.hidden=true;advance();};
 exit.onclick=()=>{card.hidden=true;extract();};
 go.onclick=()=>{hidden=last;card.hidden=true;land(last,kit.value);};
 for(const event of ['pointerdown','pointerup','click'])card.addEventListener(event,e=>e.stopPropagation());
 return {
  update(s,solo,guest,paused){
   const e=s.encounter;
   card.hidden=paused||!e||e.phase!=='choice'||!!s.extract||e.cleared===hidden;
   if(card.hidden)return;
   last=e.cleared;
   const eligible=enabled&&solo&&!s.coop;
   for(const item of [kit,go,card.querySelector('p')])item.hidden=!eligible;
   card.querySelector('h2').textContent=eligible?'Kestrel IX':'Stage '+last+' secured';
   const msg=(guest?'Practice':'Flight '+last)+'  /  Next wave in '+Math.ceil((e.until-s.tick)/TICK_HZ)+'s';
   if(msg!==clock){clock=msg;card.querySelector('small').textContent=msg;}
   exit.disabled=!s.extractReady;
  },
  dispose(){card.remove();}
 };
}
