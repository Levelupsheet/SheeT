import {autoPressure} from '../src/auto-pressure.js';
import test from 'node:test'
import assert from 'node:assert/strict'
import {flightRatio} from '../src/flight-budget.js'

test('Ultra supersamples small displays within separate touch and desktop budgets',()=>{
 for(const [w,h,dpr,mobile] of [[390,756,3,true],[1366,1024,3,true],[1920,1080,1,false],[3840,2160,2,false]]){
  const pixels=q=>w*h*flightRatio(w,h,dpr,q,mobile)**2
  assert.ok(pixels('ultra')<= (mobile?3400000:8294400)+1)
  assert.ok(pixels('ultra')>pixels('high'))
  assert.ok(pixels('balanced')>pixels('saver'))
 }
})

test('Auto retains detail after isolated upload and compositor stalls',()=>{
 for(const [coarse,hz] of [[false,120],[false,60],[true,30]]){
  for(const reduced of [false,true]){
   const pressure=autoPressure(coarse)
   for(let frame=0;frame<hz*10;frame++){
    const gap=frame% (hz*2)===0 ? .242 : 1/hz
    assert.equal(pressure.sample(gap,reduced),1)
   }
  }
 }
})

test('Auto still sheds layers before scaling, resets on return and tolerates 30 Hz touch',()=>{
 for(const [coarse,hz] of [[false,30],[true,20],[false,10]]){
  const pressure=autoPressure(coarse)
  function untilChange(reduced){
   for(let i=0;i<hz*3;i++){
    const result=pressure.sample(1/hz,reduced)
    if(result!==1)return result
   }
   return 1
  }
  assert.equal(untilChange(false),0)
  assert.equal(untilChange(true),hz===10 ? .65 : .78)
  for(let i=0;i<5;i++)pressure.sample(.2,true)
  pressure.reset()
  for(let i=0;i<120;i++)assert.equal(pressure.sample(1/60,false),1)
 }
})
