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
 assert.match(practice,/No SheeT Points awarded/);
});
test('practice proxy refuses unauthenticated or cross-origin writes',async()=>{
 const {abyssIdentity}=await import('../sheet-auth.js');
 function res(){return {status:null,writeHead(status){this.status=status;},end(body){this.body=body;}};}
 const handler=abyssIdentity({origin:'https://abyss.sheethole.net',internal:'http://127.0.0.1:4321'},()=>{throw Error('Must not call upstream');});
 let response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{}},response);assert.equal(response.status,401);
 response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{cookie:'__Host-abyss-session='+'a'.repeat(43),origin:'https://attacker.example'}},response);assert.equal(response.status,403);
});
