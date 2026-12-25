import test from 'node:test';
import assert from 'node:assert/strict';
import {loadShipImage} from '../src/ship-image.js';
import {readFile} from 'node:fs/promises';
test('ship loader catches synchronous, cached and delayed loads without hanging',async()=>{
 const sync={naturalWidth:80,complete:false,set src(v){this.onload();}};
 assert.equal(await loadShipImage(sync,'/ship.png',50),sync);
 const cached={naturalWidth:80,complete:true,set src(v){}};
 assert.equal(await loadShipImage(cached,'/ship.png',50),cached);
 const delayed={naturalWidth:0,complete:false,set src(v){setTimeout(()=>{this.naturalWidth=80;this.onload?.();},5);}};
 assert.equal(await loadShipImage(delayed,'/ship.png',50),delayed);
 const failed={naturalWidth:0,complete:false,set src(v){this.onerror();}};
 await assert.rejects(loadShipImage(failed,'/bad.png',50));
 const hung={naturalWidth:0,complete:false,set src(v){}};
 await assert.rejects(loadShipImage(hung,'/slow.png',5));
});
test('startup awaits image and never submits local scores; signed-in menu does not fabricate balance',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const engine=await read('src/engine.js'),practice=await read('src/practice-run.js'),menu=await read('SheeTyGame.html'),selector=await read('src/shipSelector.js');
 assert.match(engine,/await loadShipImage\(new Image\(\),ship.image\)/);
 assert.match(engine,/finally\{starting=false;startButton.disabled=false/);
 assert.doesNotMatch(practice,/fetch\(/);
 assert.doesNotMatch(menu,/Practice best/i);
 assert.match(menu,/id="sheet-points" hidden/);
 assert.match(menu,/— SP/);
 assert.match(selector,/Number.isSafeInteger\(data.pointsBalance\)/);
 // One field guide replaces the hangar's Mission briefing and the Flight manual.
 assert.doesNotMatch(menu,/id="legend"|Mission briefing|Flight manual/);
 assert.match(menu,/<dialog id="codexSheet"[^>]*aria-labelledby="codex-title"/);
 assert.match(menu,/id="open-codex"[^>]*aria-label="Field guide"/);
 assert.doesNotMatch(menu,/Wallet coming soon/);
 assert.match(selector,/accountStatus.textContent=displayName/);
});


test('stage one reuses a playing video without hiding it and mobile hangar uses owned selection',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const levels=await read('src/levels.js'),menu=await read('SheeTyGame.html'),selector=await read('src/shipSelector.js'),css=await read('src/hub.css');
 assert.match(levels,/if\(video.getAttribute\('src'\)!==/);
 assert.match(levels,/video.play\(\).then\(reveal\)/);
 assert.match(menu,/<details id="previousClaimsBox" hidden>/);
 assert.match(selector,/shipAction\('select',\{shipNum:ship.shipNum,color:ship.color\}\)/);
 assert.match(selector,/data.ownedShips/);
 // The hub fits the viewport and never scrolls as a page.
 assert.match(css,/\.hub\{[^}]*height:100dvh;overflow:hidden/);
});
