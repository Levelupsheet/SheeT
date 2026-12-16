import test from 'node:test';
import assert from 'node:assert/strict';
import {approach} from '../src/approach.js';
const sample=(stage=1,tick=420)=>({encounter:{phase:'choice',cleared:stage,until:1260},tick,status:'active'});
test('one landing per cleared stage, after four full seconds',()=>{
 const clock=approach(),s=sample();
 for(let i=0;i<4;i++){
  assert.deepEqual(clock.update(100+i*1000,s,true,false),{stage:1,seconds:4-i});
  assert.equal(clock.update(1099+i*1000,s,true,false).seconds,4-i);
 }
 assert.deepEqual(clock.update(4100,s,true,false),{stage:1,seconds:0});
 assert.equal(clock.update(4117,s,true,false),null);
 assert.equal(clock.update(7500,sample(2),true,false).seconds,4);
});
test('pause excludes time, late verified routes never shorten the four seconds',()=>{
 const c=approach();
 c.update(0,sample(),true,false);
 assert.equal(c.update(1200,sample(),true,true),null);
 assert.equal(c.update(6200,sample(),true,false).seconds,3);
 assert.equal(c.update(8999,sample(),true,false).seconds,1);
 assert.equal(c.update(9000,sample(),true,false).seconds,0);
 assert.equal(approach().update(0,sample(1,985),true,false),null);
});
test('last instant cancellation, returned visits and authority changes cannot trigger descent',()=>{
 for(const change of [{coop:true},{wing:{}},{extract:{}},{status:'death'},{encounter:null},'cancel','queue']){
  const c=approach();c.update(0,sample(),true,false);
  if(change==='cancel')c.cancel();
  assert.equal(c.update(3999,{...sample(),...change},change!=='queue',false),null);
  assert.equal(c.update(4001,sample(),true,false),null);
 }
 assert.equal(approach(1).update(1,sample(),true,false),null);
});
test('a delayed first paint does not spend the time to cancel landing',()=>{
 const c=approach(),s=sample();
 assert.equal(c.update(0,s,true,false,false).seconds,4);
 assert.equal(c.update(431,s,true,false,true).seconds,4);
 assert.equal(c.update(4000,s,true,false,true).seconds,1);
 assert.equal(c.update(4430,s,true,false,true).seconds,1);
 assert.deepEqual(c.update(4431,s,true,false,true),{stage:1,seconds:0});
 const late=approach();
 assert.equal(late.update(0,s,true,false,false).seconds,4);
 assert.equal(late.update(9100,sample(1,992),true,false,true),null);
});
