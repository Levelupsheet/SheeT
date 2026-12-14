import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {flightResponse} from '../sheet-auth.js';
import {localSession} from '../src/local-session.js';
import {stepSimulation,createSimulation,publicState} from '../src/abyss-simulation.js';
test('flight snapshots round trip with negotiated gzip and identity',async()=>{
 const data=JSON.stringify({wing:{shield:2},bullets:Array(200).fill({x:2,y:41,id:13})});
 for(const enc of ['gzip, br','gzip;q=0','identity']){
  const res={writeHead(s,h){this.headers=h;},end(b){this.body=b;}};
  await flightResponse({headers:{'accept-encoding':enc}},res,new Response(data));
  const zipped=enc==='gzip, br';
  assert.equal(res.headers['Content-Encoding'],zipped?'gzip':undefined);
  assert.equal((zipped?gunzipSync(res.body):res.body).toString(),data);
 }
});
test('catch-up retains every input and simulation tick with only two views',()=>{
 const input=()=>({dx:0,dy:0,fire:true});
 const s=localSession({color:'blue'},input,42),reference=createSimulation(42,'blue');
 for(let time=10;time<25000;time+=83){
  s.frame(time,false);
  while(reference.tick<s.state.tick)stepSimulation(reference,input());
  assert.deepEqual(publicState(reference),s.state);
 }
});
