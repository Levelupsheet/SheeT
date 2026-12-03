import test from 'node:test';
import assert from 'node:assert/strict';
import {createGamepadFire} from '../src/gamepad-fire.js';
const pad=(button,mapping='standard')=>({index:0,connected:true,mapping,buttons:Array.from({length:8},(_,i)=>({pressed:i===button}))});
test('standard controller fires once per button press, and supports right trigger',()=>{
 const fire=createGamepadFire();
 assert.equal(fire.poll([pad(0)]),true);
 assert.equal(fire.poll([pad(0)]),false);
 assert.equal(fire.poll([pad(-1)]),false);
 assert.equal(fire.poll([pad(7)]),true);
 assert.equal(fire.poll([null]),false);
 assert.equal(fire.poll([pad(0,'')]),false);
 assert.equal(fire.poll([pad(5)]),true);
});
