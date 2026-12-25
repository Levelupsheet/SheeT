import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SKIP,placed,finishFacts} from '../src/race-result.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('the finish card words the place, time and gap, and drops anything out of range',()=>{
 assert.deepEqual(finishFacts(1,{time:64.07,lead:57.3}),{time:'1:04.07',gap:'57 m clear of 2nd'});
 assert.deepEqual(finishFacts(2,{time:67.42,behind:.42}),{time:'1:07.42',gap:'0.42 s behind 1st'});
 assert.deepEqual(finishFacts(4,{time:125,behind:0}),{time:'2:05.00',gap:'A photo finish with 3rd'});
 // The race page is same-origin but its message is still only decoration: bad values are ignored.
 assert.deepEqual(finishFacts(3,{time:1e9,behind:-4,lead:'x'}),{time:'',gap:''});
 assert.deepEqual(finishFacts(2,{time:'<b>',behind:NaN}),{time:'',gap:''});
 assert.deepEqual(finishFacts(1),{time:'',gap:''});
 assert.equal(placed(6),'6th');assert.equal(placed(0),'');assert.equal(placed(9),'');
});

test('the reward on the card is the one the flight rules pay',async()=>{
 // endRace skips this share of the wave's quota for each place; the card quotes the same table.
 const rules=await read('src/abyss-simulation.js');
 const table=rules.match(/const fraction=\[([\d.,]+)\]\[rank\]/);
 assert.ok(table,'endRace keeps its skip table');
 assert.deepEqual(table[1].split(',').map(v=>Math.round(Number(v)*100)),SKIP);
});

test('the race host calls the finish over the race, then the tunnel, and takes the server place',async()=>{
 const host=await read('src/wormhole.js');
 assert.match(host,/const card=rank\?finishCard\(rank,data,s\.stage\):null;/);
 assert.match(host,/event==='finish'\)leave\(Number\.isInteger\(rank\)&&rank>=1&&rank<=6\?rank:0,e\.data\)/,'a place outside 1 to 6 is no finish');
 assert.match(host,/result\.rank&&result\.rank!==rank/,'the place awarded by the server replaces the one called at the line');
 assert.match(host,/finally\{if\(!handed\)\{card\?\.close\(\);frame\.remove\(\);entry\.close\(\);home\.close\(\);\}\}/,'nothing is left on screen unless the flight was handed the cover to open');
 assert.match(host,/resolve\(\{\.\.\.result,cover:\{open\(point,ms\)\{card\?\.leave\(\);/,'the card and the tunnel leave together, when the flight opens the cover (G-7)');
 assert.doesNotMatch(host,/tunnel\('Finished /,'no second tunnel repeats the card (G-7)');
 assert.match(host,/No finish · the wave resumes where you left it/);
 assert.match(host,/void warmRace\(\)/);assert.match(host,/link\.rel=style\?'preload':'modulepreload'/);
 assert.doesNotMatch(host,/innerHTML=[^;]*\+/,'no race text is written as markup');
});

test('every stage setting has a wormhole name, and the game never titles its race "Quantum Sheet"',async()=>{
 const {readFileSync}=await import('node:fs');
 const {WORMHOLES,wormholeName}=await import('../src/wormhole-names.js');
 const {stageAt}=await import('../src/abyss-simulation.js');
 for(let stage=1;stage<=28;stage++){const name=wormholeName(stage);assert.equal(name,WORMHOLES[stageAt(stage).name.split(' · ').pop()],'stage '+stage);assert.notEqual(name,'The Wormhole');assert.ok(name.length>3);}
 assert.equal(new Set(Object.values(WORMHOLES)).size,14);
 const host=readFileSync(new URL('../src/wormhole.js',import.meta.url),'utf8');
 assert.doesNotMatch(host,/QUANTUM SHEET|Quantum SheeT|Entering the circuit/);
 assert.match(host,/tunnel\(wormholeName\(s\.stage\),'','Stage '\+s\.stage,\{stage:s\.stage,origin,delay:ENTRY_MS\}\)/);
});

test('the host passes the race page\'s rules version on, only to a server that named its own',()=>{
 const host=readFileSync(new URL('../src/wormhole.js',import.meta.url),'utf8');
 assert.match(host,/const tag=\(\)=>grid\?\.rules&&rules\?\{rules\}:\{\}/);
 assert.match(host,/request\('raceInput',\{seq:n,drive,\.\.\.tag\(\)\}\)/);
 assert.match(host,/request\(rank\?'raceFinish':'raceExit',tag\(\)\)/);
 assert.match(host,/reason==='race-rules'/);
 assert.match(host,/The game was updated/);
});
