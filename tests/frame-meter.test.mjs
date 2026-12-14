import test from 'node:test';
import assert from 'node:assert/strict';
import {frameMeter} from '../src/frame-meter.js';

test('the pause readout includes stalls, drops earlier frames and excludes breaks',()=>{
 const m=frameMeter();
 for(let i=0;i<10;i++)m.sample(20*i);
 assert.equal(m.read('3D'),'');
 m.sample(2000);
 assert.equal(m.read('3D'),'3D · 5.0 FPS over 2.0 s');
 for(let i=1;i<=300;i++)m.sample(2000+50*i);
 assert.equal(m.read('WebGL2'),'WebGL2 · 20.0 FPS over 10.0 s');
 m.reset();m.sample(30100);
 assert.equal(m.read('Canvas'),'');
 for(let i=1;i<=1450;i++)m.sample(30100+10*i);
 assert.equal(m.read('Canvas'),'Canvas · 100.0 FPS over 6.0 s');
});
