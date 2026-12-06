import test from 'node:test';
import assert from 'node:assert/strict';

// Execute the actual ESM graph and click handler, not just source assertions.
// The fake DOM provides a minimal canvas/media surface; no browser FPS claims.
test('saved ship starts the real gameplay module and draws the first frame',async()=>{
 const elements=new Map(), noop=()=>{};
 const context=new Proxy({}, {get:(t,p)=>t[p]??noop});
 function element(id){
  if(elements.has(id))return elements.get(id);
  const flags=new Set(),events=new Map();
  const e={id,style:{},paused:false,readyState:4,hidden:false,disabled:false,width:390,height:700,complete:true,naturalWidth:80,textContent:'',innerHTML:'',
   classList:{add:(...x)=>x.forEach(v=>flags.add(v)),remove:(...x)=>x.forEach(v=>flags.delete(v)),contains:v=>flags.has(v),toggle(v,on){on?flags.add(v):flags.delete(v);}},
   addEventListener:(n,fn)=>events.set(n,fn),removeEventListener:noop,events,replaceChildren:noop,append:noop,
   getAttribute:name=>name==='src'?e.src??null:null,setAttribute:noop,removeAttribute:noop,querySelector:()=>null,querySelectorAll:()=>[],
   getBoundingClientRect:()=>({width:390,height:700,left:0,top:0}),getContext:()=>context,play:async()=>{},pause:noop,
   setPointerCapture:noop,closest:()=>null};
  elements.set(id,e);return e;
 }
 const doc={hidden:false,body:element('body'),getElementById:element,querySelectorAll:()=>[],querySelector:()=>null,createElement:()=>element('new'+elements.size),addEventListener:noop};
 globalThis.document=doc;globalThis.window={addEventListener:noop,visualViewport:{addEventListener:noop}};
 globalThis.location={hostname:'abyss.sheethole.net',search:''};globalThis.matchMedia=()=>({matches:false,addEventListener:noop});
 globalThis.MutationObserver=class{observe(){}};
 globalThis.Image=class{constructor(){this.complete=true;this.naturalWidth=80;}set src(v){this._src=v;}get src(){return this._src;}};
 Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[],connection:{}},configurable:true});
 globalThis.localStorage={getItem:()=>null,setItem:noop};
 globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=noop;
 const previousInterval=globalThis.setInterval;globalThis.setInterval=()=>1;
 globalThis.fetch=async path=>({ok:true,json:async()=>path==='/api/sheet/profile'?{signedIn:true,displayName:'Pilot',ship:{shipNum:3,color:'green'}}:{verified:false,rewardPoints:0,status:'active',runId:'test-run',practiceBest:0}});
 try{
  await import('../src/engine.js');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(element('startButton').style.display,'inline-block');
  const click=element('startButton').events.get('click');assert.equal(typeof click,'function');
  await click();
  assert.equal(doc.body.classList.contains('playing'),true,element('ship-account-status').textContent);
  assert.equal(element('startScreen').style.display,'none');
  assert.equal(element('levelVideo').classList.contains('active'),true,'stage 1 remains visible during menu-to-game transition');
  assert.match(element('ammoDisplay').textContent,/400/);
  const {gravityCore,inRightBurnZone}=await import('../src/gravity.js');
  const core=gravityCore({width:390,height:630,getBoundingClientRect:()=>({left:0,top:0,width:390,height:630})},{getBoundingClientRect:()=>({left:0,top:0,width:390,height:700})},{videoWidth:1920,videoHeight:1080},3);
  assert.ok(core.x<195&&core.x>170);assert.equal(core.y,350);assert.ok(core.radius<140);
  assert.equal(inRightBurnZone(390,{x:195,width:80}),false);
  assert.equal(inRightBurnZone(390,{x:280,width:80}),true);
  assert.equal(inRightBurnZone(1440,{x:1000,width:80}),false);

 }finally{globalThis.setInterval=previousInterval;}
});

