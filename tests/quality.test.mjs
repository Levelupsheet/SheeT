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
