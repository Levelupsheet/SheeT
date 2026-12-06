import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('local flights never persist unverified scores and all terminal paths display a report',async()=>{
 const engine=await read('src/engine.js'),meteor=await read('src/meteors.js'),ui=await read('src/UI.js'),practice=await read('src/practice-run.js');
 assert.doesNotMatch(engine,/localStorage/);
 assert.match(engine,/setMeteorState\(level, true, 0, best, !signedIn\)/);
 assert.doesNotMatch(meteor,/localStorage\.(getItem|setItem)/);
 assert.match(engine,/finishPractice.*'completed'/);assert.match(engine,/finishPractice.*'timeout'/);assert.match(engine,/finishPractice.*'death'/);
 assert.match(ui,/finishPractice\(score,currentLevel,'completed'\)/);
 assert.doesNotMatch(practice,/fetch\(|sendBeacon|localStorage/);
 assert.match(practice,/renderFlightReport\(\{level,outcome,runId:null,receipt:null\}\)/);
 assert.match(practice,/receipt\?\.status==='saved'/);
 assert.match(practice,/SP saved to your account/);
});
test('retired practice endpoint refuses every request without contacting upstream',async()=>{
 const {abyssIdentity}=await import('../sheet-auth.js');
 function res(){return {status:null,writeHead(status){this.status=status;},end(body){this.body=body;}};}
 const handler=abyssIdentity({origin:'https://abyss.sheethole.net',internal:'http://127.0.0.1:4321'},()=>{throw Error('Must not call upstream');});
 let response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{}},response);assert.equal(response.status,410);
 response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{cookie:'__Host-abyss-session='+'a'.repeat(43),origin:'https://attacker.example'}},response);assert.equal(response.status,410);
});
test('game exit requests abandonment and rarity config applies to practice, HUD and restores',async()=>{
 const engine=await read('src/engine.js'),practice=await read('src/practice-run.js'),client=await read('src/authority-client.js'),state=await read('src/state.js'),powerups=await read('src/powerups.js');
 assert.match(engine,/window.addEventListener\('pagehide',leavePractice\)/);
 assert.match(engine,/player.maxHP=loadout.armor;player.hp=loadout.armor;configureAmmo\(loadout.ammo\)/);
 assert.doesNotMatch(practice,/sendBeacon|action:'abandon'|action:'heartbeat'/);
 assert.match(client,/action:'abandon'/);assert.match(client,/action:'claim',runId:state.runId/);
 assert.match(client,/sendBeacon/);assert.match(client,/listen\(window,'pagehide'/);assert.match(client,/updateFlightArmor\(state.player.hp,state.player.maxHP\)/);
 assert.match(state,/maxAmmo=capacity;ammo=capacity/);
 assert.match(powerups,/Math.min\(player.hp \+ 4, player.maxHP\)/);
 const {SHIP_LOADOUTS}=await import('../src/abyss-loadout.js');
 assert.ok(SHIP_LOADOUTS.red.armor<SHIP_LOADOUTS.orange.armor&&SHIP_LOADOUTS.red.ammo<SHIP_LOADOUTS.orange.ammo);
});

test('flight report only shows an SP award after a saved server receipt',async()=>{
 const {renderFlightReport,updateFlightReceipt}=await import('../src/practice-run.js');
 const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',style:{},hidden:false});return nodes.get(id);};
 const screen=node('startScreen');screen.querySelector=node;
 const previous=globalThis.document;
 globalThis.document={getElementById:node,body:{classList:{remove(){}}}};
 try{
  renderFlightReport({level:3,outcome:'death',runId:'session',receipt:null});
  assert.doesNotMatch(node('#run-save-status').textContent,/saved to your account/);
  updateFlightReceipt({status:'pending'},'session');
  assert.equal(node('#run-save-status').textContent,'Saving SP…');
  updateFlightReceipt({status:'saved',points:214,balance:714},'session');
  assert.equal(node('#run-points').textContent,'+214 SP');
  assert.equal(node('#run-balance').textContent,'714 SP');
  assert.match(node('#run-save-status').textContent,/saved to your account/);
 }finally{globalThis.document=previous;}
});
