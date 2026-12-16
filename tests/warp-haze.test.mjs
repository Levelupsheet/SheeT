import test from 'node:test';
import assert from 'node:assert/strict';
import {warpHaze} from '../src/warp-lanes.js';

test('adaptive backdrop keeps the vanishing point warm without another full-screen texture',()=>{
 const {geometry,material}=warpHaze();
 const position=geometry.getAttribute('position'),color=geometry.getAttribute('haze');
 assert.equal(color.count,position.count);
 assert.ok(position.count<900);
 let brightest=0;
 for(let i=0;i<color.count;i++){
  if(color.getX(i)>color.getX(brightest))brightest=i;
  assert.ok(color.getY(i)>0&&color.getX(i)<.35);
 }
 assert.equal(position.getX(brightest),0);
 assert.ok(Math.abs(position.getY(brightest)-.12)<.01);
 assert.ok(color.getX(brightest)>3*color.getX(0));
 assert.equal(material.depthWrite,false);
 assert.equal(Object.keys(material.uniforms).length,0);
 geometry.dispose();material.dispose();
});
