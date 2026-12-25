import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {createSimulation} from '../src/abyss-simulation.js';

test('the scripted pilot is reached only in a test build, and the shipped bundle has none of it',()=>{
 const session=readFileSync(new URL('../src/local-session.js',import.meta.url),'utf8');
 assert.match(session,/const TEST=import\.meta\.env\?\.MODE==='test';/);
 assert.match(session,/const start=TEST\?seededStart\(\):null;/);
 assert.match(session,/if\(TEST\)\{globalThis\.__sim=sim;input=autopilot\(sim,input\);\}/);
 const dist=new URL('../dist-guest/assets/',import.meta.url);
 if(existsSync(dist))for(const file of readdirSync(dist).filter(f=>f.endsWith('.js'))){
  const text=readFileSync(new URL(file,dist),'utf8');
  assert.doesNotMatch(text,/__manual|__sim\b|[?&]?['"]qs['"]/,file);
 }
});
test('without its query the pilot changes nothing; with it, it flies and fires inside the field',async()=>{
 const {seededStart,autopilot}=await import('../src/test-pilot.js');
 const real=()=>({dx:1,dy:0,fire:false,target:null});
 globalThis.location={search:''};
 assert.equal(seededStart(),null);
 const sim=createSimulation(123,'red');
 assert.equal(autopilot(sim,real),real);
 globalThis.location={search:'?qs=4&bot=1&god=1'};
 assert.deepEqual(seededStart(),{stage:4,seed:123,level:18,warps:3});
 const fly=autopilot(sim,real),c=fly();
 assert.equal(c.fire,true);assert.ok(c.target.x>=0&&c.target.x<=720&&c.target.y>=0&&c.target.y<=1280);
 assert.equal(sim.player.hp,sim.player.maxHP);
 delete globalThis.location;
});
test('the planet is warmed while it approaches, entered on landing and dropped when the landing is declined',()=>{
 const landing=readFileSync(new URL('../src/landing.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
 assert.match(landing,/url\.searchParams\.set\('warm','1'\)/);
 assert.match(landing,/const warm=warmPlanet\?\.key===url\.href\?warmPlanet:null;/);
 assert.match(landing,/if\(warm\)\{frame\.style\.visibility='visible';frame\.contentWindow\.postMessage\(\{type:'k9-enter',shown:true\},location\.origin\);\}/);
 assert.match(landing,/clock\.cancel\(\);skipStage=stage;hide\(\);cool\(\);/);
 assert.match(landing,/if\(warmed!==stage\)\{warmed=stage;warm\?\.\(stage\);\}/);
 assert.match(landing,/dispose\(\)\{checking\?\.abort\(\);clearPlanet\(\);cool\(\);/);
});
