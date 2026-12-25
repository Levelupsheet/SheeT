// The desktop depth view: which devices get it, and that aiming through its camera is exact.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PerspectiveCamera} from 'three';
import {DESKTOP_QUERY,DEPTH,desktopClass,flightView,fitDepth,depthPose,farScale,fieldPoint,fieldToScreen,laneBounds,planePoint} from '../src/flight-view.js';

const PW=720,PH=1280;
const WINDOWS=[[1680,1050,'16:10'],[1920,1080,'16:9'],[2560,1080,'21:9'],[3840,1080,'32:9'],[1280,720,'small 16:9'],[960,555,'smallest desktop']];
const camera=()=>new PerspectiveCamera(DEPTH.fov,1,10,9000);
const MOVES=[
 null,
 {x:1,y:1,kick:0,boss:0,roll:0},
 {x:-1,y:-1,kick:1,boss:1,roll:.012},
 {x:.4,y:-.7,kick:.5,boss:.3,roll:-.006,focus:{x:120,y:-300,mix:1}},
];

test('the depth view is a desktop choice: wide window, fine pointer, 3D stage, setting not Classic',()=>{
 assert.equal(desktopClass({width:1920,height:1080,fine:true}),true);
 assert.equal(desktopClass({width:960,height:555,fine:true}),true);
 assert.equal(desktopClass({width:959,height:900,fine:true}),false);
 assert.equal(desktopClass({width:1920,height:554,fine:true}),false);
 // A phone and a tablet, portrait or landscape, have a coarse pointer whatever their size.
 for(const [width,height] of [[390,844],[844,390],[820,1180],[1180,820],[1366,1024]])
  assert.equal(flightView({width,height,fine:false}),'classic',width+'x'+height);
 // A narrow desktop window gets the phone layout, so it gets the phone camera with it.
 assert.equal(flightView({width:600,height:900,fine:true}),'classic');
 assert.equal(flightView({width:1920,height:1080,fine:true}),'depth');
 assert.equal(flightView({width:1920,height:1080,fine:true,view:'depth'}),'depth');
 assert.equal(flightView({width:1920,height:1080,fine:true,view:'classic'}),'classic');
 assert.equal(flightView({width:1920,height:1080,fine:true,webgl:false}),'classic');
});

test('the decision uses the same conditions as the desktop layout in the stylesheet',()=>{
 const css=readFileSync(new URL('../src/instruments.css',import.meta.url),'utf8');
 assert.ok(css.includes('@media(min-width:960px) and (min-height:555px) and (pointer:fine)'));
 assert.equal(DESKTOP_QUERY,'(min-width:960px) and (min-height:555px) and (pointer:fine)');
});

test('the camera is pitched 15 to 20 degrees and the far edge is drawn at 80% or more of the near edge',()=>{
 const degrees=DEPTH.tilt*180/Math.PI;
 assert.ok(degrees>=15&&degrees<=20,'tilt '+degrees);
 for(const [width,height,name] of WINDOWS){
  const cam=camera(),fit=fitDepth(cam,width,height,PW,PH);
  for(const motion of MOVES){
   depthPose(cam,fit,motion,PW,PH,false);
   const k=farScale(cam,PW,PH);
   assert.ok(k>=.8&&k<1,name+' far/near '+k.toFixed(3));
  }
 }
});

test('the whole field is on screen at every desktop aspect, below the boss bar, and is never stretched',()=>{
 for(const [width,height,name] of WINDOWS){
  const cam=camera(),fit=fitDepth(cam,width,height,PW,PH);
  depthPose(cam,fit,null,PW,PH,true);
  const lane=laneBounds(cam,width,height,PW,PH);
  assert.ok(lane.left>=0&&lane.right<=width,name+' sides '+lane.left+' '+lane.right);
  assert.ok(lane.bottom<=height+.5,name+' bottom '+lane.bottom);
  assert.ok(lane.top>=Math.min(DEPTH.band,height*.2)-1,name+' top '+lane.top);
  // Centred, and with the field's own proportions: a unit across is a unit along at the centre.
  assert.ok(Math.abs((lane.left+lane.right)/2-width/2)<.5,name+' centred');
  const a=fieldToScreen(cam,PW/2-50,PH/2,PW,PH),b=fieldToScreen(cam,PW/2+50,PH/2,PW,PH);
  const c=fieldToScreen(cam,PW/2,PH/2-50,PW,PH),d=fieldToScreen(cam,PW/2,PH/2+50,PW,PH);
  const across=(b.x-a.x)*width/2,along=(c.y-d.y)*height/2;
  // A pitch of t foreshortens depth by cos(t) and nothing else.
  assert.ok(Math.abs(along/across-Math.cos(DEPTH.tilt))<.02,name+' shape '+(along/across).toFixed(4));
 }
 // The field's size on screen depends on the window's height, not its width.
 const lanes=[[1920,1080],[2560,1080],[3840,1080]].map(([w,h])=>{const cam=camera(),fit=fitDepth(cam,w,h,PW,PH);depthPose(cam,fit,null,PW,PH,true);const l=laneBounds(cam,w,h,PW,PH);return l.right-l.left;});
 assert.ok(Math.abs(lanes[0]-lanes[1])<.5&&Math.abs(lanes[1]-lanes[2])<.5,lanes.join(' '));
});

