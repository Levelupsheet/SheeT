import test from 'node:test';import assert from 'node:assert/strict';import {motionFrame,createShipMotion} from '../src/render-motion.js';
test('verified objects interpolate between snapshots without mutating scores or source state',()=>{
 const a={tick:10,score:14,enemies:[{asset:'rock',x:20,y:10,width:40,height:40}],bullets:[],enemyBullets:[],powerups:[]};
 const b={...a,tick:16,score:18,enemies:[{...a.enemies[0],y:40}]};
 const sample=motionFrame(a,b,100);assert.equal(sample(50).enemies[0].y,25);assert.equal(sample(100).enemies[0].y,40);assert.equal(sample(500).enemies[0].y,59.5);assert.equal(sample(50).score,18);assert.equal(b.enemies[0].y,40);
});
test('ship reacts before next server response, stays in bounds and reconciles',()=>{
 const player={x:100,y:100,width:80,height:80,hp:16};
 const motion=createShipMotion(player,0);
 assert.ok(motion.step({dx:1,dy:0},16).x>100);
 for(let t=32;t<1000;t+=16)motion.step({dx:1,dy:0},t);
 assert.ok(motion.step({dx:1,dy:0},1000).x<=184);
 motion.accept({...player,x:150},1000);
 let result;for(let t=1016;t<=1600;t+=16)result=motion.step({dx:0,dy:0},t);
 assert.ok(Math.abs(result.x-150)<1);assert.equal(player.x,100);
});
