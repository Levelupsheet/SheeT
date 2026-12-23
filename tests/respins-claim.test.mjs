import test from 'node:test';import assert from 'node:assert/strict';
test('paid respin shows Claim Ship and preserves the complete collection without another debit',async()=>{
 const nodes=new Map(),noop=()=>{};
 function element(id){
  if(nodes.has(id))return nodes.get(id);
  const e={style:{},hidden:false,disabled:false,textContent:'',events:new Map(),classList:{add:noop,remove:noop},addEventListener(n,fn){this.events.set(n,fn)},replaceChildren:noop,append:noop,setAttribute:noop};
  nodes.set(id,e);return e;
 }
 const old={shipNum:3,color:'green'},next={shipNum:2,color:'blue'};let selected=old,owned=[old],balance=696,respinCalls=0,selectCalls=0;
 globalThis.document={body:{append:noop},getElementById:element,createElement:kind=>{
  const e=element('new'+nodes.size);
  if(kind==='div')e.append=image=>{e.firstChild=image};
  if(kind==='dialog')Object.assign(e,{remove:noop,showModal(){this.returnValue='accept';this.onclose();}});
  return e;
 }};
 globalThis.window={confirm:()=>true};globalThis.location={search:''};globalThis.matchMedia=()=>({matches:false});
 globalThis.fetch=async(path,options)=>{
  if(options.method==='POST'){
   const body=JSON.parse(options.body);
   if(body.action==='respin'){respinCalls++;balance-=50;owned=[old,next];selected=next;return {ok:true,json:async()=>({ship:next,ownedShips:owned,pointsBalance:balance})};}
   if(body.action==='select'){selectCalls++;selected=body.ship;return {ok:true,json:async()=>({ship:selected})};}
   assert.fail('Unexpected action '+body.action);
  }
  return {ok:true,json:async()=>({signedIn:true,displayName:'Pilot',ship:selected,ownedShips:owned,pointsBalance:balance,rerollsEnabled:true,rerollPrice:50,rewardsEnabled:true})};
 };
 let frames=0;
 document.body.append=reel=>{
  if(reel.className!=='hull-reel')return;
  const image=reel.firstChild;
  if(image?.alt==='Rolling ship')Object.defineProperty(image,'src',{set(value){if(value)frames++;}});
 };
 const module=await import('../src/shipSelector.js');
 await new Promise(resolve=>setImmediate(resolve));
 await element('spin-button').events.get('click')();
 assert.ok(frames>1,'paid respin cycles through ships');
 assert.equal(element('claim-button').style.display,'inline-block');assert.equal(element('startButton').style.display,'none');
 assert.equal(element('ownedShipCount').textContent,'(2/3)');assert.equal(balance,646);assert.equal(respinCalls,1);
 await element('claim-button').events.get('click')();
 assert.equal(selectCalls,1);assert.equal(respinCalls,1);assert.equal(balance,646);
 assert.equal(element('ownedShipCount').textContent,'(2/3)');assert.equal(module.getSelectedShip().shipNum,2);
 assert.equal(element('startButton').style.display,'inline-block');assert.equal(element('claim-button').style.display,'none');
});
