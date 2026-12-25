import test from 'node:test'
import assert from 'node:assert/strict'
import {clockText,clockLevel,compactScore,hullLevel,shieldRead,goalRead,noteQueue,hitSide} from '../src/flight-v13-hud.js'
import {SHIELD_COOLDOWN} from '../src/abyss-simulation.js'

test('the clock reads as minutes and seconds and warns at 20 s and 10 s',()=>{
 assert.equal(clockText(80),'1:20');assert.equal(clockText(9),'0:09');assert.equal(clockText(0),'0:00');assert.equal(clockText(-3),'0:00');assert.equal(clockText(150),'2:30')
 assert.equal(clockLevel(21),'ok');assert.equal(clockLevel(20),'warn');assert.equal(clockLevel(11),'warn');assert.equal(clockLevel(10),'low')
 assert.equal(clockLevel(60,1.6),'low')
})
test('a score always fits its cell',()=>{
 assert.equal(compactScore(0),'0');assert.equal(compactScore(48210),'48,210');assert.equal(compactScore(999999),'999,999')
 assert.equal(compactScore(1234567),'1.23M');assert.equal(compactScore(2.5e9),'2.50B')
 for(const n of [0,7,1e3,999999,1e6,987654321,9.9e11])assert.ok(compactScore(n).length<=7,String(n))
})
test('the hull is amber at half and red, pulsing, at a quarter',()=>{
 assert.equal(hullLevel(42,42),'ok');assert.equal(hullLevel(22,42),'ok');assert.equal(hullLevel(21,42),'mid');assert.equal(hullLevel(11,42),'mid');assert.equal(hullLevel(10,42),'low');assert.equal(hullLevel(0,0),'low')
})
test('the stored shield reads empty, ready, up and recharging with the seconds of the 20 s ring',()=>{
 const base={tick:1000,chargers:0,shieldReady:0,buffs:{shield:0},shieldHits:0}
 assert.equal(shieldRead(base).state,'empty')
 const ready=shieldRead({...base,chargers:2});assert.equal(ready.state,'ready');assert.equal(ready.ring,1);assert.match(ready.label,/2 charges/)
 const up=shieldRead({...base,chargers:1,buffs:{shield:9},shieldHits:2});assert.equal(up.state,'up');assert.equal(up.time,'×2');assert.match(up.word,/2 hits · 9 s/)
 const cool=shieldRead({...base,chargers:1,shieldReady:1000+SHIELD_COOLDOWN/2});assert.equal(cool.state,'cooling');assert.equal(cool.time,'10');assert.ok(Math.abs(cool.ring-.5)<1e-9)
 // A pickup's deflector ending starts the same recharge with nothing stored: the ring still shows it.
 assert.equal(shieldRead({...base,shieldReady:1060}).state,'cooling')
 assert.equal(shieldRead({...base,chargers:1,shieldReady:1000}).state,'ready')
})
test('the objective cell gives every number its word',()=>{
 const player={x:300,y:1000,width:84,height:84}
 const wave=goalRead({tick:10,player,stageName:'Ice Field',quota:{done:12,of:40},encounter:{phase:'wave'}})
 assert.deepEqual([wave.mode,wave.name,wave.tag,wave.caption],['quota','Ice Field','Quota 12/40',''])
 assert.equal(wave.fill,.3)
 const inbound=goalRead({tick:100,player,encounter:{phase:'intro',until:340}})
 assert.deepEqual([inbound.mode,inbound.name,inbound.tag,inbound.mood],['boss','Sentinel inbound','In 4 s','inbound'])
 const route=goalRead({tick:100,player,encounter:{phase:'choice',until:820,cleared:3}})
 assert.deepEqual([route.mode,route.name,route.tag],['route','Route window','12 s'])
 assert.equal(goalRead({tick:100,player,encounter:{phase:'choice',until:820,cleared:3}},{approaching:true}).name,'Stage 3 cleared')
 const down=goalRead({tick:100,player,clear:{name:'Drone Foundry'},encounter:{phase:'choice',until:820,finishUntil:180}})
 assert.deepEqual([down.mode,down.name,down.tag,down.mood,down.fill],['boss','Drone Foundry','Destroyed','down',0])
 const legacy=goalRead({tick:5,player,boss:{name:'Warden',hp:50,maxHP:200,phase:2}})
 assert.deepEqual([legacy.mode,legacy.tag,legacy.fill],['boss','Phase 2 · 25%',.25])
 const well=goalRead({tick:10,player,stageName:'Gravity Well',quota:{done:1,of:9},encounter:{phase:'wave'},core:{x:342,y:1042,radius:60}})
 assert.equal(well.caption,'Gravity · steer outward')
})
test('one note at a time: the same subject rewrites, another waits, the oldest waiting is dropped',()=>{
 const q=noteQueue({hold:1500,brief:800,max:2})
 assert.equal(q.at(0),null);assert.equal(q.next(0),Infinity)
 q.push({key:'a',text:'A1'},0);assert.equal(q.at(10).text,'A1');assert.equal(q.next(10),1490)
 q.push({key:'a',text:'A2'},500);assert.equal(q.at(600).text,'A2');assert.equal(q.next(600),1400)
 q.push({key:'b',text:'B'},700);assert.equal(q.at(700).text,'A2');assert.equal(q.next(700),600)
 q.push({key:'b',text:'B2'},800);q.push({key:'c',text:'C'},900);q.push({key:'d',text:'D'},1000)
 assert.equal(q.waiting,2)
 assert.equal(q.at(1299).text,'A2');assert.equal(q.at(1300).text,'C');assert.equal(q.at(2100).text,'D')
 assert.equal(q.at(3599).text,'D');assert.equal(q.at(3600),null)
 q.push({key:'e',text:'E'},9000);q.clear();assert.equal(q.at(9001),null)
})
test('a hit shows the side it came from',()=>{
 const player={x:318,y:1000,width:84,height:84}
 assert.equal(hitSide({player,enemyBullets:[{x:250,y:1040,width:8,height:8}],enemies:[]}),'left')
 assert.equal(hitSide({player,enemyBullets:[],enemies:[{x:420,y:1010,width:60,height:60}]}),'right')
 assert.equal(hitSide({player,enemyBullets:[{x:356,y:900,width:8,height:8}],enemies:[]}),'top')
 assert.equal(hitSide({player,enemyBullets:[],enemies:[],boss:{x:200,y:100,width:300,height:160}}),null)
 assert.equal(hitSide({player:{...player,x:0},enemyBullets:[],enemies:[]}),'left')
 assert.equal(hitSide(null),null)
})
