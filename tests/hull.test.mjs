import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {sculptHull} from '../src/hull.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
// A dart-shaped ship painted off-centre, plus a stray mark in the corner.
function sprite(M=96){
 const px=new Uint8Array(M*M*4);
 const paint=(x,y,l=180)=>{const i=(y*M+x)*4;px[i]=px[i+1]=px[i+2]=l;px[i+3]=255;};
 for(let y=20;y<80;y++){const half=Math.round((y-20)*.35)+2;for(let x=56-half;x<=56+half;x++)paint(x,y,120+(x%7)*12);}
 for(let y=2;y<7;y++)for(let x=2;x<7;x++)paint(x,y);
 return px;
}
test('a sprite is sculpted into a closed solid hull centred on the ship, ignoring stray marks',()=>{
 const M=96,hull=sculptHull(sprite(M),M,48);
 assert.ok(hull.filled>200,'hull has surface');
 assert.ok(hull.bounds.u0>.25&&hull.bounds.u1<.9,'stray corner mark is not part of the hull: '+JSON.stringify(hull.bounds));
 assert.ok(Math.abs(hull.bounds.v1-(1-20/M))<.02&&Math.abs(hull.bounds.v0-(1-80/M))<.02);
 const verts=hull.position.length/6;let top=0,keel=0,minX=1,maxX=-1;
 for(let k=0;k<verts;k++){
  const z=hull.position[k*3+2],zk=hull.position[(verts+k)*3+2];
  assert.ok(Number.isFinite(z)&&z>=0&&zk<=0,'top sheet rises, keel sheet sinks');
  assert.ok(Math.abs(zk+z*.55)<1e-6,'keel mirrors the top, shallower');
  if(z>top)top=z;if(zk<keel)keel=zk;
  if(z>0){minX=Math.min(minX,hull.position[k*3]);maxX=Math.max(maxX,hull.position[k*3]);}
 }
 assert.ok(top>.5&&top<1.4,'thickest along the spine: '+top);
 assert.ok(Math.abs(minX+maxX)<.06,'geometry is centred on the painted area so the ship turns about its middle');
 assert.ok(hull.side.slice(0,verts).every(v=>v===1)&&hull.side.slice(verts).every(v=>v===0));
 assert.ok(hull.index.every(i=>i<verts*2));
 assert.ok(hull.engine.x>0&&hull.engine.x<=.35&&hull.engine.y<-.3,'engines sit on the tail: '+JSON.stringify(hull.engine));
});
test('an empty image yields no hull instead of throwing',()=>{
 const hull=sculptHull(new Uint8Array(32*32*4),32,8);
 assert.equal(hull.filled,0);assert.deepEqual(hull.bounds,{u0:0,u1:1,v0:0,v1:1});
});
test('hidden layers never intercept taps and an out-of-date flight server falls back to practice',async()=>{
 const css=await read('style.css'),client=await read('src/authority-client.js'),engine=await read('src/engine.js'),flight=await read('src/flight.js');
 assert.match(css,/\[hidden\]\{display:none!important\}/,'the launch overlay must not sit invisibly over the hangar');
 assert.match(client,/state\.version!==RULES_VERSION/);assert.match(client,/error\.code='rules'/);
 assert.match(engine,/error\?\.code!=='rules'/);assert.match(engine,/startFlight\(\{verified:false,ship,practice\}\)/);
 assert.doesNotMatch(flight,/previousClaimsBox/,'the hangar keeps My ships after a flight');
 assert.match(flight,/showBalance\(reward\.balance\)/);assert.match(flight,/refreshAccount\(\)/);
});
