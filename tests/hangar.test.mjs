import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES_VERSION} from '../src/abyss-simulation.js';

function mockHangar(){
 const nodes=new Map();
 function element(id){
  if(nodes.has(id))return nodes.get(id);
  const e={style:{},dataset:{},children:[],classList:{add(){},remove(){}},
   setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];},addEventListener(type,fn){this['on'+type]=fn;},
   append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},
   showModal(){this.open=true;},close(value){this.open=false;this.returnValue=value;this.onclose?.();},remove(){}};
  nodes.set(id,e);return e;
 }
 // The confirm sheet a re-roll opens: found by its open dialog, answered by its button's label.
 element.answer=async label=>{
  for(let i=0;i<20;i++){
   await new Promise(resolve=>setImmediate(resolve));
   const all=[...nodes.values()],sheet=all.find(e=>e.open&&typeof e.className==='string'&&e.className.includes('pilot-dialog'));
   if(!sheet)continue;
   const button=all.filter(e=>e.textContent===label).at(-1);
   assert.ok(button,'the confirm offers "'+label+'"');
   button.onclick();return sheet;
  }
  assert.fail('no confirm sheet opened');
 };
 globalThis.document={body:element('body'),getElementById:element,querySelector:element,createElement:()=>element(Symbol())};
 return element;
}

test('guest rolls and rerolls require no claims or account writes',async()=>{
 const element=mockHangar(),requests=[];
 globalThis.location={search:''};
 globalThis.matchMedia=()=>({matches:true});
 globalThis.fetch=async(url,opts)=>{
  requests.push([url,opts?.method||'GET']);
  return {ok:true,json:async()=>({signedIn:false})};
 };
 const game=await import('../src/shipSelector.js?guest');
 await new Promise(resolve=>setImmediate(resolve));
 const roll=element('spin-button');
 assert.equal(roll.hidden,false);
 assert.equal(element('wing-mode').disabled,true);
 assert.equal(element('wing-mode').textContent,'Sign in for co-op');
 assert.equal(game.getSelectedShip(),null);
 for(let i=0;i<3;i++){
  if(i===1){
   // A re-roll would discard the ship in hand, so it asks; Cancel keeps the ship and the roll.
   const kept=game.getGuestShip(),asked=roll.onclick();
   const sheet=await element.answer('Cancel');await asked;
   assert.match(sheet['aria-label'],/^Replace (Lancet|Halberd|Aurora)-class Hull 0[123]\?$/);
   assert.equal(game.getGuestShip(),kept);assert.match(roll.textContent,/2 left$/);
  }
  const rolling=roll.onclick();
  if(i)await element.answer('Roll again');
  await rolling;
  assert.ok(game.getGuestShip()?.image);
  assert.equal(game.getSelectedShip(),game.getGuestShip());
  assert.equal(game.claimedShip,null);
  assert.equal(game.rewardFlightsEnabled(),false);
  assert.equal(element('startButton').disabled,false);
  assert.equal(element('startButton').textContent,'Play as guest');
  assert.equal(element('progression').hidden,true);
 }
 assert.equal(roll.disabled,true);
 const last=game.getGuestShip();
 await roll.onclick();assert.equal(game.getGuestShip(),last);
 assert.deepEqual(requests,[['/api/sheet/profile','GET']]);
});