test('pointer to field is exact through the camera, at rest and during every camera move',()=>{
 const points=[];
 for(let x=0;x<=PW;x+=90)for(let y=0;y<=PH;y+=160)points.push([x,y]);
 points.push([-140,-200],[PW+160,PH+60],[360.37,911.11]);
 let worst=0;
 for(const [width,height,name] of WINDOWS){
  const cam=camera(),fit=fitDepth(cam,width,height,PW,PH);
  for(const motion of MOVES)for(const calm of [false,true]){
   depthPose(cam,fit,motion,PW,PH,calm);
   for(const [x,y] of points){
    const s=fieldToScreen(cam,x,y,PW,PH),back=fieldPoint(cam,s.x,s.y,PW,PH);
    assert.ok(back,name+' ray meets the plane');
    const error=Math.hypot(back.x-x,back.y-y);worst=Math.max(worst,error);
    assert.ok(error<1e-3,name+' '+x+','+y+' off by '+error);
   }
  }
 }
 assert.ok(worst<1e-3);
});

test('a pointer pixel maps to the field point drawn under that pixel',()=>{
 const width=1920,height=1080,cam=camera(),fit=fitDepth(cam,width,height,PW,PH);
 depthPose(cam,fit,{x:.6,y:-.2,kick:.3,boss:1,roll:0},PW,PH,false);
 // The ship is drawn at a field point; a click on those pixels must land on it.
 const ship={x:505,y:1030},s=fieldToScreen(cam,ship.x,ship.y,PW,PH);
 const px=(s.x+1)/2*width,py=(1-s.y)/2*height;
 const hit=fieldPoint(cam,px/width*2-1,1-py/height*2,PW,PH);
 assert.ok(Math.abs(hit.x-ship.x)<1e-3&&Math.abs(hit.y-ship.y)<1e-3);
 // One screen pixel is under two field units anywhere on the field at 1080 rows.
 const next=fieldPoint(cam,(px+1)/width*2-1,1-py/height*2,PW,PH,1,{x:0,y:0});
 assert.ok(Math.abs(next.x-hit.x)<2);
 // The classic wide layout's horizontal scale is undone by the same mapping.
 const wide=fieldToScreen(cam,200,400,PW,PH,2.75),back=fieldPoint(cam,wide.x,wide.y,PW,PH,2.75);
 assert.ok(Math.abs(back.x-200)<1e-3&&Math.abs(back.y-400)<1e-3);
 // A ray that never meets the plane gives no point, not a wrong one.
 const flat=camera();flat.position.set(0,0,100);flat.lookAt(0,1000,100);flat.updateMatrixWorld(true);
 assert.equal(planePoint(flat,0,.5),null);
});

test('reduced motion holds the depth camera on its fit',()=>{
 const cam=camera(),fit=fitDepth(cam,1920,1080,PW,PH);
 depthPose(cam,fit,null,PW,PH,true);const rest=cam.matrixWorld.toArray();
 depthPose(cam,fit,{x:1,y:-1,kick:1,boss:1,roll:.012,focus:{x:100,y:200,mix:1}},PW,PH,true);
 assert.deepEqual(cam.matrixWorld.toArray(),rest);
 depthPose(cam,fit,{x:1,y:-1,kick:1,boss:1,roll:.012},PW,PH,false);
 assert.notDeepEqual(cam.matrixWorld.toArray(),rest);
});
