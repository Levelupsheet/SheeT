import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {spriteBatch} from '../src/sprite-batch.js';

test('a large paired volley uses complete reusable pages and resets between scenes',()=>{
 const scene=new T.Group(),batch=spriteBatch(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial(),3);
 batch.reserve();batch.reserve();
 assert.equal(scene.children.length,1);
 assert.equal(scene.children[0].count,0);
 assert.equal(scene.children[0].visible,false);
 for(let i=0;i<385;i++)batch.add(i,-i,2,17,23,0x64f8ff,Math.PI/2);
 batch.finish();
 assert.deepEqual(scene.children.map(p=>p.count),[128,128,128,1]);
 const last=scene.children[3],m=new T.Matrix4(),c=new T.Color();
 last.getMatrixAt(0,m);last.getColorAt(0,c);
 assert.equal(c.getHex(),0x64f8ff);
 assert.deepEqual(m.elements.slice(12),[384,-384,2,1]);
 assert.equal(m.elements[1],17);
 batch.begin();batch.add(0,0,0,1,1);batch.finish();
 assert.equal(scene.children.length,4);
 assert.deepEqual(scene.children.map(p=>p.visible),[true,false,false,false]);
 batch.begin();assert(!scene.children.some(p=>p.visible));
});
