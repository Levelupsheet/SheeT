import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('signed-in practice never reads or writes browser high score and all terminal paths submit a result',async()=>{
 const engine=await read('src/engine.js'),meteor=await read('src/meteors.js'),ui=await read('src/UI.js'),practice=await read('src/practice-run.js');
 assert.doesNotMatch(engine,/localStorage/);
 assert.match(engine,/setMeteorState\(level, true, 0, best, !signedIn\)/);
 assert.match(meteor,/if\(persistGuestScore\).*localStorage.setItem/);
 assert.match(engine,/finishPractice.*'completed'/);assert.match(engine,/finishPractice.*'timeout'/);assert.match(engine,/finishPractice.*'death'/);
 assert.match(ui,/finishPractice\(score,currentLevel,'completed'\)/);
 assert.match(practice,/data.verified!==false\|\|data.rewardPoints!==0/);
 assert.match(practice,/if\(!signedIn\)/);
 assert.match(practice,/Practice score saved \(unverified\)/);
});
test('practice proxy refuses unauthenticated or cross-origin writes',async()=>{
 const {abyssIdentity}=await import('../sheet-auth.js');
 function res(){return {status:null,writeHead(status){this.status=status;},end(body){this.body=body;}};}
 const handler=abyssIdentity({origin:'https://abyss.sheethole.net',internal:'http://127.0.0.1:4321'},()=>{throw Error('Must not call upstream');});
 let response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{}},response);assert.equal(response.status,401);
 response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{cookie:'__Host-abyss-session='+'a'.repeat(43),origin:'https://attacker.example'}},response);assert.equal(response.status,403);
});
test('game exit requests abandonment and rarity config applies to practice, HUD and restores',async()=>{
 const engine=await read('src/engine.js'),practice=await read('src/practice-run.js'),client=await read('src/authority-client.js'),state=await read('src/state.js'),powerups=await read('src/powerups.js');
 assert.match(engine,/window.addEventListener\('pagehide',leavePractice\)/);
 assert.match(engine,/player.maxHP=loadout.armor;player.hp=loadout.armor;configureAmmo\(loadout.ammo\)/);
 assert.match(practice,/sendBeacon/);assert.match(practice,/action:'abandon'/);assert.match(practice,/action:'heartbeat'/);
 assert.match(client,/sendBeacon/);assert.match(client,/listen\(window,'pagehide'/);assert.match(client,/state.player.hp\/state.player.maxHP/);
 assert.match(state,/maxAmmo=capacity;ammo=capacity/);
 assert.match(powerups,/Math.min\(player.hp \+ 4, player.maxHP\)/);
 const {SHIP_LOADOUTS}=await import('../src/abyss-loadout.js');
 assert.ok(SHIP_LOADOUTS.red.armor<SHIP_LOADOUTS.orange.armor&&SHIP_LOADOUTS.red.ammo<SHIP_LOADOUTS.orange.ammo);
});
