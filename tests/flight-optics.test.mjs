import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera, Scene, DataUtils} from 'three';
import {flightOptics,flightProbe} from '../src/flight-optics.js';

function fixture(supported=true) {
 const canvas={width:3840,height:2160,dataset:{},addEventListener(){}};
 const calls=[];
 let target=null;
 const renderer={domElement:canvas,capabilities:{isWebGL2:supported},extensions:{has:()=>supported},
   setRenderTarget(t){target=t},
   render(object,camera){
    calls.push({target,projection:camera.projectionMatrix.clone(),weight:object.material?.uniforms.weight?.value,
      shutter:object.material?.uniforms.shutter?.value});
   }};
 const {draw}=flightOptics(renderer);
 const scene=new Scene(),camera=new PerspectiveCamera(65,16/9,.1,500);
 return {canvas,calls,camera,frame:(quality,key=1,still=false)=>draw(scene,camera,quality,key,still)};
}

test('HDR probe retains linear values above white',()=>{
 const probe=flightProbe();
 assert.ok(probe.image.data.some(v=>DataUtils.fromHalfFloat(v)>4));
 probe.dispose();
});

test('Ultra respects the working set, restores aim and resets temporal history',()=>{
 const {frame,camera,calls,canvas}=fixture();
 const projection=camera.projectionMatrix.clone(),inverse=camera.projectionMatrixInverse.clone();
 frame('ultra');
 assert.equal(canvas.dataset.optics,'temporal');
 assert.ok(calls[0].target.width*calls[0].target.height<=3600000);
 assert.ok(!calls[0].projection.equals(projection));
 assert.ok(camera.projectionMatrix.equals(projection)&&camera.projectionMatrixInverse.equals(inverse));
 assert.equal(calls[1].weight,0);
 assert.equal(calls[2].target,null);
 frame('ultra',1,true);
 assert.ok(calls[4].weight>0);
 assert.equal(calls[4].shutter,0);
 assert.notEqual(calls[4].target,calls[1].target);
 frame('ultra',2);
 assert.equal(calls[7].weight,0);
 canvas.width=1280;canvas.height=720;
 frame('ultra',2);
 assert.equal(calls[10].weight,0);
 frame('ultra','bay');
 assert.equal(canvas.dataset.optics,'hdr');
 assert.equal(calls.length,14);
 frame('saver');
 assert.equal(canvas.dataset.optics,'direct');
 assert.equal(calls.at(-1).target,null);
});

test('Unsupported context bypasses HDR and jitter',()=>{
 const {frame,calls,canvas,camera}=fixture(false);
 frame('ultra');
 assert.equal(canvas.dataset.optics,'direct');
 assert.equal(calls.length,1);
 assert.ok(calls[0].projection.equals(camera.projectionMatrix));
});
