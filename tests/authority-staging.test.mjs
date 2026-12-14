import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {abyssIdentity} from '../sheet-auth.js';
function response(){return {status:null,writeHead(status){this.status=status;},end(body){this.body=body;}};}
test('authority proxy is staging-only and rejects unauthenticated and foreign origins',async()=>{
 const fail=()=>{throw Error('Upstream must not be called');};
 const prod=abyssIdentity({origin:'https://abyss.sheethole.net',internal:'http://127.0.0.1:4321'},fail);
 const stage=abyssIdentity({origin:'https://abyss-staging.sheethole.net',internal:'http://127.0.0.1:4311'},fail);
 let res=response();await prod({url:'/api/sheet/authority',method:'POST',headers:{}},res);assert.equal(res.status,404);
 res=response();await stage({url:'/api/sheet/authority',method:'POST',headers:{}},res);assert.equal(res.status,401);
 res=response();await stage({url:'/api/sheet/authority',method:'POST',headers:{cookie:'__Host-abyss-session='+'a'.repeat(43),origin:'https://attacker.example'}},res);assert.equal(res.status,403);
});
test('live client sends only input commands, not score or positions',async()=>{
 const js=await readFile(new URL('../src/authority-client.js',import.meta.url),'utf8');
 assert.match(js,/authorityPreviewAllowed=\(\)=>rewardFlightsEnabled\(\)/);
 assert.doesNotMatch(js,/location.search/);
 assert.match(js,/action:'input',runId:state.runId,sequence:sequence\+1,input:input\(true\)/);
 assert.match(js,/action:'claim',runId:state.runId/);
 assert.match(await readFile(new URL('../src/flight.js',import.meta.url),'utf8'),/updateFlightReceipt/);
 assert.match(await readFile(new URL('../src/engine.js',import.meta.url),'utf8'),/if\(!getGuestShip\(\)&&!authorityPreviewAllowed\(\)\)/);
});
test('visual sampling never consumes a queued boss item',async()=>{
 const {createControls}=await import('../src/controls.js');
 const prevWindow=globalThis.window,prevDocument=globalThis.document;
 const buttons={immune:new EventTarget(),warp:new EventTarget()};
 globalThis.window=new EventTarget();
 globalThis.document=Object.assign(new EventTarget(),{getElementById:id=>buttons[id]});
 try{
  const controls=createControls({});
  buttons.immune.dispatchEvent(new Event('click'));
  assert.equal(controls.input().use,undefined);
  assert.equal(controls.input(true).use,'immune');
  assert.equal(controls.input(true).use,undefined);
  controls.dispose();
 }finally{globalThis.window=prevWindow;globalThis.document=prevDocument;}
});
