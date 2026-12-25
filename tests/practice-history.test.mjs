import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('local flights never contact a server or persist account scores; every ending shows a report',async()=>{
 const local=await read('src/local-session.js'),flight=await read('src/flight.js'),practice=await read('src/practice-run.js'),settings=await read('src/settings.js');
 for(const src of [local,practice])assert.doesNotMatch(src,/fetch\(|sendBeacon|localStorage/);
 assert.doesNotMatch(settings,/fetch\(|sendBeacon/);
 assert.match(flight,/renderFlightReport\(\{level:state\.stage,outcome,runId,receipt:state\.reward\|\|null,stats,records\}\)/);
 assert.match(flight,/guest\?localSession/);
 assert.match(flight,/if\(guest&&v.status!=='active'\)/);
 assert.doesNotMatch(flight,/__abyss/);
 assert.match(flight,/flight\.session\.mode==='verified'\?state\.runId:null/);
 for(const outcome of ['extracted','completed','timeout','death','abandoned','interrupted'])assert.match(practice,new RegExp(outcome+':\\{title'));
});
test('retired practice endpoint refuses every request without contacting upstream',async()=>{
 const {abyssIdentity}=await import('../sheet-auth.js');
 function res(){return {status:null,writeHead(status){this.status=status;},end(body){this.body=body;}};}
 const handler=abyssIdentity({origin:'https://abyss.sheethole.net',internal:'http://127.0.0.1:4321'},()=>{throw Error('Must not call upstream');});
 let response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{}},response);assert.equal(response.status,410);
 response=res();await handler({url:'/api/sheet/practice',method:'POST',headers:{cookie:'__Host-abyss-session='+'a'.repeat(43),origin:'https://attacker.example'}},response);assert.equal(response.status,410);
});
test('verified exit abandons the server run and rarity loadouts stay ordered',async()=>{
 const client=await read('src/authority-client.js'),flight=await read('src/flight.js');
 assert.match(client,/action:'abandon'/);assert.match(client,/action:'claim',runId:state.runId/);assert.match(client,/sendBeacon/);
 assert.match(flight,/window\.addEventListener\('pagehide',onLeave\)/);
 const {SHIP_LOADOUTS}=await import('../src/abyss-loadout.js');
 assert.ok(SHIP_LOADOUTS.red.armor<SHIP_LOADOUTS.orange.armor&&SHIP_LOADOUTS.red.ammo<SHIP_LOADOUTS.orange.ammo);
});
test('flight report shows SP only after a saved server receipt and shards by outcome',async()=>{
 const {renderFlightReport,updateFlightReceipt}=await import('../src/practice-run.js');
 const made=[];
 const node=(tag='div')=>{const n={tag,children:[],dataset:{},style:{},className:'',textContent:'',id:'',hidden:false,attrs:{},
  append(...c){this.children.push(...c);},replaceChildren(...c){this.children=c;},setAttribute(k,v){this.attrs[k]=v;},focus(){},
  querySelector(sel){const find=x=>{for(const c of x.children){if(sel==='#'+c.id)return c;const r=find(c);if(r)return r;}return null;};return find(this);}};made.push(n);return n;};
 const host=node(),screen=node();
 const previous=globalThis.document;
 globalThis.document={createElement:node,getElementById:id=>id==='flightReport'?host:screen,body:{classList:{remove(){}}}};
 try{
  renderFlightReport({level:3,outcome:'death',runId:'session',receipt:null,stats:{score:120,loot:9}});
  const text=()=>JSON.stringify(host,(k,v)=>k==='children'||k==='textContent'||typeof v!=='object'?v:v);
  assert.match(text(),/Hull lost/);assert.match(text(),/Shards lost/);assert.match(text(),/Lost: the shards aboard\. The hull went down before you extracted\./);
  assert.doesNotMatch(host.querySelector('#run-save-status').textContent,/saved to your account/);
  updateFlightReceipt({status:'pending'},'session');assert.equal(host.querySelector('#run-save-status').textContent,'Saving SP…');
  updateFlightReceipt({status:'saved',points:214,balance:714},'session');
  assert.equal(host.querySelector('#run-points').textContent,'+214 SP');assert.equal(host.querySelector('#run-balance').textContent,'714 SP');
  renderFlightReport({level:7,outcome:'extracted',runId:null,receipt:null,stats:{score:300,loot:42}});
  assert.match(text(),/Extraction complete/);assert.match(text(),/\+42/);
  assert.match(host.querySelector('#run-save-status').textContent,/Connection interrupted/);
 }finally{globalThis.document=previous;}
});
test('the report offers a deposit and a repair only for a settled flight, and explains an unsaved one',async()=>{
 const {renderFlightReport,nextSteps}=await import('../src/practice-run.js');
 const stats={score:900,loot:31,bossLoot:{crystals:1,fxp:8},visits:[{shards:1,items:[],loot:{crystals:2,fxp:16}}],hull:{wear:3,max:22}};
 assert.deepEqual(nextSteps(stats,true).map(s=>[s.action,s.label]),[['deposit','Deposit 3 crystals · +24 FXP'],['repair','Repair hull · 19/22']]);
 assert.deepEqual(nextSteps({...stats,bossLoot:{crystals:1,fxp:8},visits:[]},true).map(s=>s.label),['Deposit 1 crystal · +8 FXP','Repair hull · 19/22']);
 // Nothing was settled: the server changed neither the vault nor the hull, so nothing is offered.
 assert.deepEqual(nextSteps(stats,false),[]);
 assert.deepEqual(nextSteps({...stats,guest:true},true),[]);
 assert.deepEqual(nextSteps({score:1,loot:2,hull:{wear:0,max:22}},true),[]);
 const node=(tag='div')=>({tag,children:[],dataset:{},style:{},className:'',textContent:'',id:'',hidden:false,attrs:{},scrollTop:9,
  append(...c){this.children.push(...c);},replaceChildren(...c){this.children=c;},setAttribute(k,v){this.attrs[k]=v;},focus(){},
  querySelector(sel){const find=x=>{for(const c of x.children){if(sel==='#'+c.id)return c;const r=find(c);if(r)return r;}return null;};return find(this);}});
 const host=node(),screen=node(),previous=globalThis.document;
 globalThis.document={createElement:node,getElementById:id=>id==='flightReport'?host:screen,body:{classList:{remove(){}}}};
 const text=()=>JSON.stringify(host,(k,v)=>k==='children'||k==='textContent'||typeof v!=='object'?v:v);
 try{
  renderFlightReport({level:2,outcome:'extracted',runId:'r',receipt:null,stats});
  assert.match(text(),/Deposit 3 crystals · \+24 FXP/);assert.match(text(),/Repair hull · 19\/22/);
  for(const why of [['away',/Away too long/i,/past the pause limit/],['pauses',/No pauses left/i,/no pauses left, so this flight could not be saved/],
   ['hidden',/Game in background/i,/went to the background/],['connection',/Connection lost/i,/did not come back in time/]]){
   renderFlightReport({level:2,outcome:'interrupted',runId:'r',receipt:null,stats:{...stats,reason:why[0]}});
   assert.match(text(),why[1]);assert.match(text(),why[2]);
   assert.doesNotMatch(text(),/Deposit 3 crystals|Repair hull/,'an unsaved flight offers no deposit or repair');
  }
  renderFlightReport({level:2,outcome:'death',runId:'r',receipt:null,stats});
  assert.doesNotMatch(text(),/Sell banked shards/,'a lost flight does not advertise selling shards');
 }finally{globalThis.document=previous;}
});

