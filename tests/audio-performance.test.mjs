import test from 'node:test';
import assert from 'node:assert/strict';

test('sound effects are decoded once and rapid firing never creates HTML audio or unbounded voices', async t => {
  const previous={AudioContext:globalThis.AudioContext,fetch:globalThis.fetch,Audio:globalThis.Audio};
  let loads=0,decodes=0,starts=0;
  const nodes=[];
  class Context {
    state='running'; currentTime=0; destination={};
    constructor(){ globalThis.fixtureContext=this; }
    resume(){return Promise.resolve();}
    decodeAudioData(){decodes++;return Promise.resolve({});}
    createBufferSource(){ const node={connect(){},disconnect(){},start(){starts++;}};nodes.push(node);return node; }
  }
  globalThis.AudioContext=Context;
  globalThis.fetch=async()=>{loads++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}};
  globalThis.Audio=class {constructor(){assert.fail('Effects must not allocate HTML media elements')}};
  t.after(()=>{Object.assign(globalThis,previous);delete globalThis.fixtureContext;});
  const audio=await import('../src/audio.js');
  assert.equal(audio.playBackgroundMusic(),null);
  audio.prepareSoundEffects();audio.prepareSoundEffects();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(loads,4);assert.equal(decodes,4);
  for(let i=0;i<40;i++) audio.playLaser();
  assert.equal(starts,1);
  for(let i=0;i<40;i++){globalThis.fixtureContext.currentTime+=.1;audio.playLaser();}
  assert.equal(starts,8);
  nodes[0].onended();globalThis.fixtureContext.currentTime+=.1;audio.playLaser();
  assert.equal(starts,9);
});
