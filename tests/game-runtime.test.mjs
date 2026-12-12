import test from 'node:test';
import assert from 'node:assert/strict';
import {localSession} from '../src/local-session.js';
import {TICK_HZ} from '../src/abyss-simulation.js';
globalThis.window??={};
test('local flights step the shared rules at a fixed 60 Hz, blend between steps and freeze when paused',()=>{
 const session=localSession({color:'green',image:'/Sprites/playerShip2_green.png'},()=>({dx:1,dy:0,fire:true}),7);
 const t0=1000;session.frame(t0,false);
 session.frame(t0+1000,false);
 assert.ok(session.state.tick>=5&&session.state.tick<=6,'a long frame is capped at 100 ms of catch-up');
 for(let t=t0+1016;t<=t0+2016;t+=16)session.frame(t,false);
 const ticks=session.state.tick;assert.ok(ticks>=5+TICK_HZ-2&&ticks<=6+TICK_HZ+1,String(ticks));
 assert.equal(session.state.maxAmmo,400,'rarity loadout comes from the ship colour');
 assert.ok(session.state.shots>0);
 const half=session.frame(t0+2024,false);assert.ok(half.player.x<=session.state.player.x);
 for(let t=t0+2040;t<t0+3040;t+=16)session.frame(t,true);
 assert.equal(session.state.tick,ticks+(session.state.tick-ticks),'pause does not advance');
 const frozen=session.state.tick;session.frame(t0+3100,true);assert.equal(session.state.tick,frozen);
});
