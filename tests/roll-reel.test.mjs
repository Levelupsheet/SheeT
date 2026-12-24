import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The reel is presentation only. These checks pin the three promises it makes to the pilot.
const reveal=readFileSync(new URL('../src/ship-reveal.js',import.meta.url),'utf8');
const selector=readFileSync(new URL('../src/shipSelector.js',import.meta.url),'utf8');

test('the reel odds are the server weights: rarity first, then an unowned hull of that rarity',async()=>{
 globalThis.matchMedia??=()=>({matches:true});
 globalThis.document??={getElementById:()=>null,createElement:()=>({})};
 const {tierChances}=await import('../src/ship-reveal.js');
 const free={red:10,green:6,blue:3,orange:1,purple:1};
 const pool=(weights,taken=[])=>Object.entries(weights).flatMap(([color,weight])=>{
  const open=[1,2,3].filter(n=>!taken.some(t=>t.shipNum===n&&t.color===color));
  return open.map(shipNum=>({ship:{shipNum,color},weight:weight/open.length}));
 });
 const all=tierChances(pool(free));
 assert.equal(Math.round(all.red*1000),476);assert.equal(Math.round(all.green*1000),286);
 assert.equal(Math.round(all.blue*1000),143);assert.equal(Math.round(all.orange*1000),48);assert.equal(Math.round(all.purple*1000),48);
 // Owning two of three hulls in a tier does not lower that tier's chance; owning all three removes it.
 const some=tierChances(pool(free,[{shipNum:1,color:'red'},{shipNum:2,color:'red'}]));
 assert.equal(Math.round(some.red*1000),476);
 const none=tierChances(pool(free,[1,2,3].map(shipNum=>({shipNum,color:'red'}))));
 assert.equal(none.red,undefined);assert.equal(Math.round(none.green*1000),545);
 assert.match(selector,/FREE_ROLL=\{red:10,green:6,blue:3,orange:1,purple:1\},BOOSTED_ROLL=\{red:4,green:4,blue:6,orange:4,purple:3\}/);
});

test('the reel never draws the prize, never engineers a near miss and never writes to the profile',()=>{
 // The winning card is the receipt passed in; every other card comes from the same weighted draw.
 assert.match(reveal,/let pick=i===WIN\?ship:draw\(\)/);
 assert.doesNotMatch(reveal,/fetch\(|shipAction|localStorage/);
 // Only a repeat of the previous card, or the winner shown one card early, is redrawn.
 assert.match(reveal,/pick===last\|\|\(i===WIN-1&&pick===ship\)/);
 assert.doesNotMatch(reveal,/near.?miss/i);
});

test('no percentage is printed on the roll, and the reveal has no flash before or after the reel',()=>{
 assert.doesNotMatch(reveal,/reveal-odds|percent\(|chance'/);
 assert.doesNotMatch(readFileSync(new URL('../src/ship-reveal.css',import.meta.url),'utf8'),/reveal-odds/);
 // The reel covers the scan screen from the first frame; the large hull is dropped before the hangar is uncovered.
 assert.match(reveal,/if\(spin\)reel\.classList\.add\('spinning'\);\s*try\{/);
 assert.match(reveal,/stage3d\.shown\(ship\.image\);\s*await Promise\.race\(\[spinReel/);
 assert.match(reveal,/stage3d\.showcase\(null\);\s*document\.body\.classList\.remove\('revealing-hull'/);
});

test('every roll path hands the reel its own odds, and reduced motion skips the spin',()=>{
 assert.match(selector,/revealHull\(findShip\(guestData\.ship\),'Guest roll',rollPool\(FREE_ROLL\)\)/);
 assert.match(selector,/revealHull\(rolled,'First ship',rollPool\(FREE_ROLL\)\)/);
 assert.match(selector,/const reelPool=rollPool\(BOOSTED_ROLL,ownedShips\);\s*try\{\s*const data=await shipAction\('respin'/);
 assert.match(selector,/revealHull\(saved,'Boosted roll',reelPool\)/);
 assert.match(selector,/revealHull\(findShip\(receipt\.ship\),'Free replacement',reelPool\)/);
 assert.match(reveal,/const spin=!calm&&pool\?\.length>1/);
});
