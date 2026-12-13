import test from 'node:test';
import assert from 'node:assert/strict';

test('solo by default, opt in, decline, confirm and transfer only after successful extraction',async()=>{
 const nodes=new Map();
 function element(id){
  if(nodes.has(id))return nodes.get(id);
  const names=new Set();
  nodes.set(id,{style:{},dataset:{},classList:{names,remove:n=>names.delete(n),add:n=>names.add(n),contains:n=>names.has(n),toggle:(n,on=!names.has(n))=>(on?names.add(n):names.delete(n),on)},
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
 assert.ok(element('wing-join').classList.contains('is-match'),'match pulse on');assert.ok(element('body').classList.contains('wing-match'));
 element('wing-solo').click();await flush();
 assert.equal(extracts,0);
 assert.ok(!element('wing-join').classList.contains('is-match'),'pulse off after declining');
 element('wing-join').click();await flush();
 element('wing-join').click();await flush();
 assert.equal(extracts,1);
 const ready=flow.stop({status:'extracted'});
 assert.equal((await rendezvous(ready)).stage,3);
 assert.deepEqual(actions.map(a=>a.action),['queue','leave','queue','accept','ready']);
 assert.equal(actions.at(-1).ticket,'pair');
});

test('wingmate carries shield, aegis and buffs to the renderer when the server sends them',async()=>{
 const {wingVisuals,allyView}=await import('../src/wing.js');
 const player={x:10,y:20,width:80,height:80,hp:9,maxHP:20,hurt:false};
 // Today's server payload: no buff data, so no bubble is invented.
 const today=allyView({ship:{shipNum:1,color:'red'},player,beam:null,extract:null});
 assert.equal(today.buffs,null);assert.equal(today.immuneSeconds,0);assert.equal(today.image,'/Sprites/playerShip1_red.png');
 // Full payload at wing level, or nested in player.
 const full=allyView({ship:{shipNum:2,color:'blue'},player,beam:{x:50,width:8,level:2},extract:{progress:.5,seconds:1.5},buffs:{shield:6,magnet:3,overdrive:0,missiles:0},shieldHits:2,immuneSeconds:4,weapon:{kind:'laser',level:2,seconds:5}});
 assert.equal(full.buffs.shield,6);assert.equal(full.immuneSeconds,4);assert.equal(full.extract.progress,.5);assert.equal(full.weapon.kind,'laser');
 assert.equal(allyView({ship:{shipNum:2,color:'blue'},player:{...player,buffs:{shield:5},shieldHits:0}}).buffs.shield,0,'a spent shield shows no bubble');
 const v=wingVisuals({bullets:[{id:1}],missiles:[],wing:{ship:{shipNum:2,color:'blue'},player,bullets:[{id:1}],missiles:[],beam:null,immuneSeconds:3}});
 assert.equal(v.ally.immuneSeconds,3);assert.deepEqual(v.bullets.map(b=>b.id),[1,-1]);
});

test('match card names the pilot in one line and falls back for older servers',async()=>{
 const {peerLine}=await import('../src/wing.js');
 assert.equal(peerLine({phase:'offer',stage:5,peer:{name:'Nova',level:7,shipLevel:3,ship:{shipNum:2,color:'blue'}}}),'Pilot found · Nova · Lv 7 · Hull Lv 3 · Stage 5');
 assert.equal(peerLine({phase:'offer',stage:5}),'Pilot found · Stage 5');
 assert.equal(peerLine({stage:2,peer:{name:'  A   very long pilot name indeed  ',level:-1,shipLevel:'9'}}),'Pilot found · A very long pilot · Stage 2');
 assert.equal(peerLine({}),'Pilot found');
});
