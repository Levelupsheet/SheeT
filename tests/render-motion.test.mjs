import test from 'node:test';import assert from 'node:assert/strict';import {motionFrame,createShipMotion,damageShake,damageOffset,fitFlightViewport,flightTarget} from '../src/render-motion.js';
test('verified objects interpolate between snapshots without mutating scores or source state',()=>{
 const a={tick:10,score:14,enemies:[{asset:'rock',x:20,y:10,width:40,height:40}],bullets:[],enemyBullets:[],powerups:[]};
 const b={...a,tick:16,score:18,enemies:[{...a.enemies[0],y:40}]};
 const sample=motionFrame(a,b,100);assert.ok(sample(50).enemies[0].y>10);assert.ok(sample(100).enemies[0].y>=40);assert.equal(sample(500).enemies[0].y,sample(165).enemies[0].y);assert.equal(sample(50).score,18);assert.equal(b.enemies[0].y,40);
});
test('ship reacts before next server response, stays in bounds and reconciles',()=>{
 const player={x:100,y:100,width:80,height:80,hp:16};
 const motion=createShipMotion(player,0);
 assert.ok(motion.step({dx:1,dy:0},16).x>100);
 for(let t=32;t<1000;t+=16)motion.step({dx:1,dy:0},t);
 assert.ok(motion.step({dx:1,dy:0},1000).x<=210);
 motion.accept({...player,x:150},1000);
 let result;for(let t=1016;t<=1600;t+=16)result=motion.step({dx:0,dy:0},t);
 assert.ok(Math.abs(result.x-150)<2);assert.equal(player.x,100);
});

test('new snapshots start at the already presented entity position',()=>{
 const a={tick:10,enemies:[{asset:'rock',x:20,y:10,width:40,height:40}],bullets:[],enemyBullets:[],powerups:[]};
 const b={...a,tick:16,enemies:[{...a.enemies[0],y:40}]};
 const displayed=motionFrame(a,b,100)(100);
 const next={...b,tick:22,enemies:[{...b.enemies[0],y:70}]};
 assert.equal(motionFrame(b,next,100,displayed)(0).enemies[0].y,displayed.enemies[0].y);
});
test('touch stops at its target and only actual damage triggers brief shake',()=>{
 const player={x:100,y:100,width:80,height:80,hp:16},motion=createShipMotion(player,0),input={dx:0,dy:0,target:{x:160,y:140}};
 let result;
 for(let t=16;t<400;t+=16)result=motion.step(input,t);
 assert.equal(result.x,120);assert.equal(result.y,100);
 assert.equal(damageShake(16,16,50),0);assert.equal(damageShake(16,15,50),290);
 assert.equal(damageShake(15,15,100,200),200);assert.equal(damageShake(15,16,100,200),200);assert.equal(damageOffset(201,200),0);
});

test('desktop playfield uses one uniform scale, centers the world and maps touch correctly',()=>{
 const v=fitFlightViewport(1920,1280);assert.deepEqual(v,{scale:1,x:600,y:0});
 assert.deepEqual(flightTarget(960,500,1920,1280),{x:360,y:500});
 assert.deepEqual(flightTarget(0,100,1920,1280),{x:0,y:100});
 const mobile=fitFlightViewport(390,700);assert.equal(mobile.scale,390/720);
});
test('stable object IDs are not guessed from overlapping objects and new entities move immediately',()=>{
 const a={tick:10,enemies:[{id:1,asset:'rock',x:20,y:10,width:40,height:40,vx:0,vy:2},{id:2,asset:'rock',x:20,y:10,width:40,height:40,vx:0,vy:3}],bullets:[],enemyBullets:[],powerups:[]};
 const b={...a,tick:16,enemies:[{...a.enemies[1],y:28},{...a.enemies[0],y:22},{id:3,x:50,y:5,width:40,height:40,vx:0,vy:2}]};
 const f=motionFrame(a,b,100,a);const result=f(40);assert.equal(result.enemies[0].id,2);assert.ok(result.enemies[2].y>5);assert.equal(a.enemies[0].y,10);
});

test('wingmates and spectators interpolate between independent pilot snapshots',async()=>{
 const {motionFrame}=await import('../src/render-motion.js');
 const snapshot=x=>({player:{x,y:120},wing:{player:{x:x+100,y:70},bullets:[],missiles:[]}});
 const prev=snapshot(40),next=snapshot(100);
 const sample=motionFrame(prev,next,100);
 assert.equal(sample(0).player.x,40);assert.equal(sample(0).wing.player.x,140);
 assert.ok(sample(50).player.x>70&&sample(50).player.x<=130);
 assert.ok(sample(50).wing.player.x>170&&sample(50).wing.player.x<=230);
 assert.equal(next.wing.player.x,200);
});
test('wingmate glides through a late poll and starts from the shown position',()=>{
 const ship=(x,y)=>({x,y,width:80,height:80,hp:10});
 const a={tick:100,player:ship(300,900),wing:{player:ship(100,800),bullets:[{id:4,x:100,y:700,width:6,height:20,vx:0,vy:-14}],missiles:[]},enemies:[],bullets:[],enemyBullets:[],powerups:[],shards:[],missiles:[]};
 const b={...a,tick:106,wing:{...a.wing,player:ship(130,800),bullets:[{...a.wing.bullets[0],y:616}]}};
 const sample=motionFrame(a,b,100,a);
 const at=t=>sample(t).wing.player.x;
 assert.equal(at(0),100,'no snap to the new snapshot');
 assert.ok(at(100)>125&&at(100)<160,'reaches the server position on time');
 assert.ok(at(150)>at(100),'keeps moving when the next poll is late');
 assert.ok(Math.abs(at(1000)-at(600))<.01&&at(1000)-130<=.7*120+.01,'extrapolation is bounded');
 assert.ok(sample(50).wing.bullets[0].y<616,'wing bullets fly between polls');
 // A respawn far away jumps instead of sliding across the field.
 assert.equal(motionFrame(b,{...b,tick:112,wing:{...b.wing,player:ship(600,300)}},100,sample(100))(0).wing.player.x,600);
});
