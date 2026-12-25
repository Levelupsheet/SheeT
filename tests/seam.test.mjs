// The seams' shots are pure curves (src/seam.js): what the ship and the camera do at each fraction.
import test from 'node:test';
import assert from 'node:assert/strict';
import {shotPose,shotMs,SHOT_MS,shakeScale,SHAKE,smooth,shot,calm} from '../src/seam.js';
import {settings,sane,SHAKES} from '../src/settings.js';
import {wormholeHue,WORMHOLE_HUES,WORMHOLES} from '../src/wormhole-names.js';
import {finishFacts} from '../src/race-result.js';

const rest=p=>p.ship.to===0&&p.ship.z===0&&p.ship.scale===1&&p.ship.roll===0&&p.ship.pitch===0&&p.cam.to===0&&p.cam.zoom===1&&p.cam.tilt===0&&p.cam.roll===0;
const near=(a,b,eps=1e-9)=>Math.abs(a-b)<eps;

test('a shot that returns to play ends exactly on the flight view',()=>{
 for(const kind of ['rise','exit','exitShort']){
  const end=shotPose(kind,1,1);
  assert.ok(near(end.ship.z,0)&&near(end.ship.scale,1)&&near(end.ship.roll,0)&&near(end.ship.pitch,0),kind+' ship');
  assert.ok(near(end.cam.to,0)&&near(end.cam.zoom,1)&&near(end.cam.tilt,0)&&near(end.cam.roll,0),kind+' camera');
 }
});
test('a shot that leaves play starts exactly on the flight view',()=>{
 for(const kind of ['dive','gate','death'])assert.ok(rest(shotPose(kind,0,1)),kind);
});
test('the dive waits for the instruments, then takes the ship down to the limb with the camera behind it',()=>{
 assert.ok(rest(shotPose('dive',.18,1)),'nothing moves while the HUD slides away');
 const end=shotPose('dive',1,1);
 assert.equal(end.ship.to,1);
 assert.ok(end.ship.pitch<0,'nose down');
 assert.ok(end.cam.zoom<.5&&end.cam.tilt>0&&end.cam.to>.8,'camera closes in, tilted forward, on the planet');
 assert.ok(near(end.ship.roll,0,1e-6)||Math.abs(end.ship.roll)<.5,'rolled level again by the end');
 // The ship never grows or leaves toward the top: it only shrinks toward the planet.
 for(let k=0;k<=1;k+=.05)assert.ok(shotPose('dive',k,1).ship.scale<=1);
});
test('every shot is continuous: no step larger than a frame can hide',()=>{
 for(const kind of Object.keys(SHOT_MS)){
  let prev=shotPose(kind,0,1);
  for(let i=1;i<=200;i++){
   const p=shotPose(kind,i/200,1);
   assert.ok(Math.abs(p.cam.zoom-prev.cam.zoom)<.02&&Math.abs(p.cam.roll-prev.cam.roll)<.02&&Math.abs(p.ship.scale-prev.ship.scale)<.04,kind+' at '+i);
   prev=p;
  }
 }
});
test('the side mirrors the roll and nothing else',()=>{
 const a=shotPose('gate',.5,1),b=shotPose('gate',.5,-1);
 assert.equal(a.ship.roll,-b.ship.roll);assert.equal(a.cam.zoom,b.cam.zoom);assert.equal(a.ship.scale,b.ship.scale);
});
test('budgets: the dive under 4 s, the way out of a wormhole under 3 s, reduced motion a short cross-fade',()=>{
 assert.ok(shotMs('dive',false)<4000);
 assert.ok(shotMs('exit',false)<3000&&shotMs('exitShort',false)<shotMs('exit',false));
 for(const kind of Object.keys(SHOT_MS))assert.ok(shotMs(kind,true)<=350,kind);
});
test('a running shot holds its last pose when it leaves play and ends when it returns to it',()=>{
 const dive=shot('dive',{x:1,y:2,start:0,still:false}),rise=shot('rise',{start:0,still:false});
 assert.deepEqual(dive.at(1e6),{kind:'dive',k:1,x:1,y:2,side:1,still:false});
 assert.equal(rise.at(1e6),null);
 assert.equal(rise.at(0).k,0);
});
test('motion follows the Settings override before the device',()=>{
 const was=settings.motion;
 try{
  settings.motion='reduce';assert.equal(calm(),true);
  settings.motion='full';assert.equal(calm(),false);
 }finally{settings.motion=was;}
});
test('screen shake: Off is none, Reduced is less, Full and anything unknown are today\'s',()=>{
 assert.equal(shakeScale('off'),0);assert.ok(shakeScale('reduced')>0&&shakeScale('reduced')<1);
 assert.equal(shakeScale('full'),1);assert.equal(shakeScale('??'),1);
 assert.deepEqual(Object.keys(SHAKE).sort(),[...SHAKES].sort());
});
test('new settings default to what the game did before, and bad stored values read as the default',()=>{
 assert.equal(settings.shake,'full');assert.equal(settings.leftHanded,false);assert.equal(settings.effects,1);
 assert.deepEqual(sane({music:9,effects:-1,shake:'wild',leftHanded:'yes'}),{music:1,effects:0,shake:'full',leftHanded:false});
 assert.deepEqual(sane({music:'x',effects:null}),{music:.7,effects:1,shake:'full',leftHanded:false});
});
test('every named wormhole has its own colours',()=>{
 for(const name of Object.keys(WORMHOLES))assert.ok(Number.isFinite(WORMHOLE_HUES[name]),name);
 assert.equal(new Set(Object.values(WORMHOLE_HUES)).size,Object.keys(WORMHOLE_HUES).length);
 assert.ok(Number.isFinite(wormholeHue(3)));
});
test('the finish card writes the time the way the race HUD does',()=>{
 // The race's clock (Ondapulse- quantum/src/state.js): minutes, then seconds to two places, padded.
 const hud=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
 for(const t of [.5,9.99,59.994,60,83.456,599.99])assert.equal(finishFacts(2,{time:t,behind:.5}).time,hud(t));
});
test('smooth is clamped and eases both ends',()=>{
 assert.equal(smooth(-1),0);assert.equal(smooth(2),1);assert.equal(smooth(.5),.5);
});

test('the mouth is a disc scaled over a picture scaled by the inverse, so the picture holds still',async()=>{
 const {iris,irisOpen,irisShut}=await import('../src/seam.js');
 const scale=frame=>Number(/scale\(([\d.]+)\)/.exec(frame.transform)[1]);
 for(const [size,first,last] of [[irisOpen,0,1],[irisShut,1,0]]){
  const {disc,picture}=iris(size);
  assert.equal(disc.length,picture.length);
  assert.equal(scale(disc[0]),first);assert.equal(scale(disc.at(-1)),last);
  assert.equal(disc[0].offset,0);assert.equal(disc.at(-1).offset,1);
  for(let i=0;i<disc.length;i++){
   const s=scale(disc[i]);
   assert.equal(disc[i].offset,picture[i].offset);
   // Wide enough to be seen as a picture: the two cancel. Below that the mouth is a few pixels.
   if(s>=.05)assert.ok(Math.abs(s*scale(picture[i])-1)<.01,'cancels at '+disc[i].offset);
   if(i)assert.ok(size===irisOpen?s>=scale(disc[i-1]):s<=scale(disc[i-1]),'one direction only');
  }
 }
});