test('the report counts bosses in space and on the ground, and always offers the way back to the Universe',async()=>{
 const {bossesBeaten}=await import('../src/practice-run.js');
 // Owner recording, 24 December: one guardian in space and the Relay Keeper on the planet read "Bosses 1".
 assert.equal(bossesBeaten({bossesDown:1,visits:[{shards:1,items:[1,2]}]}),2);
 assert.equal(bossesBeaten({bossesDown:1,visits:[{shards:0,items:[1]}]}),1,'a visit that left before the boss fell adds none');
 assert.equal(bossesBeaten({}),0);
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/practice-run.js',import.meta.url),'utf8'),flight=readFileSync(new URL('../src/flight.js',import.meta.url),'utf8');
 assert.match(source,/actions\.append\(again,hangar,universe\)/);
 assert.match(source,/'Return to Universe'/);assert.match(source,/'Sign in to keep this'/);
 assert.doesNotMatch(source+flight,/Restart game|Sign in & save|on top of the shards above/);
});

test('the debrief headlines each outcome, draws the route from the server trail and survives none',async()=>{
 const {renderFlightReport,routeOf}=await import('../src/practice-run.js');
 const node=(tag='div')=>({tag,children:[],dataset:{},style:{},className:'',textContent:'',id:'',hidden:false,attrs:{},
  append(...c){this.children.push(...c);},replaceChildren(...c){this.children=c;},setAttribute(k,v){this.attrs[k]=v;},focus(){},
  querySelector(sel){const find=x=>{for(const c of x.children){if(sel==='#'+c.id)return c;const r=find(c);if(r)return r;}return null;};return find(this);}});
 const host=node(),screen=node(),previous=globalThis.document;
 globalThis.document={createElement:node,getElementById:id=>id==='flightReport'?host:screen,body:{classList:{remove(){}}}};
 const words=()=>{const out=[];const walk=x=>{if(x.textContent)out.push(x.textContent);x.children.forEach(walk);};walk(host);return out.join(' | ');};
 try{
  for(const [outcome,title] of [['extracted','Extraction complete'],['death','Hull lost'],['timeout','Out of time']]){
   renderFlightReport({level:4,outcome,runId:null,receipt:null,stats:{score:10,loot:5}});
   assert.match(words(),new RegExp('\\| '+title+' \\|'));
   assert.match(words(),/Fly again \| Hangar \| Return to Universe/);
   assert.doesNotMatch(words(),/undefined|NaN/);
  }
  // No trail (an offline guest flight): launch, then where it ended.
  assert.deepEqual(routeOf({},3,'extracted').map(s=>[s.kind,s.label,s.note]),[['launch','Launch',''],['end','Stage 3','Extracted']]);
  assert.deepEqual(routeOf({trail:[]},1,'death').map(s=>s.note),['','Hull lost']);
  // No trail but this page's own tally: planets, then races, without stage numbers.
  assert.deepEqual(routeOf({visits:[{shards:1,items:[2]}],races:[2]},5,'timeout').map(s=>s.kind+':'+s.note),['launch:','planet:Boss beaten','race:2nd place','end:Out of time']);
  // The server's trail, in order: a planet follows the guardian of its stage; a race shows its place.
  const trail=[{kind:'planet',stage:1,won:true,shards:1,items:2},{kind:'race',stage:2,rank:4},{kind:'planet',stage:3,won:false,shards:0,items:0},{kind:'junk'},null];
  assert.deepEqual(routeOf({trail},4,'extracted').map(s=>s.kind+':'+s.note),
   ['launch:','guardian:Stage 1','planet:Boarded','race:4th place','guardian:Stage 3','planet:Left early','end:Extracted']);
  renderFlightReport({level:4,outcome:'extracted',runId:null,receipt:null,stats:{score:10,loot:5,trail}});
  assert.match(words(),/Recovered component \| Planet salvage \| Each one supplies one part for station upgrades\. \| ×2/);
  assert.match(words(),/Wormhole race: 4th of 6/);
  assert.doesNotMatch(words(),/undefined|NaN/);
 }finally{globalThis.document=previous;}
});
test('the grade is four visible criteria, one point each, and only for a flight that ran its course',async()=>{
 const {gradeOf}=await import('../src/practice-run.js');
 const clean=gradeOf({bossesDown:2,races:[1]},'extracted');
 assert.equal(clean.letter,'S');assert.deepEqual(clean.checks.map(c=>c.met),[true,true,true,true]);
 assert.deepEqual(clean.checks.map(c=>c.label),['Hull intact','Beat the clock','2 bosses beaten','Race: 1st place']);
 assert.equal(gradeOf({},'extracted').letter,'B');
 assert.equal(gradeOf({bossesDown:1,races:[5]},'death').letter,'B');
 assert.deepEqual(gradeOf({bossesDown:1},'timeout').checks.map(c=>c.met),[true,false,true,false]);
 assert.equal(gradeOf({trail:[{kind:'race',stage:2,rank:3}]},'extracted').letter,'A');
 assert.equal(gradeOf({},'abandoned'),null);assert.equal(gradeOf({},'interrupted'),null);
});
test('the debrief staging and its capture hook stay out of a browserless test and the shipped bundle',async()=>{
 const {readFileSync,readdirSync,existsSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/practice-run.js',import.meta.url),'utf8');
 assert.match(source,/if\(import\.meta\.env\?\.MODE==='test'\)globalThis\.__debrief=renderFlightReport;/);
 const {stageDebrief,endDebrief}=await import('../src/debrief.js');
 // No layout, no frames: staging is a no-op and ending it twice is safe.
 stageDebrief({}, {}, {});endDebrief();endDebrief();
 const dist=new URL('../dist-guest/assets/',import.meta.url);
 if(existsSync(dist))for(const file of readdirSync(dist).filter(f=>f.endsWith('.js'))){
  assert.doesNotMatch(readFileSync(new URL(file,dist),'utf8'),/__debrief/,file);
 }
});
