import test from 'node:test';
import assert from 'node:assert/strict';
import {missionHull} from '../src/mission.js';
test('Each available mission keeps the rolled ship and loadout as the hangar changes',()=>{
 const keys=new Set();
 for(let shipNum=1;shipNum<=3;shipNum++)for(const color of ['red','green','blue','orange','purple']){
  const ship={shipNum,color},m=missionHull(ship,{level:5,gear:2,player:{hp:17,maxHP:20}});
  ship.color='blue';ship.shipNum=1;
  assert.equal(m.color,color);assert.equal(m.shipNum,shipNum);assert.equal(m.damage,3);
  assert.ok(Object.isFrozen(m));keys.add(m.id);
 }
 assert.equal(keys.size,15);
 for(const ship of [null,{}, {shipNum:1,color:'constructor'},{shipNum:4,color:'red'}])assert.throws(()=>missionHull(ship));
});
