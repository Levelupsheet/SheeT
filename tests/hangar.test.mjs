import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES_VERSION} from '../src/abyss-simulation.js';

test('ship tap, disabled hull selection, repair and XP progress',async()=>{
 const nodes=new Map();
 function element(id){
  if(nodes.has(id))return nodes.get(id);
  const e={style:{},dataset:{},children:[],classList:{add(){},remove(){}},
   setAttribute(){},addEventListener(type,fn){this['on'+type]=fn;},
   append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},
   showModal(){this.open=true;},close(){this.open=false;this.onclose?.();}};
  nodes.set(id,e);return e;
 }
 globalThis.document={body:element('body'),getElementById:element,querySelector:element,createElement:()=>element(Symbol())};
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
});
