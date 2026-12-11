import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('3D stage is inert without a browser canvas and never blocks the 2D game',async()=>{
 const {stage3d}=await import('../src/render3d.js');
 assert.equal(stage3d.active,false);
 assert.equal(stage3d.toGame(10,10),null);
 assert.doesNotThrow(()=>{stage3d.frame({width:390,height:700,player:null});stage3d.idle();stage3d.showcase(null,null);});
});
test('3D stage is presentation only and both flight modes keep their 2D fallback',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const stage=await read('src/render3d.js'),engine=await read('src/engine.js'),authority=await read('src/authority-client.js'),state=await read('src/state.js');
 assert.doesNotMatch(stage,/fetch\(|addScore|setAmmo|finishPractice/);
 assert.match(engine,/if \(!stage3d\.active\) return;/);
 assert.match(authority,/if\(stage3d\.active\)\{/);
 assert.match(authority,/stage3d\.toGame\(event\.clientX,event\.clientY\)\|\|flightTarget\(/);
 assert.match(state,/stage3d\.toGame\(event\.clientX, event\.clientY\) \|\| \{/);
});
