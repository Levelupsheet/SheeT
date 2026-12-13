import test from 'node:test';
import assert from 'node:assert/strict';

test('solo by default, opt in, decline, confirm and transfer only after successful extraction',async()=>{
 const nodes=new Map();
 function element(id){
  if(!nodes.has(id))nodes.set(id,{style:{},dataset:{},classList:{remove(){},add(){}},
   addEventListener(){},pause(){},getAttribute(k){return this[k];},setAttribute(k,v){this[k]=v;},click(){this.onclick();}});
  return nodes.get(id);
 }
 globalThis.document={addEventListener(){},getElementById:element,body:element('body')};
 globalThis.window=new EventTarget();
 globalThis.MutationObserver=class {observe(){}};
 globalThis.matchMedia=()=>({matches:true});
 const actions=[];
 globalThis.fetch=async(path,opts)=>{
  if(path.includes('/profile'))return {ok:true,json:async()=>({signedIn:false})};
  const data=JSON.parse(opts.body);
  actions.push(data);
  return {ok:true,json:async()=>({phase:({queue:'offer',accept:'extract',ready:'joined'})[data.action],stage:3,ticket:'pair',state:{stage:3}})};
 };
 const {matchmaking,rendezvous}=await import('../src/wing.js');
 const flush=()=>new Promise(r=>setImmediate(r));
 let extracts=0;
 const session={state:{loot:20,runId:'solo'},extractForWing(){extracts++;}};
 const flow=matchmaking(session);
 assert.equal(actions.length,0);
 element('wing-join').click();await flush();
 assert.equal(element('wing-join').textContent,'Extract & join');
 element('wing-solo').click();await flush();
 assert.equal(extracts,0);
 element('wing-join').click();await flush();
 element('wing-join').click();await flush();
 assert.equal(extracts,1);
 const ready=flow.stop({status:'extracted'});
 assert.equal((await rendezvous(ready)).stage,3);
 assert.deepEqual(actions.map(a=>a.action),['queue','leave','queue','accept','ready']);
 assert.equal(actions.at(-1).ticket,'pair');
});
