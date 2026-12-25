import test from 'node:test'
import assert from 'node:assert/strict'
import {DEATH,DEATH_MS,DEATH_FAMILY,deathFamily,deathBeat,deathOf,chainPoint,piecePose,popAt,hullClass,bossRead,bossLine} from '../src/boss-read.js'
import {SENTINELS} from '../src/abyss-simulation.js'

test('every boss sheet has a death of its own and an unknown boss still has one',()=>{
 for(const kind of Object.keys(SENTINELS))assert.ok(DEATH_FAMILY[kind],kind)
 const styles=new Set(Object.keys(SENTINELS).map(kind=>DEATH_FAMILY[kind].style))
 assert.ok(styles.size>=7)
 assert.equal(deathFamily('nothing'),DEATH_FAMILY.machine)
 assert.equal(DEATH_FAMILY.graviton.pieces,0)
})
test('the sequence is one hold, one chain, one flash, one break-up and one reward, in that order',()=>{
 let pops=0,flashes=0,lit=false,last={crack:0,ring:0,apart:0,draw:0}
 for(let tick=0;tick<=DEATH_MS*.06;tick++){
  const t=tick/60,b=deathBeat(t,7)
  assert.ok(b.pops>=pops&&b.pops<=7);pops=b.pops
  for(const key of ['crack','ring','apart','draw']){assert.ok(b[key]>=last[key]-1e-9&&b[key]<=1,key+' at '+t);last[key]=b[key]}
  if(b.flash>.02&&!lit)flashes++
  lit=b.flash>.02
  assert.equal(b.hold,t<DEATH.freeze)
  if(t<DEATH.flash)assert.equal(b.flash,0)
  if(b.apart>0)assert.equal(b.hull,0)
  if(b.reward)assert.ok(b.draw>0)
 }
 assert.equal(pops,7);assert.equal(flashes,1)
 assert.ok(deathBeat(DEATH.end,7).done)
 // The whole chain has gone off before the flash, and the flash before the pieces leave.
 assert.equal(deathBeat(DEATH.flash,7).pops,7);assert.ok(DEATH.flash<DEATH.breakAt&&DEATH.breakAt<DEATH.reward&&DEATH.reward<DEATH.end)
 assert.ok(Math.abs(popAt(0,7)-DEATH.chainFrom)<1e-9&&Math.abs(popAt(6,7)-DEATH.chainTo)<1e-9)
})
test('with motion reduced there is no hit-stop and the flash is a third as bright',()=>{
 assert.equal(deathBeat(.02,6,true).hold,false)
 const full=deathBeat(DEATH.flash,6).flash,calm=deathBeat(DEATH.flash,6,true).flash
 assert.equal(full,1);assert.ok(calm<=.34&&calm>.3)
 const still=piecePose(2,6,1,DEATH_FAMILY.lancer,200,120,true)
 assert.equal(still.turn,0);assert.equal(still.lift,0)
 assert.ok(Math.hypot(still.x,still.y)<200*.5)
})
test('the killing hit is read from the rules state and only while the sequence runs',()=>{
 const impact={kind:'rift',x:360,y:300,width:220,height:140,tick:1000}
 assert.equal(deathOf({tick:1010}),null);assert.equal(deathOf({tick:1010,clear:{seq:3}}),null)
 const d=deathOf({tick:1030,clear:{seq:3,impact}});assert.equal(d.age,30);assert.equal(d.seq,3);assert.equal(d.kind,'rift')
 assert.equal(deathOf({tick:999,clear:{seq:3,impact}}),null)
 assert.ok(deathOf({tick:1000+DEATH_MS*.06,clear:{seq:3,impact}}))
 assert.equal(deathOf({tick:1000+DEATH_MS*.06+7,clear:{seq:3,impact}}),null)
})
test('the chain stays on the hull and the pieces start as the whole hull',()=>{
 for(const family of Object.values(DEATH_FAMILY))for(let i=0;i<family.pops;i++){
  const [x,y]=chainPoint(family,i,240,150)
  assert.ok(Math.abs(x)<=120&&Math.abs(y)<=75,family.style+' '+i)
 }
 for(const count of [6,8]){
  let area=0
  for(let i=0;i<count;i++){
   const p=piecePose(i,count,0,DEATH_FAMILY.foundry,240,150)
   area+=(p.u1-p.u0)*(p.v1-p.v0)
   assert.ok(Math.abs(p.x-((p.u0+p.u1)/2-.5)*240)<1e-9&&Math.abs(p.y-((p.v0+p.v1)/2-.5)*150)<1e-9)
   assert.equal(p.alpha,1);assert.equal(p.scale,1)
   const end=piecePose(i,count,1,DEATH_FAMILY.foundry,240,150)
   assert.ok(Math.hypot(end.x,end.y)>Math.hypot(p.x,p.y));assert.equal(end.alpha,0)
  }
  assert.ok(Math.abs(area-1)<1e-9)
 }
})
test('enemy hulls die by class',()=>{
 assert.equal(hullClass(45),'small');assert.equal(hullClass(59.9),'small');assert.equal(hullClass(60),'medium');assert.equal(hullClass(76),'medium');assert.equal(hullClass(100),'large')
})
test('the boss line is the state word, then the hint',()=>{
 const b={name:'Relay',kind:'lancer',hp:50,maxHP:100,entered:true,enrageAt:99999,openUntil:0,warning:{mode:'lance',at:500},rings:[],hazards:[],nodes:[]}
 const read=bossRead(b,400),line=bossLine(b,400)
 assert.ok(read.word)
 assert.equal(line.text,read.word+(read.hint?' · '+read.hint:''))
 assert.equal(bossRead({name:'Old',hp:1,maxHP:2},5),null);assert.equal(bossLine(null,5),null)
})
