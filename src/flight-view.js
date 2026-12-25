// Which presentation a flight gets, and the geometry of the desktop depth camera.
// One game, two presentations: the rules stay on the flat 720 x 1280 field on every device.
// Nothing here reads or changes game state; it places a camera and maps a pointer back
// on to the play plane through that same camera, so what is aimed at is what is seen.
import {Vector3} from 'three';

// The desktop layout's own media query (src/instruments.css uses the same three conditions).
export const DESKTOP_QUERY='(min-width:960px) and (min-height:555px) and (pointer:fine)';
export const desktopClass=({width,height,fine})=>!!fine&&width>=960&&height>=555;
export const VIEWS=Object.freeze(['depth','classic']);
// 'depth': the desktop camera with the wide scene. 'classic': the flat camera and the layout
// every other device has. Phones, tablets and the canvas fallback are always 'classic'.
export function flightView({width,height,fine,view='depth',webgl=true}){
 return webgl&&view!=='classic'&&desktopClass({width,height,fine})?'depth':'classic';
}

// Pitched back from straight down. J-1 allows 15 to 20 degrees.
export const DEPTH=Object.freeze({
 tilt:19*Math.PI/180,fov:33,
 // Screen rows kept clear above the field's far edge for the boss bar, in CSS pixels.
 band:92,
 // Lowest the near edge may sit (normalised device y): the ship's exhaust stays on screen.
 floor:-.95,
 // Camera moves, all zero under reduced motion. Fractions of the field or of the distance.
 follow:.035,followY:.01,parallax:.03,roll:.008,kick:.02,pull:.06,focus:.07
});

const corner=new Vector3(),origin=new Vector3(),dir=new Vector3();
// Place a camera `distance` from a point of the play plane, pitched `tilt` back from the plane's normal.
export function poseTilted(camera,distance,targetX,targetY,tilt,shiftX=0,roll=0){
 camera.position.set(targetX+shiftX,targetY-Math.sin(tilt)*distance,Math.cos(tilt)*distance);
 camera.up.set(roll,1,0);camera.lookAt(targetX,targetY,0);camera.updateMatrixWorld(true);
 return camera;
}
// Fit the whole field between the boss bar's band and the bottom of the window, by height
// (and by width where a window is narrower than the field). The field keeps its shape at any
// aspect: only the distance and the aim point are solved, never a horizontal scale.
export function fitDepth(camera,width,height,PW,PH,tilt=DEPTH.tilt){
 camera.aspect=width/height;camera.fov=DEPTH.fov;camera.updateProjectionMatrix();
 const top=1-2*Math.min(DEPTH.band,height*.2)/height;
 const edge=(x,y)=>corner.set(x,y,0).project(camera);
 const settle=distance=>{
  let targetY=0;
  for(let i=0;i<14;i++){poseTilted(camera,distance,0,targetY,tilt);targetY+=(DEPTH.floor-edge(0,-PH/2).y)*-.5*PH*.5;}
  poseTilted(camera,distance,0,targetY,tilt);
  return targetY;
 };
 let lo=50,hi=40000;
 for(let i=0;i<30;i++){
  const mid=(lo+hi)/2;settle(mid);
  const fits=Math.abs(edge(PW/2,-PH/2).x)<=.98&&edge(0,PH/2).y<=top;
  if(fits)hi=mid;else lo=mid;
 }
 return {distance:hi,targetY:settle(hi),tilt};
}
// How large the far edge of the field is drawn against the near edge (1: no perspective).
// J-1 asks for no less than 0.8.
export function farScale(camera,PW,PH){
 const width=y=>{const a=corner.set(-PW/2,y,0).project(camera).x;return Math.abs(corner.set(PW/2,y,0).project(camera).x-a);};
 return width(PH/2)/width(-PH/2);
}
// Normalised device coordinates to the play plane (z = 0), through the camera as it is posed now.
// Returns null when the ray does not meet the plane in front of the camera.
export function planePoint(camera,ndcX,ndcY,out=new Vector3()){
 origin.setFromMatrixPosition(camera.matrixWorld);
 dir.set(ndcX,ndcY,.5).unproject(camera).sub(origin);
 if(!(Math.abs(dir.z)>1e-12))return null;
 const t=-origin.z/dir.z;
 if(!(t>=0))return null;
 return out.copy(origin).addScaledVector(dir,t);
}
// A pointer (normalised device coordinates) to field coordinates, unclamped. `spread` is the
// classic wide layout's horizontal scale; the depth view never scales the field (spread 1).
export function fieldPoint(camera,ndcX,ndcY,PW,PH,spread=1,out={x:0,y:0}){
 const p=planePoint(camera,ndcX,ndcY,corner);
 if(!p)return null;
 out.x=p.x/spread+PW/2;out.y=PH/2-p.y;
 return out;
}
// A field point to normalised device coordinates: the inverse of fieldPoint.
export function fieldToScreen(camera,x,y,PW,PH,spread=1,out={x:0,y:0}){
 const p=corner.set((x-PW/2)*spread,PH/2-y,0).project(camera);
 out.x=p.x;out.y=p.y;
 return out;
}
// The field's footprint in CSS pixels at a pose: the instrument clusters stand outside it.
export function laneBounds(camera,width,height,PW,PH,margin=0){
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const [x,y] of [[-margin,0],[PW+margin,0],[-margin,PH],[PW+margin,PH]]){
  const p=corner.set(x-PW/2,PH/2-y,0).project(camera),sx=(p.x+1)/2*width,sy=(1-p.y)/2*height;
  left=Math.min(left,sx);right=Math.max(right,sx);top=Math.min(top,sy);bottom=Math.max(bottom,sy);
 }
 return {left,right,top,bottom};
}
// The depth camera's moves. `motion` holds eased values in 0..1 (or -1..1 for the ship's
// position); with `calm` every one of them is dropped and the camera rests on its fit.
export function depthPose(camera,fit,motion,PW,PH,calm=false){
 const m=calm?null:motion;
 const sx=m?m.x:0,sy=m?m.y:0,kick=m?m.kick:0,boss=m?m.boss:0,mix=m?.focus?.mix||0;
 let targetX=sx*PW*DEPTH.follow,targetY=fit.targetY-sy*PH*DEPTH.followY;
 let distance=fit.distance*(1+boss*DEPTH.pull)*(1-kick*DEPTH.kick);
 if(mix){
  // The finishing shot leans toward the wreck; like every other move, not under reduced motion.
  // Slight on purpose: the ship stays on screen, since the rules do not stop for the shot.
  targetX+=(m.focus.x-targetX)*mix*.3;targetY+=(m.focus.y-targetY)*mix*.12;
  distance*=1-mix*DEPTH.focus;
 }
 return poseTilted(camera,distance,targetX,targetY,fit.tilt,sx*PW*DEPTH.parallax,m?sx*DEPTH.roll+(m.roll||0):0);
}
