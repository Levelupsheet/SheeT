// End-to-end check with REAL touch input: every tap is hit-tested first, so an
// invisible layer over a button fails the run (programmatic .click() would not).
// Needs Chrome and puppeteer-core, which are not project dependencies:
//   npm i --no-save puppeteer-core && npm run build && PORT=4173 node server.js &
//   MODE=guest node tools/e2e-touch.mjs
// MODE=verified plays a signed-in flight against the real server rules and needs
// ONDA_SERVER=<path to Ondapulse-/server>. MODE=stale needs STALE_AUTHORITY=<path
// to an older abyss-authority.js> and checks the fall back to a practice flight.
import puppeteer from 'puppeteer-core';
const MODE=process.env.MODE||'guest',tag=process.env.TAG||MODE;
const ship={shipNum:3,color:'purple'};
let run=null,authority=null,rewardPoints=null,balance=713,claims=0;
if(MODE==='verified'){authority=await import(process.env.ONDA_SERVER+'/abyss-authority.js');({rewardPoints}=await import(process.env.ONDA_SERVER+'/abyss-simulation.js'));}
if(MODE==='stale')authority=await import(process.env.STALE_AUTHORITY);
const b=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage();const errs=[];p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERROR',e.message);});
p.on('console',m=>{const t=m.text();if(m.type()==='error'&&!/GL Driver|404|Failed to load|GPU stall|WebGL|410/.test(t))console.log('console.error:',t.slice(0,200));});
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
if(authority){
 await p.setRequestInterception(true);
 p.on('request',req=>{
  const url=new URL(req.url());const json=(o,status=200)=>req.respond({status,contentType:'application/json',body:JSON.stringify(o)});
  if(url.pathname==='/api/sheet/profile')return json({signedIn:true,rewardsEnabled:true,rerollsEnabled:true,displayName:'maxheatt',pointsBalance:balance,ship,ownedShips:[ship,{shipNum:1,color:'blue'},{shipNum:2,color:'red'}]});
  if(url.pathname==='/api/sheet/authority'){
   const body=JSON.parse(req.postData()||'{}');
   if(body.action==='start'){run=authority.startAuthority(Date.now(),12345,ship.color);return json({...authority.inspectAuthority(run),ship});}
   if(body.action==='abandon'){if(run)run.simulation.status='abandoned';return json({runId:body.runId,status:'abandoned'});}
   if(body.action==='claim'){claims++;return json({reward:{status:'saved',points:rewardPoints(run.simulation),balance}});}
   if(body.action==='input'){
    const r=authority.advanceAuthority(run,body,Date.now());if(!r.state)return json({error:r.error},r.status);
    if(rewardPoints&&['death','timeout','completed','extracted'].includes(r.state.status)){balance=713+rewardPoints(run.simulation);r.state.reward={status:process.env.PENDING?'pending':'saved',points:rewardPoints(run.simulation),balance};}
    return json(r.state);
   }
   return json({});
  }
  req.continue();
 });
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fails=[];const check=(ok,label)=>{console.log((ok?'  ok   ':'  FAIL ')+label);if(!ok)fails.push(label);};
const center=async sel=>p.evaluate(sel=>{const el=document.querySelector(sel);if(!el)return null;const r=el.getBoundingClientRect();if(!r.width||!r.height)return null;const x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,ok:hit===el||el.contains(hit),by:hit?(hit.id||hit.className||hit.tagName):'nothing'};},sel);
async function tap(sel,label=sel){const c=await center(sel);check(Boolean(c&&c.ok),'tap '+label+(c?(c.ok?'':' (blocked by '+c.by+')'):' (not shown)'));if(c&&c.ok)await p.touchscreen.tap(c.x,c.y);return Boolean(c&&c.ok);}
const state=()=>p.evaluate(()=>{const s=globalThis.__abyss?.state;return s?{tick:s.tick,x:s.player.x,y:s.player.y,shots:s.shots,score:s.score,loot:s.loot,status:s.status,stage:s.stage,hp:s.player.hp,extract:Boolean(s.extract),version:s.version}:null;});
const shot=name=>process.env.SHOTS?p.screenshot({path:`${tag}-${name}.jpg`,type:'jpeg'}):null;
await p.goto(process.env.ABYSS_URL||'http://127.0.0.1:4173/');await wait(2600);
console.log('== hangar ('+MODE+')');
if(MODE==='guest'){await tap('#spin-button','Spin');await wait(4600);await tap('#claim-button','Use ship');await wait(900);}
await shot('hangar');
await tap('#open-settings','Settings');await wait(400);check(await p.evaluate(()=>document.getElementById('settingsSheet').open),'settings sheet opens');
await tap('#settingsSheet [data-setting="autofire"]','auto-fire toggle');await tap('#settingsSheet [data-setting="autofire"]','auto-fire toggle back');
await tap('#settingsSheet [data-close]','settings Done');await wait(300);
await tap('#open-codex','Flight manual');await wait(400);await tap('#codexSheet [data-close]','manual Close');await wait(300);
if(MODE!=='guest'){await tap('#previousClaimsBox summary','My ships');await wait(300);check(await p.evaluate(()=>document.querySelectorAll('#previousClaimsList button').length)===3,'three owned ships listed');await tap('#previousClaimsBox summary','My ships close');}
console.log('== launch');
await tap('#startButton','Start Game');await wait(5200);
check(await p.evaluate(()=>document.body.classList.contains('playing')),'flight is running');
let s0=await state();check(Boolean(s0),'flight state readable: '+JSON.stringify(s0));
if(MODE==='stale'){check(s0&&s0.version==='abyss-fixed-step-v6','old server falls back to a local v6 practice flight');}
for(const sel of ['#fireButton','#hud-pause','#gameCanvas'])check((await center(sel))?.ok,'reachable in flight: '+sel);
console.log('== steer by drag');
const canvas=await p.evaluate(()=>{const r=document.getElementById('gameCanvas').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height};});
const finger=await p.touchscreen.touchStart(canvas.l+canvas.w*.5,canvas.t+canvas.h*.7);await wait(250);
for(let i=0;i<=10;i++){await finger.move(canvas.l+canvas.w*(.5-.035*i),canvas.t+canvas.h*.7);await wait(40);}
await wait(600);const sLeft=await state();
for(let i=0;i<=20;i++){await finger.move(canvas.l+canvas.w*(.15+.035*i),canvas.t+canvas.h*.55);await wait(40);}
await wait(600);const sRight=await state();
check(sLeft&&s0&&sLeft.x<s0.x-60,'ship follows finger left ('+Math.round(s0?.x)+' → '+Math.round(sLeft?.x)+')');
check(sRight&&sRight.x>sLeft.x+150,'ship follows finger right ('+Math.round(sRight?.x)+')');
check(sRight&&sRight.y<s0.y-60,'ship follows finger up ('+Math.round(sRight?.y)+')');
console.log('== fire with a second finger while steering');
const fc=await center('#fireButton');const trigger=await p.touchscreen.touchStart(fc.x,fc.y);
for(let i=0;i<=24;i++){await finger.move(canvas.l+canvas.w*(.85-.03*i),canvas.t+canvas.h*.6);await wait(50);}
const sFire=await state();await shot('fire');
check(sFire&&sFire.shots>sRight.shots+5,'holding Fire shoots ('+sRight?.shots+' → '+sFire?.shots+')');
check(sFire&&sFire.x<sRight.x-100,'steering still works while firing');
await trigger.end();await wait(500);const sHold=await state();await wait(500);const sHold2=await state();
check(sHold2.shots===sHold.shots,'releasing Fire stops shooting');
await finger.end();
console.log('== pause');
await tap('#hud-pause','Pause');await wait(500);check(await p.evaluate(()=>document.getElementById('pauseMenu').open),'pause menu opens');
const p1=await state();await wait(800);const p2=await state();
if(MODE!=='verified')check(p2.tick===p1.tick,'guest flight freezes while paused');else check(p2.tick>p1.tick,'verified flight keeps running on the server');
await shot('pause');
await tap('#pauseMenu [data-pause="resume"]','Resume');await wait(500);check(!(await p.evaluate(()=>document.getElementById('pauseMenu').open)),'pause menu closes');
const p3=await state();await wait(500);const p4=await state();check(p4.tick>p3.tick,'flight resumes');
console.log('== extract');
await wait(Math.max(0,1500));
const ec=await center('#extractButton');check(ec?.ok&&!(await p.evaluate(()=>document.getElementById('extractButton').disabled)),'Extract is enabled after 5 s');
const quick=await p.touchscreen.touchStart(ec.x,ec.y);await wait(200);await quick.end();await wait(400);
check(!(await state()).extract,'a quick tap does not extract');
const hold=await p.touchscreen.touchStart(ec.x,ec.y);await wait(900);await hold.end();await wait(500);
check((await state())?.extract,'holding Extract starts the warp');await shot('warp');
await wait(4600);await shot('report');
check(await p.evaluate(()=>!document.getElementById('flightReport').hidden),'flight report shows');
check(!(await p.evaluate(()=>document.body.classList.contains('playing'))),'flight ended');
const report=await p.evaluate(()=>document.getElementById('flightReport').innerText.replace(/\s+/g,' '));console.log('  report:',report.slice(0,260));
check(/Extraction complete/.test(report),'report says extraction complete');
if(MODE==='verified'){check(/SP saved to your account/.test(report),'SP receipt shown');}
console.log('== back to hangar and fly again');
await tap('#flightReport [data-action="hangar"]','Hangar');await wait(1200);await shot('hangar2');
check(await p.evaluate(()=>getComputedStyle(document.getElementById('startScreen')).display!=='none'),'hangar is back');
if(MODE==='verified'){check(await p.evaluate(()=>document.getElementById('sheet-points-value').textContent)===balance.toLocaleString()+' SP','hangar SP balance updated to '+balance);check((await center('#previousClaimsBox summary'))?.ok,'My ships still available after a flight');}
await tap('#startButton','Start Game again');await wait(5200);
check(await p.evaluate(()=>document.body.classList.contains('playing')),'second flight is running');
const again=await state();check(again&&again.tick<400,'second flight is a fresh run (tick '+again?.tick+')');
await tap('#hud-pause','Pause');await wait(400);await tap('#pauseMenu [data-pause="abandon"]','Abandon');await wait(900);
check(/Flight abandoned/.test(await p.evaluate(()=>document.getElementById('flightReport').innerText)),'abandon shows a report');
await tap('#flightReport [data-action="again"]','Fly again');await wait(5200);
check(await p.evaluate(()=>document.body.classList.contains('playing')),'Fly again starts a flight');
console.log(fails.length?'\nFAILED '+fails.length+': '+fails.join(' | '):'\nALL PASSED','· page errors:',errs.length);
await b.close();
process.exitCode=fails.length||errs.length?1:0;
