import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('3D stage is inert without a browser canvas and never blocks the 2D game',async()=>{
 const {stage3d}=await import('../src/render3d.js');
 assert.equal(stage3d.active,false);
 assert.equal(stage3d.toGame(10,10),null);
 assert.doesNotThrow(()=>{stage3d.frame({width:390,height:700,player:null});stage3d.idle();stage3d.showcase(null,null);stage3d.setQuality('saver');});
});
test('renderers are presentation only and both flight modes keep a 2D fallback',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const stage=await read('src/render3d.js'),flat=await read('src/render2d.js'),flight=await read('src/flight.js'),controls=await read('src/controls.js');
 for(const src of [stage,flat])assert.doesNotMatch(src,/fetch\(|stepSimulation|createSimulation|recordFlight/);
 assert.match(flight,/if\(stage3d\.active\)\{/);assert.match(flight,/else render2d\(canvas,v,flight\.session\.image,now\)/);
 assert.match(controls,/const point=stage3d\.toGame\(event\.clientX,event\.clientY\);/);
 assert.match(controls,/return flightTarget\(/);
});