test('ship tap, disabled hull selection, repair and XP progress',async()=>{
 const element=mockHangar();
 const ships=[1,2].map(shipNum=>({shipNum,color:'blue',progress:{level:3,xp:1301,next:1500,cost:25,gear:0,stage:3,saved:true,disabled:shipNum===2}}));
 const profile={ship:ships[0],ownedShips:ships,signedIn:true,rulesVersion:RULES_VERSION,rewardsEnabled:true,shards:295};
 const actions=[];
 globalThis.fetch=async(url,opts)=>{
  if(opts.method==='POST'){
   const {action,ship}=JSON.parse(opts.body);
   actions.push(action);
   if(action==='select')profile.ship=ships[ship.shipNum-1];
   if(action==='repair'){profile.ship.progress.disabled=false;profile.shards-=25;}
  }
  return {ok:true,json:async()=>profile};
 };
 await import('../src/shipSelector.js');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(element('wing-mode').disabled,false);
 assert.equal(element('hull-xp').max,750);
 assert.equal(element('hull-xp').value,551);
 element('slot').onclick();
 assert.ok(element('fleet').open);
 element('fleet').close();
 assert.deepEqual(actions,[]);
 element('slot').onclick();
 await element('previousClaimsList').children[1].onclick();
 assert.equal(element('fleet').open,false);
 element('station').onclick();
 assert.ok(element('repairDock').open);
 assert.equal(element('repair').disabled,false);
 await element('repair').onclick();
 assert.deepEqual(actions,['select','repair']);
 assert.equal(element('repair').hidden,true);
 assert.equal(element('bank').textContent,'◆ 270');
 assert.equal(element('startButton').dataset.checkpoint,'3');
 assert.equal(element('startButton').textContent,'Continue expedition — Stage 3');
 // Old server: no warps field, no shop.
 assert.equal(element('warp-shop').hidden,true);
 // Warp shop: buy with banked shards, refusals are shown, the cap disables it.
 const {refreshAccount,warpOffer}=await import('../src/shipSelector.js');
 profile.warps=1;profile.warpPrice=30;profile.shards=70;
 globalThis.fetch=async(url,opts)=>{
  if(opts?.method==='POST'){
   const {action}=JSON.parse(opts.body);actions.push(action);
   if(action==='warp'){
    if(profile.warps>=3)return {ok:false,status:409,json:async()=>({error:'Warp bay full'})};
    profile.warps++;profile.shards-=30;return {ok:true,json:async()=>({shards:profile.shards,warps:profile.warps})};
   }
  }
  return {ok:true,json:async()=>profile};
 };
 await refreshAccount();
 assert.equal(element('warp-shop').hidden,false);
 assert.equal(element('warp-owned').textContent,'Owned 1/3 · ◆ 70');
 assert.equal(element('buy-warp').disabled,false);
 await element('buy-warp').onclick();
 assert.equal(element('warp-owned').textContent,'Owned 2/3 · ◆ 40');
 assert.equal(element('bank').textContent,'◆ 40');
 await element('buy-warp').onclick();
 assert.equal(element('warp-owned').textContent,'Owned 3/3 · ◆ 10');
 assert.equal(element('buy-warp').disabled,true,'cap reached');
 // A refusal from the server is shown as is.
 element('buy-warp').disabled=false;profile.warps=3;
 await element('buy-warp').onclick();
 assert.equal(element('warp-status').textContent,'Warp bay full');
 assert.deepEqual(warpOffer(0,30,29),{disabled:true,owned:'Owned 0/3 · ◆ 29',reason:'Need 1 more ◆'});
 assert.equal(warpOffer(2,30,30).disabled,false);
});

test('the first account roll still waits for confirmation, then a reload can recover a paid roll at zero SP',async()=>{
 const element=mockHangar(),actions=[]
 const free={shipNum:2,color:'green'},paid={shipNum:1,color:'orange'}
 const profile={signedIn:true,rulesVersion:RULES_VERSION,rewardsEnabled:true,rerollsEnabled:true,rerollPrice:50,pointsBalance:50,ownedShips:[]}
 const order=crypto.randomUUID()
 globalThis.location={search:''}
 globalThis.matchMedia=()=>({matches:true})
 globalThis.fetch=async(url,opts)=>{
  let data=profile
  if(opts.method==='POST'){
   const body=JSON.parse(opts.body)
   actions.push(body)
   if(body.action==='roll')data={pendingShip:free}
   if(body.action==='confirm'){
    profile.ship=free;profile.ownedShips=[free]
   }
   if(body.action==='respin')data={ship:paid,ownedShips:[free,paid],pointsBalance:0}
  }
  return {ok:true,json:async()=>data}
 }
 const game=await import('../src/shipSelector.js?firstAndPending')
 await new Promise(resolve=>setImmediate(resolve))
 const spin=element('spin-button'),claim=element('claim-button')
 await spin.onclick()
 assert.equal(game.getSelectedShip(),null)
 assert.equal(claim.style.display,'inline-block')
 await claim.onclick()
 assert.equal(game.getSelectedShip().shipNum,2)
 assert.equal(element('startButton').disabled,false)
 profile.pendingRespin={requestId:order};profile.pointsBalance=0
 await game.refreshAccount()
 assert.equal(spin.textContent,'Finish boosted roll')
 assert.equal(spin.disabled,false)
 await spin.onclick()
 assert.deepEqual(actions,[{action:'roll'},{action:'confirm'},{action:'respin',requestId:order}])
 assert.equal(game.getSelectedShip().color,'orange')
 assert.equal(element('startButton').disabled,false)
 assert.equal(spin.disabled,true)
})
