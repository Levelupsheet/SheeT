import test from 'node:test';import assert from 'node:assert/strict';
import {RULES_VERSION} from '../src/abyss-simulation.js';
test('paid respin equips the saved hull and recovers a lost reply below 50 SP without a second charge',async()=>{
 const nodes=new Map(),noop=()=>{};
 function element(id){
  if(nodes.has(id))return nodes.get(id);
  const e={style:{setProperty:noop},dataset:{},hidden:false,disabled:false,textContent:'',events:new Map(),classList:{add:noop,remove:noop},addEventListener(n,fn){this.events.set(n,fn)},replaceChildren:noop,append:noop,setAttribute:noop,getAttribute:noop};
  nodes.set(id,e);return e;
 }
 const old={shipNum:3,color:'green'},next={shipNum:2,color:'blue'};let selected=old,owned=[old],balance=89;
 const actions=[],receipts=new Set();
 globalThis.document={body:element("body"),querySelector:element,getElementById:element,createElement:kind=>{
  const e=element('new'+nodes.size);
  if(kind==='section')Object.assign(e,{querySelector:element,remove:noop});
  if(kind==='dialog')Object.assign(e,{remove:noop,showModal(){this.returnValue='accept';this.onclose();}});
  return e;
 }};
 element('button').focus=()=>queueMicrotask(()=>element('button').onclick());
 globalThis.window={confirm:()=>true};globalThis.location={search:''};globalThis.matchMedia=()=>({matches:false});
 globalThis.fetch=async(path,options)=>{
  if(options.method==='POST'){
   const body=JSON.parse(options.body);
   actions.push(body);
   if(body.action!=='respin')throw Error('Unexpected second save');
   if(!receipts.has(body.requestId)){
    receipts.add(body.requestId);balance-=50;
    return {ok:false,status:503,json:async()=>({error:'Lost reply',pointsBalance:balance})};
   }
   owned=[old,next];selected=next;
   return {ok:true,json:async()=>({ship:next,ownedShips:owned,pointsBalance:balance})};
  }
  return {ok:true,json:async()=>({signedIn:true,rulesVersion:RULES_VERSION,ship:selected,ownedShips:owned,pointsBalance:balance,rerollsEnabled:true,rerollPrice:50,rewardsEnabled:true})};
 };
 const module=await import('../src/shipSelector.js');
 await new Promise(resolve=>setImmediate(resolve));
 const spin=element('spin-button');
 await spin.events.get('click')();
 assert.equal(spin.textContent,'Finish boosted roll');
 assert.equal(spin.disabled,false);
 assert.equal(balance,39);
 await spin.events.get('click')();
 assert.deepEqual(actions.map(x=>x.action),['respin','respin']);
 assert.ok(actions[0].requestId);
 assert.equal(actions[0].requestId,actions[1].requestId);
 assert.equal(receipts.size,1);
 assert.equal(balance,39);
 // The nameplate of the roll names the hull that was saved.
 const shown=[...nodes.values()].map(n=>n.textContent);
 assert.ok(shown.some(t=>/^Hull 02 · /.test(t)),'nameplate part line');
 assert.equal(element('ownedShipCount').textContent,'(2/3)');
 assert.equal(module.getSelectedShip().shipNum,2);
 assert.equal(element('startButton').disabled,false);
 assert.equal(element('claim-button').style.display,'none');
 assert.equal(spin.disabled,true);
});
