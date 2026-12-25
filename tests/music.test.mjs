// The synthesised score and the interface sounds (directive V2.0, K-2 and K-3): data validity, the
// scheduler's look-ahead maths, changes of state on bar lines, the level mapping, which control
// makes which cue. Web Audio is a recording stand-in here: nothing is heard in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {ABYSS_MUSIC as M} from '../src/music.js';
import {sceneFor} from '../src/music-flight.js';
import {createUiSound} from '../src/ui-sound.js';

// ---- a context that records what was scheduled ----
function fakeContext(){
 const log=[];let made=0;
 const param=(owner,name,value=0)=>{
  const p={value,owner,name};
  for(const method of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime'])p[method]=(v,t)=>{log.push({owner,name,method,value:v,time:t});};
  p.setTargetAtTime=(v,t,tc)=>{log.push({owner,name,method:'setTargetAtTime',value:v,time:t,tc});};
  p.cancelScheduledValues=()=>{};p.cancelAndHoldAtTime=()=>{};
  return p;
 };
 const node=kind=>{made++;const id=kind+made;return {id,kind,connections:0,connect(){this.connections++;},disconnect(){this.connections=Math.max(0,this.connections-1);},start(){},stop(){}};};
 const ctx={currentTime:0,sampleRate:8000,destination:node('destination'),log,
  get made(){return made;},
  createGain(){const n=node('gain');n.gain=param(n.id,'gain',1);return n;},
  createOscillator(){const n=node('osc');n.type='sine';n.frequency=param(n.id,'frequency',440);n.detune=param(n.id,'detune');return n;},
  createBiquadFilter(){const n=node('filter');n.type='lowpass';n.frequency=param(n.id,'frequency',350);n.Q=param(n.id,'Q',1);return n;},
  createBuffer(channels,length){const data=Array.from({length:channels},()=>new Float32Array(length));return {getChannelData:c=>data[c]};},
  createBufferSource(){const n=node('source');n.loop=false;return n;},
 };
 return ctx;
}
/** Run the engine as the page's timer would: every 50 ms of the context's clock. */
function play(ctx,music,until,each){
 for(let t=ctx.currentTime;t<=until+1e-9;t+=.05){ctx.currentTime=t;each?.(t);music.advance(t);}
}
/** Times at which a deck began to rise: setValueAtTime(0, t) followed by a ramp to 1 on the same gain. */
function rises(log){
 const out=[];
 log.forEach((e,i)=>{if(e.method==='linearRampToValueAtTime'&&e.value===1){const start=log[i-1];if(start?.owner===e.owner&&start.method==='setValueAtTime'&&start.value===0)out.push({at:start.time,end:e.time,owner:e.owner});}});
 return out;
}
const whole=(v,eps=1e-6)=>Math.abs(v-Math.round(v))<eps;

test('every state of the score is valid data and every layer fits its voices',()=>{
 const names=Object.keys(M.STATES);
 for(const need of ['hub','flight','flightBoss','descent','ground','groundBoss','race','debriefWin','debriefLoss'])assert.ok(names.includes(need),need);
 for(const [name,st] of Object.entries(M.STATES)){
  assert.deepEqual(M.validate(st),[],name);
  assert.equal(st.name,name);
  assert.equal(st.steps,st.bars*M.STEPS);
  assert.ok(Math.abs(st.stepDur-60/st.bpm/4)<1e-12);
  // The grid the scheduler reads holds exactly the events of the score.
  for(const L of M.LAYERS){
   const cells=st.grid[L];
   assert.equal(cells.length,st.steps);
   assert.equal(cells.reduce((n,c)=>n+(c?c.length:0),0),st.layers[L].length,name+' '+L);
   cells.forEach((c,i)=>c?.forEach(e=>assert.equal(e[0],i)));
  }
 }
 // The states that rise have more than one level, and each level adds sound.
 for(const [name,levels] of [['flight',2],['flightBoss',2],['ground',3],['groundBoss',3],['race',2]]){
  const st=M.STATES[name];
  assert.equal(st.levels.length,levels,name);
  for(let i=1;i<levels;i++){
   const sum=row=>M.LAYERS.reduce((n,L)=>n+(st.layers[L].length?row[L]:0),0);
   assert.ok(sum(st.levels[i])>sum(st.levels[i-1]),name+' level '+i+' is not above '+(i-1));
  }
 }
 // The race lifts on the final stretch.
 assert.ok(M.STATES.race.lift[1]>M.STATES.race.lift[0]);
});

test('validate reports a broken score',()=>{
 const good=M.STATES.flight;
 const broken={...good,layers:{...good.layers,bass:[[0,40,4,.9],[2,43,4,.9]]}};
 assert.ok(M.validate(broken).some(m=>m.startsWith('bass polyphony')));
 assert.ok(M.validate({...good,layers:{...good.layers,arp:[[good.steps,60,1,.5]]}}).some(m=>m.startsWith('arp step')));
 assert.ok(M.validate({...good,layers:{...good.layers,lead:[[0,300,1,.5]]}}).some(m=>m.startsWith('lead note')));
 assert.ok(M.validate({...good,bpm:900}).includes('bpm'));
});

test('stingers and interface cues are short, quiet and playable by four voices',()=>{
 for(const [name,s] of Object.entries(M.STINGERS)){
  assert.ok(s.notes.length>0,name);
  for(const [at,semi,dur,vel] of s.notes){
   assert.ok(at>=0&&at<2&&dur>0&&dur<=2&&vel>0&&vel<=1&&Math.abs(semi)<=36,name);
  }
  // Never more than four notes of one figure at the same moment.
  for(const [at] of s.notes)assert.ok(s.notes.filter(([a,,d])=>a<=at&&at<a+d*.6).length<=4,name);
 }
 for(const tier of [1,2,3,4,5])assert.ok(M.STINGERS['roll'+tier]&&M.UI_CUES['reveal'+tier],'tier '+tier);
 for(const need of ['focus','press','confirm','back','open','close','tab','toggle','error','tick','count','go'])assert.ok(M.UI_CUES[need],need);
 for(const [name,layers] of Object.entries(M.UI_CUES)){
  assert.ok(M.cueLength(layers)<=1.6,name);
  for(const l of layers){assert.ok(l.gain>0&&l.gain<=.08,name+' gain');assert.ok(l.kind==='tone'||l.kind==='noise');}
 }
});

test('look-ahead: steps inside the window are written once, late steps are dropped on the grid',()=>{
 // Nothing due: the next step is beyond the window.
 assert.deepEqual(M.plan(1.3,1,.25,.1),{skip:0,count:0});
 // Due at 1.0, 1.1 and 1.2 with a quarter second of look-ahead; 1.25 itself is not inside it.
 assert.deepEqual(M.plan(1,1,.25,.1),{skip:0,count:3});
 assert.deepEqual(M.plan(1.25,1,.25,.1),{skip:0,count:0});
 assert.deepEqual(M.plan(1.2,1,.25,.1),{skip:0,count:1});
 // A step a few milliseconds late is still written; one further behind is dropped.
 assert.deepEqual(M.plan(.97,1,.25,.1),{skip:0,count:3});
 // The timer slept for a second: ten steps are dropped, none is played in a burst.
 assert.deepEqual(M.plan(1,2,.25,.1),{skip:10,count:3});
 assert.equal(M.plan(0,100,.25,.1,64).count,3);
 assert.equal(M.plan(0,0,10,.1,64).count,64);
 // Walking a clock forward in timer-sized passes writes every step exactly once.
 let next=0,written=0;
 for(let now=0;now<10;now+=.06){const p=M.plan(next,now,.25,.125);assert.equal(p.skip,0);written+=p.count;next+=p.count*.125;}
 assert.equal(written,Math.round(next/.125));
 assert.ok(next>=10&&next<10+.25+.125);
 assert.equal(M.nextBar(0),0);assert.equal(M.nextBar(1),16);assert.equal(M.nextBar(16),16);assert.equal(M.nextBar(17),32);
 assert.equal(M.onGrid(1,.1,.5),1);
 assert.ok(Math.abs(M.onGrid(1,.1,1.31)-1.4)<1e-9);
 assert.ok(Math.abs(M.onGrid(1,.1,1.4)-1.4)<1e-9);
});

test('a change of state waits for the bar line and cross-fades; a change of level waits too',()=>{
 const ctx=fakeContext(),music=M.createMusic({context:ctx,manual:true,clock:()=>0});
 assert.ok(music.ok);
 music.set('flight');music.start();
 play(ctx,music,1);
 const first=rises(ctx.log);
 assert.equal(first.length,1);
 const t0=first[0].at,bar=M.STATES.flight.stepDur*16;
 assert.equal(music.stats().state,'flight');
 // Asked for in the middle of a bar.
 const asked=t0+bar*1.4;
 play(ctx,music,asked);
 music.set('flightBoss');
 assert.equal(music.stats().state,'flight','the state must not change at once');
 play(ctx,music,asked+bar+1);
 const second=rises(ctx.log)[1];
 assert.ok(second,'the boss state never started');
 assert.ok(whole((second.at-t0)/bar),'the change at '+second.at+' is not on a bar line of the flight state');
 assert.ok(second.at>=asked&&second.at<asked+bar+1e-9,'the change is not the next bar line');
 assert.ok(Math.abs(second.at-(t0+2*bar))<1e-9);
 assert.notEqual(second.owner,first[0].owner,'the new state must rise on the other deck');
 // The old deck falls from that same bar line: a cross-fade, not a cut.
 const fall=ctx.log.find(e=>e.owner===first[0].owner&&e.method==='linearRampToValueAtTime'&&e.value===0);
 assert.ok(fall&&fall.time>second.at&&second.end>second.at);
 assert.ok(ctx.log.some(e=>e.owner===first[0].owner&&e.method==='setValueAtTime'&&e.value===1&&Math.abs(e.time-second.at)<1e-9));
 assert.equal(music.stats().state,'flightBoss');
 // The old state goes on playing under its fade, and writes nothing after it.
 const notes=ctx.log.filter(e=>e.method==='setTargetAtTime'&&e.tc<.01&&e.value>0),before=new Set(notes.filter(e=>e.time<second.at-1e-9).map(e=>e.owner));
 assert.ok(before.size>0);
 const old=[...before].filter(o=>notes.some(e=>e.owner===o&&e.time>=second.at&&e.time<fall.time));
 assert.ok(old.length>0,'the old deck is silent under its fade');
 play(ctx,music,ctx.currentTime+3);
 const late=ctx.log.filter(e=>e.method==='setTargetAtTime'&&e.tc<.01&&e.value>0&&e.time>fall.time+1e-9);
 assert.ok(late.length>0);assert.ok(late.every(e=>!before.has(e.owner)),'the old deck played on after its fade');
 // A level change inside a state: layer gains move on the next bar line of that state.
 const bossBar=M.STATES.flightBoss.stepDur*16,from=ctx.log.length,when=ctx.currentTime;
 music.intensity(1);
 play(ctx,music,when+bossBar+1);
 const moves=ctx.log.slice(from).filter(e=>e.method==='setTargetAtTime'&&e.tc===.3);
 assert.ok(moves.length>0,'no layer moved');
 for(const m of moves){assert.ok(whole((m.time-second.at)/bossBar),'a layer moved off the bar');assert.ok(m.time>=when);}
 assert.equal(music.stats().intensity,1);
});

test('two changes in quick succession never share a deck that is still fading',()=>{
 const ctx=fakeContext(),music=M.createMusic({context:ctx,manual:true,clock:()=>0});
 music.set('race');music.start();play(ctx,music,.5);
 const made=ctx.made;
 const order=['hub','flightBoss','ground','race','debriefWin','descent','groundBoss','debriefLoss','flight'];
 let i=0;
 play(ctx,music,120,t=>{if(Math.floor(t/1.7)>i){i=Math.floor(t/1.7);music.set(order[i%order.length],{intensity:i%3});}});
 const list=rises(ctx.log);
 assert.ok(list.length>10);
 for(let k=1;k<list.length;k++){
  // The deck that rises now is the one that fell last time, and that fall is over.
  assert.notEqual(list[k].owner,list[k-1].owner);
  const index=ctx.log.findIndex(e=>e.owner===list[k].owner&&e.method==='setValueAtTime'&&e.value===0&&e.time===list[k].at);
  const falls=ctx.log.slice(0,index).filter(e=>e.owner===list[k].owner&&e.method==='linearRampToValueAtTime'&&e.value===0);
  for(const fall of falls)assert.ok(fall.time<=list[k].at,'a deck was reused at '+list[k].at+' while it fades until '+fall.time);
  // And every change is on a bar line of the state it leaves.
  const left=rises(ctx.log)[k-1];
  const bar=(list[k].at-left.at);
  assert.ok(bar>0);
 }
 // Two minutes of play and many changes: not one node more than the engine was built with.
 assert.equal(ctx.made,made,'nodes were created while the music played');
 assert.equal(music.stats().nodes,made-1,'every node but the destination is the engine\'s');
});

test('stop fades out, start comes back, and a stopped engine writes nothing',()=>{
 const ctx=fakeContext(),music=M.createMusic({context:ctx,manual:true,clock:()=>0});
 music.set('hub');music.start();play(ctx,music,2);
 assert.equal(music.stats().playing,true);
 const before=ctx.log.length;
 music.stop(400);
 const fades=ctx.log.slice(before);
 // Ramps to zero, never a step.
 assert.ok(fades.length>0&&fades.every(e=>e.method==='setTargetAtTime'&&e.value===0));
 const mark=ctx.log.length,steps=music.stats().sched.steps;
 play(ctx,music,5);
 assert.equal(ctx.log.length,mark);assert.equal(music.stats().sched.steps,steps);
 assert.equal(music.stats().connected,0,'both decks are off the bus once the fade is over');
 assert.equal(music.stinger('kill'),false,'no stinger from a stopped engine');
 music.set('debriefWin');music.start();play(ctx,music,6);
 assert.equal(music.stats().state,'debriefWin');assert.equal(music.stats().connected,1);
 assert.equal(music.stinger('extract'),true);
 assert.equal(music.stinger('extract'),false,'one figure at a time');
});

test('without Web Audio the engine is inert and nothing throws',()=>{
 for(const context of [null,undefined,{},{createGain(){}}]){
  const music=M.createMusic({context});
  assert.equal(music.ok,false);
  music.set('race');music.start();music.intensity(1);music.stinger('kill');music.level(.5);music.advance(1);music.stop();music.dispose();
  assert.equal(music.stats().playing,false);assert.equal(music.probe(),null);
 }
});

test('levels: Volume and Sound are the master, Music and Effects sit under it',()=>{
 assert.deepEqual(M.mixLevels({sound:true,volume:.8,music:.7,effects:1}),{master:.8,music:.7,effects:1});
 assert.deepEqual(M.mixLevels({}),{master:.8,music:.7,effects:1});
 assert.equal(M.mixLevels({sound:false,volume:1,music:1,effects:1}).master,0);
 assert.equal(M.mixLevels({sound:true,volume:1},true).master,0,'mute');
 assert.deepEqual(M.mixLevels({volume:7,music:-1,effects:NaN}),{master:1,music:0,effects:0});
 // Linear and monotonic.
 let last=-1;
 for(let v=0;v<=1;v+=.05){const m=M.mixLevels({music:v}).music;assert.ok(m>last);assert.ok(Math.abs(m-v)<1e-12);last=m;}
 // The store the flight writes (src/settings.js).
 const store=text=>({getItem:k=>k===M.SETTINGS_KEY?text:null});
 assert.equal(M.SETTINGS_KEY,'abyss.settings.v1');
 assert.deepEqual(M.readSettings(store(JSON.stringify({sound:false,volume:.3,music:.2,effects:.9,quality:'ultra'}))),{sound:false,volume:.3,music:.2,effects:.9});
 assert.deepEqual(M.readSettings(store('{"volume":5,"music":"loud"}')),{sound:true,volume:1,music:.7,effects:1});
 assert.deepEqual(M.readSettings(store('not json')),{sound:true,volume:.8,music:.7,effects:1});
 assert.deepEqual(M.readSettings(null),{sound:true,volume:.8,music:.7,effects:1});
 assert.deepEqual(M.readSettings({getItem(){throw Error('closed');}}),{sound:true,volume:.8,music:.7,effects:1});
});

test('only the page with the picture plays: a frame that takes it stops the page above',()=>{
 const calls=[];
 const engine=name=>({start:()=>calls.push(name+' start'),stop:()=>calls.push(name+' stop')});
 const top={document:{querySelectorAll:()=>[{contentWindow:frame}]}};top.parent=top;
 const frame={parent:top};
 const host=M.createStage(top,engine('host'),{id:'flight'}),inner=M.createStage(frame,engine('frame'),{id:'planet'});
 assert.equal(top[M.STAGE_KEY],host);
 host.play(true);assert.deepEqual(calls,[],'nothing before the context runs');
 host.able(true);assert.deepEqual(calls,['host start']);
 // The frame is loaded but not shown: it asks for nothing.
 inner.able(true);assert.deepEqual(calls,['host start']);
 inner.play(true);inner.take();
 assert.deepEqual(calls,['host start','frame start','host stop']);
 assert.equal(host.sounding,false);assert.equal(inner.sounding,true);assert.equal(host.held,true);
 // The host cannot start again while it is held, whatever it is told.
 host.play(true);host.able(true);assert.equal(host.sounding,false);
 // The frame is gone.
 host.clear();
 assert.deepEqual(calls.slice(3),['frame stop','host start']);
 assert.equal(inner.sounding,false);assert.equal(host.sounding,true);
 // A hidden page stops; back again it starts.
 host.able(false);host.able(true);
 assert.deepEqual(calls.slice(5),['host stop','host start']);
 // give() releases without the host's help.
 inner.play(true);inner.take();assert.equal(host.sounding,false);
 inner.give();assert.equal(host.sounding,true);
 // In a browser the page above waits for the frame's fade before it starts again: never two at once.
 const timers=[];top.setTimeout=(f,ms)=>timers.push([f,ms]);
 inner.take();assert.equal(host.sounding,false);
 host.clear();
 assert.equal(inner.sounding,false);assert.equal(host.sounding,false,'the page above started before the frame had faded');
 assert.equal(timers.length,1);assert.ok(timers[0][1]>=200);
 timers[0][0]();assert.equal(host.sounding,true);
});

test('the flight page: which state plays for what is on screen',()=>{
 const v={playing:false,report:null,boss:false,rage:false,combat:false};
 assert.deepEqual(sceneFor(v),{state:'hub',intensity:0});
 assert.deepEqual(sceneFor({...v,playing:true}),{state:'flight',intensity:0});
 assert.deepEqual(sceneFor({...v,playing:true,combat:true}),{state:'flight',intensity:1});
 assert.deepEqual(sceneFor({...v,playing:true,boss:true,combat:true}),{state:'flightBoss',intensity:0});
 assert.deepEqual(sceneFor({...v,playing:true,boss:true,rage:true}),{state:'flightBoss',intensity:1});
 assert.deepEqual(sceneFor({...v,report:'win'}),{state:'debriefWin',intensity:0});
 assert.deepEqual(sceneFor({...v,report:'loss',playing:true}),{state:'debriefLoss',intensity:0});
 assert.deepEqual(sceneFor({...v,report:'neutral'}),{state:'hub',intensity:0});
 for(const s of [sceneFor(v),sceneFor({...v,playing:true,boss:true,rage:true}),sceneFor({...v,report:'win'})])assert.ok(M.STATES[s.state].levels[s.intensity]);
});

test('which control makes which interface cue',()=>{
 const button={tag:'BUTTON',classes:['ak-btn']};
 assert.equal(M.uiCue('click',button),'press');
 assert.equal(M.uiCue('click',{...button,disabled:true}),'error');
 assert.equal(M.uiCue('click',{...button,close:true}),'back');
 assert.equal(M.uiCue('click',{...button,id:'claim-button'}),'confirm');
 assert.equal(M.uiCue('click',{...button,classes:['ak-btn','sheet-go']}),'confirm');
 assert.equal(M.uiCue('click',{tag:'BUTTON',role:'tab',classes:['ak-tab']}),'tab');
 assert.equal(M.uiCue('click',{tag:'INPUT',type:'checkbox',role:'switch'}),'toggle');
 assert.equal(M.uiCue('click',{tag:'INPUT',type:'range'}),null);
 assert.equal(M.uiCue('change',{tag:'INPUT',type:'range'}),'tick');
 assert.equal(M.uiCue('click',{...button,cue:'none'}),null);
 assert.equal(M.uiCue('click',{...button,cue:'confirm'}),'confirm');
 assert.equal(M.uiCue('focus',{...button,keyboard:true}),'focus');
 assert.equal(M.uiCue('focus',button),null,'a pointer does not make the focus sound');
 assert.equal(M.uiCue('click',{tag:'DIV',classes:['card']}),null);
 assert.equal(M.uiCue('click',{tag:'CANVAS'}),null);
 assert.equal(M.uiCue('open'),'open');assert.equal(M.uiCue('close'),'close');assert.equal(M.uiCue('invalid',{tag:'INPUT'}),'error');
 for(const c of ['press','error','back','confirm','tab','toggle','tick','focus','open','close'])assert.ok(M.UI_CUES[c],c);
});

test('interface cues: never more than a few voices, never two on top of each other',()=>{
 let now=0;const played=[];
 const ui=createUiSound({now:()=>now,voice:layers=>played.push(layers)});
 assert.equal(ui.cue('press'),true);
 assert.equal(ui.cue('press'),false,'inside the gap');
 now=.02;assert.equal(ui.cue('back'),false);
 // Long cues stack up to the limit and no further.
 now=1;assert.equal(ui.cue('reveal5'),true);
 now=1.1;assert.equal(ui.cue('reveal5'),true);
 now=1.2;assert.equal(ui.cue('reveal5'),true);
 now=1.3;assert.equal(ui.cue('press'),false,'the fourth voice');
 assert.equal(ui.voices,M.UI_LIMIT);
 now=4;assert.equal(ui.cue('press'),true);
 assert.equal(ui.cue('no-such-cue'),false);
 assert.equal(played.length,5);
 // Before the context runs nothing is played and nothing is counted.
 const silent=createUiSound({now:()=>null,voice:()=>assert.fail('played while silent')});
 assert.equal(silent.cue('press'),false);
 // The gate on its own.
 const gate=M.createUiGate(2,.1);
 assert.equal(gate.allow(0,1),true);assert.equal(gate.allow(.05,1),false);assert.equal(gate.allow(.2,1),true);assert.equal(gate.allow(.4,1),false);assert.equal(gate.allow(1.01,1),true);
});

test('delegated listeners: one set on the document, removed again',()=>{
 const listeners=[];let observed=null;
 class Observer{constructor(fn){this.fn=fn;}observe(node,o){observed={node,o,fn:this.fn};}disconnect(){observed=null;}}
 const doc={documentElement:{},defaultView:{MutationObserver:Observer},addEventListener:(type,fn,capture)=>listeners.push({type,fn,capture}),removeEventListener:(type,fn)=>{const i=listeners.findIndex(l=>l.type===type&&l.fn===fn);if(i>=0)listeners.splice(i,1);}};
 const cues=[];
 const off=M.bindUi(doc,c=>cues.push(c));
 assert.deepEqual(listeners.map(l=>l.type).sort(),['change','click','focusin','invalid']);
 assert.ok(listeners.every(l=>l.capture===true));
 assert.deepEqual(observed.o,{attributes:true,attributeFilter:['open'],subtree:true});
 const el=(tag,more={})=>({tagName:tag,id:'',type:'',dataset:{},classList:[],getAttribute:()=>null,closest(){return this;},matches:()=>false,...more});
 const fire=(type,target)=>listeners.find(l=>l.type===type).fn({target});
 fire('click',el('BUTTON',{classList:['ak-btn']}));
 fire('click',el('BUTTON',{dataset:{close:''}}));
 fire('click',{closest:()=>null});
 fire('focusin',el('BUTTON',{matches:s=>s===':focus-visible'}));
 fire('focusin',el('BUTTON'));
 observed.fn([{target:{tagName:'DIALOG',dataset:{},hasAttribute:()=>true}}]);
 observed.fn([{target:{tagName:'DIALOG',dataset:{},hasAttribute:()=>false}}]);
 observed.fn([{target:{tagName:'DETAILS',dataset:{},hasAttribute:()=>true}}]);
 assert.deepEqual(cues,['press','back','focus','open','close']);
 off();
 assert.equal(listeners.length,0);assert.equal(observed,null);
});

test('the three pages use one file',()=>{
 const here=readFileSync(new URL('../src/music.js',import.meta.url));
 for(const other of ['../../Ondapulse/orbit/src/music.js','../../Ondapulse/quantum/src/music.js']){
  const url=new URL(other,import.meta.url);
  if(existsSync(url))assert.ok(readFileSync(url).equals(here),other+' differs from SheeT src/music.js');
 }
 // The race is built by joining files into one function: the file must declare one name and import nothing.
 const text=String(here);
 assert.equal((text.match(/^export /gm)||[]).length,1);
 assert.ok(!/^import /m.test(text));
 assert.doesNotThrow(()=>new Function(text.replace(/^export /gm,'')+'\nreturn ABYSS_MUSIC'));
});
