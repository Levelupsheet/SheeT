import test from 'node:test';
import assert from 'node:assert/strict';
import {approach} from '../src/approach.js';
const sample=(stage=1,tick=420)=>({encounter:{phase:'choice',cleared:stage,until:1260},tick,status:'active'});
test('one landing per cleared stage, after six full seconds',()=>{
 const clock=approach(),s=sample();
 for(let i=0;i<6;i++){
  assert.deepEqual(clock.update(100+i*1000,s,true,false),{stage:1,seconds:6-i});
  assert.equal(clock.update(1099+i*1000,s,true,false).seconds,6-i);
 }
 assert.deepEqual(clock.update(6100,s,true,false),{stage:1,seconds:0});
 assert.equal(clock.update(6117,s,true,false),null);
 assert.equal(clock.update(7500,sample(2),true,false).seconds,6);
});
test('pause excludes time, late verified routes never shorten the six seconds',()=>{
 const c=approach();
 c.update(0,sample(),true,false);
 assert.equal(c.update(1200,sample(),true,true),null);
 assert.equal(c.update(6200,sample(),true,false).seconds,5);
 assert.equal(c.update(10999,sample(),true,false).seconds,1);
 assert.equal(c.update(11000,sample(),true,false).seconds,0);
 assert.equal(approach().update(0,sample(1,985),true,false),null);
});
test('last instant cancellation, returned visits and authority changes cannot trigger descent',()=>{
 for(const change of [{coop:true},{wing:{}},{extract:{}},{status:'death'},{encounter:null},'cancel','queue']){
  const c=approach();c.update(0,sample(),true,false);
  if(change==='cancel')c.cancel();
  assert.equal(c.update(5999,{...sample(),...change},change!=='queue',false),null);
  assert.equal(c.update(6001,sample(),true,false),null);
 }
 assert.equal(approach(1).update(1,sample(),true,false),null);
});
