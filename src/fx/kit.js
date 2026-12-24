// The effect kit's WebGL back end, for the flight on three 0.160 (directive V2.0, 5.3).
//
// Same definitions (defs.js), same core (core.js), same API as the WebGPU back end in Ondapulse
// orbit/src/fx/kit.ts; only the shaders are written again, in GLSL. At most six draw calls:
//   sprites (every sprite and flipbook), debris, ribbons, beams, flat quads (rings, decals,
//   telegraphs) and distortion (tier gated), plus a fixed set of point lights.
// Camera and screen layers are values (fx.camera, fx.screen) the host applies.
//
// Everything is built in createFx(). prewarm() compiles it. After that nothing is allocated and
// no geometry, material, texture or program is created: play only writes into existing buffers.
// Colours are display-referred and written raw, like the flight's own shaders in render3d.js.
import {createCore,paintAtlas,ATLAS,STRIDE} from './core.js';
import {tierFor} from './defs.js';

const COMMON=/* glsl */`
uniform float uTime;uniform vec3 uUp,uForward;
float sq(float v){return v*v;}
`;
const SHEET=/* glsl */`
uniform sampler2D sheet;uniform float uCell;
vec2 cellUv(float frame,vec2 at){float pad=1.5/uCell;return (vec2(mod(frame,8.),floor(frame/8.))+clamp(at,pad,1.-pad))/8.;}
`;
const SPRITE_VS=COMMON+/* glsl */`
attribute vec4 a0,a1,a2,a3,a4,a5,a6;
varying vec2 vUv;varying float vLife;varying vec4 vC0,vC1,vF;varying float vFadeIn;
void main(){
 float age=uTime-a0.w,u=age/a1.w,alive=step(0.,u)*step(u,.9999);
 float drag=max(a4.w,1e-4),slow=exp(-drag*age),travel=(1.-slow)/drag;
 vec3 centre=a0.xyz+a1.xyz*travel+uUp*(a5.z*age*age*.5);
 vec3 velocity=a1.xyz*slow+uUp*(a5.z*age);
 vec3 vc=(viewMatrix*vec4(centre,1.)).xyz;vec2 vv=(viewMatrix*vec4(velocity,0.)).xy;
 float uc=clamp(u,0.,1.),size=mix(a4.x,a4.y,1.-sq(1.-uc))*alive;
 float turn=a5.w+a4.z*age,cr=cos(turn),sr=sin(turn);
 float speed=length(vv);vec2 heading=vv/max(speed,1e-5);
 float stretched=step(1e-4,a6.x),lng=max(1.,a6.x*clamp(speed*8./max(size,1e-4),0.,1.));
 vec2 ax=mix(vec2(cr,sr),heading*lng,stretched),ay=mix(vec2(-sr,cr),vec2(-heading.y,heading.x)/(1.+(lng-1.)*.5),stretched);
 vc.xy+=(ax*position.x+ay*position.y)*size;
 gl_Position=projectionMatrix*vec4(vc,1.);
 vUv=uv;vLife=u;vC0=a2;vC1=a3;vF=vec4(a5.x,a5.y,a6.y,a6.z);vFadeIn=a6.w;
}`;
const SPRITE_FS=SHEET+/* glsl */`
varying vec2 vUv;varying float vLife;varying vec4 vC0,vC1,vF;varying float vFadeIn;
void main(){
 float life=clamp(vLife,0.,1.),frame=vF.x+floor(min(life*vF.y,vF.y-1.));
 vec4 tap=texture2D(sheet,cellUv(frame,vUv));float heat=tap.r;
 float blend=mix(vF.z,vF.w,life);vec3 tint=mix(vC0.rgb,vC1.rgb,life);
 vec3 lit=mix(tint*heat+vec3(vC0.a*heat*heat*heat),tint*(heat*.55+.45),blend);
 float l3=life*life*life,fadeOut=mix(1.-life*life,1.-l3*l3,step(1.5,vF.y));
 float fadeIn=max(smoothstep(0.,max(vFadeIn,1e-3),life),1.-step(1e-4,vFadeIn));
 float alpha=tap.a*vC1.a*fadeOut*fadeIn;
 gl_FragColor=vec4(lit*alpha,alpha*blend);
}`;
const MESH_VS=COMMON+/* glsl */`
attribute vec4 m0,m1,m2,m3,m4;
varying vec3 vNormal,vTint;varying float vGlow;
vec3 spin(vec3 v,vec3 axis,float ca,float sa){return v*ca+cross(axis,v)*sa+axis*dot(axis,v)*(1.-ca);}
void main(){
 float age=uTime-m0.w,u=age/m1.w,alive=step(0.,u)*step(u,.9999);
 float drag=max(m4.x,1e-4),travel=(1.-exp(-drag*age))/drag;
 vec3 flight=m0.xyz+m1.xyz*travel+uUp*(m4.y*age*age*.5);
 vec3 centre=flight+uUp*max(0.,m4.z-dot(flight,uUp));
 float angle=m3.w*min(age,m1.w*.8),ca=cos(angle),sa=sin(angle);
 float scale=m2.w*alive*(1.-smoothstep(.8,1.,u));
 vNormal=spin(normal,m3.xyz,ca,sa);vTint=m2.xyz;float cool=clamp(1.-u,0.,1.);vGlow=m4.w*cool*cool*cool;
 gl_Position=projectionMatrix*viewMatrix*vec4(centre+spin(position*scale,m3.xyz,ca,sa),1.);
}`;
const MESH_FS=/* glsl */`
varying vec3 vNormal,vTint;varying float vGlow;
void main(){
 float shade=max(0.,dot(normalize(vNormal),normalize(vec3(.35,.45,.8))))*.75+.3;
 gl_FragColor=vec4(vTint*shade+vec3(1.,.45,.12)*vGlow,1.);
}`;
const RIBBON_VS=/* glsl */`
attribute vec4 tint;varying vec4 vTint;varying vec2 vUv;
void main(){vTint=tint;vUv=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const RIBBON_FS=/* glsl */`
varying vec4 vTint;varying vec2 vUv;
void main(){
 float t=vUv.y*2.-1.,across=max(1.-t*t,0.),head=1.-smoothstep(.86,1.,vUv.x),a3=across*across*across;
 gl_FragColor=vec4((vTint.rgb*across*sqrt(across)+vec3(vTint.a*a3*a3))*head,0.);
}`;
const BEAM_VS=COMMON+/* glsl */`
attribute vec4 b0,b1,b2,b3;
varying vec2 vUv;varying float vLife,vAge,vSpan;varying vec4 vTint,vB;
void main(){
 float age=uTime-b0.w,u=age/b1.w,alive=step(0.,u)*step(u,.9999);
 vec3 span=b1.xyz-b0.xyz,at=b0.xyz+span*(position.x+.5);
 vec3 side=normalize(cross(span,cameraPosition-at));
 float wide=b2.w*(1.+b3.x*4.)*alive;
 gl_Position=projectionMatrix*viewMatrix*vec4(at+side*position.y*wide,1.);
 vUv=uv;vLife=u;vAge=age;vSpan=b1.w;vTint=b2;vB=b3;
}`;
const BEAM_FS=COMMON+/* glsl */`
varying vec2 vUv;varying float vLife,vAge,vSpan;varying vec4 vTint,vB;
float hash(float v){return fract(sin(v*127.1)*43758.5453);}
void main(){
 float t=vUv.x,across=(vUv.y*2.-1.)*(1.+vB.x*4.);
 // A jagged centre line, redrawn every other tick: straight for a laser, wild for an arc.
 float cell=t*9.+vB.z+floor(uTime*.5)*7.31;
 float wander=(mix(hash(floor(cell)),hash(floor(cell)+1.),fract(cell))-.5)*8.*vB.x*sin(t*3.14159265);
 float d=abs(across-wander),core=exp(-sq(d/.16)),glow=exp(-sq(d/.5))*.45;
 float flow=sin(t*34.-uTime*vB.y*3.+vB.z)*.2+.8;
 float hold=max(min(1.,min(vAge/1.5,(vSpan-vAge)/3.)),0.),ends=smoothstep(0.,.04,t)*(1.-smoothstep(.97,1.,t));
 gl_FragColor=vec4((vTint.rgb*(glow+core)+vec3(vB.w*core*core))*flow*hold*ends*step(vLife,.9999),0.);
}`;
const FLAT_VS=COMMON+/* glsl */`
attribute vec4 f0,f1,f2,f3,f4,f5;
varying vec2 vQ;varying float vAge;varying vec4 vF1,vF2,vF3,vF4;varying vec2 vF5;
void main(){
 float age=uTime-f0.w,alive=step(0.,age)*step(age,f1.w+f5.w-.0001);
 float sn=sin(f1.z),cs=cos(f1.z);
 vec3 right=vec3(1.,0.,0.),forward=right*sn+uForward*cs,side=right*cs-uForward*sn;
 vec3 world=f0.xyz+(side*position.x*f1.x+forward*position.y*f1.y)*alive+uUp*f5.x;
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 vQ=position.xy;vAge=age;vF1=f1;vF2=f2;vF3=f3;vF4=f4;vF5=f5.yw;
}`;
const FLAT_FS=COMMON+SHEET+/* glsl */`
varying vec2 vQ;varying float vAge;varying vec4 vF1,vF2,vF3,vF4;varying vec2 vF5;
float is(float shape,float n){return step(n-.5,shape)*step(shape,n+.5);}
void main(){
 vec2 q=vQ,metres=q*vF1.xy;float shape=vF2.w,age=vAge,u=clamp(age/vF1.w,0.,1.),left=vF1.w-age;
 float isLane=is(shape,1.),isCone=is(shape,2.),isRing=is(shape,3.),isCell=is(shape,4.);
 // Telegraph: a thin bright outline, a faint floor inside it, and a fill that runs to the release.
 float radius=length(metres),reach=vF1.x;
 float dCircle=radius-reach,dLane=max(abs(metres.x)-vF1.x,abs(metres.y)-vF1.y);
 float bearing=abs(atan(metres.x,metres.y)),dCone=max(radius-reach,(bearing-vF4.x)*radius);
 float d=mix(mix(dCircle,dCone,isCone),dLane,isLane);
 float progress=mix(radius/reach,q.y*.5+.5,isLane),run=mix(reach,vF1.y*2.,isLane);
 float w=max(vF5.x,fwidth(d)*1.5);
 float outline=smoothstep(-w,-.6*w,d)*(1.-smoothstep(-.3*w,0.,d)),inside=1.-smoothstep(-.4*w,0.,d);
 float k=mix(u,1.-u,step(1.5,vF4.y));
 float filled=1.-smoothstep(k-.004,k+.004,progress);
 float front=(1.-smoothstep(0.,w*1.3,abs(progress-k)*run))*step(.02,k)*step(k,.98);
 float released=step(vF1.w,age),pop=clamp(mix(min(1.,age/3.),1.-(age-vF1.w)/max(vF5.y,1.),released),0.,1.);
 float warn=(inside*(filled*.1+.05+front*.5)+outline*.95)*pop;
 float hot=1.-smoothstep(vF4.z-1.,vF4.z+2.,left);
 vec3 warnColor=mix(vF2.rgb,vF3.rgb,hot)*warn*(outline*.5+1.);float warnAlpha=warn*.5;
 // Shockwave: a thin edge that runs out to its radius, with a short wake inside it.
 float ringAt=length(q),inv=1.-u,eased=1.-inv*inv*inv,ringR=mix(vF4.x,vF4.y,eased),thick=max(vF4.z*(1.-u*.55),1e-3);
 float edge=exp(-sq((ringAt-ringR)/thick)),wake=smoothstep(ringR-thick*5.,ringR,ringAt)*step(ringAt,ringR)*.22;
 vec3 ringColor=(vF2.rgb*(edge+wake)+vec3(sq(sq(edge))*.4))*inv*sqrt(inv)*vF3.a;
 // Decal: one cell of the sheet (scorch, cracks), cooling from its first colour to its second.
 float growth=max(mix(vF4.w,1.,eased),1e-3),inCell=step(abs(q.x),growth)*step(abs(q.y),growth);
 vec4 tap=texture2D(sheet,cellUv(vF4.x,q/growth*.5+.5));float cover=mix(vF4.y,vF4.z,u);
 float decalAlpha=tap.a*vF3.a*inCell*min(1.,age/2.)*(1.-smoothstep(.72,1.,u));
 vec3 base=mix(vF2.rgb,vF3.rgb,sqrt(u)),decalColor=mix(base*tap.r*1.6,base,cover)*decalAlpha;
 gl_FragColor=vec4(mix(mix(warnColor,decalColor,isCell),ringColor,isRing),mix(mix(warnAlpha,decalAlpha*cover,isCell),0.,isRing));
}`;
const DISTORT_VS=COMMON+/* glsl */`
attribute vec4 d0,d1;
varying vec2 vUv;varying float vLife,vStrength;
void main(){
 float age=uTime-d0.w,u=age/d1.w,alive=step(0.,u)*step(u,.9999);
 float radius=mix(d1.x,d1.y,1.-sq(1.-clamp(u,0.,1.)))*alive;
 vec3 vc=(viewMatrix*vec4(d0.xyz,1.)).xyz;vc.xy+=position.xy*radius*2.5;
 gl_Position=projectionMatrix*vec4(vc,1.);
 vUv=uv;vLife=u;vStrength=d1.z;
}`;
const DISTORT_FS=COMMON+/* glsl */`
uniform sampler2D behind;uniform vec2 uResolution;
varying vec2 vUv;varying float vLife,vStrength;
void main(){
 vec2 q=(vUv*2.-1.)*1.25;float r=length(q);
 float lens=exp(-sq((r-.8)/.14))*clamp(1.-vLife,0.,1.)*clamp(vLife*8.,0.,1.);
 gl_FragColor=vec4(texture2D(behind,gl_FragCoord.xy/uResolution+q/max(r,1e-4)*lens*vStrength).rgb,step(.002,lens));
}`;

/** @typedef {import('./core.js').SpawnParams} SpawnParams */
/** Build the kit for a WebGLRenderer scene.
 *  @param {typeof import('three')} THREE @param {import('three').WebGLRenderer} renderer @param {import('three').Object3D} scene
 *  @param {{tier?:string,quality?:string,touch?:boolean,reducedMotion?:boolean,camera?:import('three').Camera,plane?:'xz'|'xy',unit?:number,
 *    depth?:number,gravity?:number,lift?:number,lightScale?:number,renderOrder?:number}} [options]
 *    tier is a key of TIERS in defs.js (or give quality and touch); plane 'xy' is the flight's field (Z toward the camera);
 *    unit is world units per effect unit (40 logical pixels in the flight); depth flattens motion toward the camera;
 *    lightScale is the light intensity for a light layer of intensity 1; renderOrder is the flat batch's, the others follow. */
export function createFx(THREE,renderer,scene,options={}){
 const tier=options.tier||tierFor(options.quality||'auto',options.touch??matchMedia('(hover: none) and (pointer: coarse)').matches);
 const core=createCore({tier,reducedMotion:options.reducedMotion,plane:options.plane||'xy',unit:options.unit||1,linear:false,
  depth:options.depth??1,gravity:options.gravity??1,lift:options.lift});
 const cap=core.cap,unit=core.unit,lightScale=options.lightScale??unit*unit*1.5,order=options.renderOrder??6;
 const group=new THREE.Group();group.name='Effect kit';scene.add(group);
 const uTime={value:0},uUp={value:new THREE.Vector3(...core.up)},uForward={value:new THREE.Vector3(...core.forward)};
 let viewCamera=options.camera||null;
 const sheet=new THREE.DataTexture(paintAtlas(core.cell),core.cell*ATLAS.cols,core.cell*ATLAS.cols,THREE.RGBAFormat,THREE.UnsignedByteType);
 sheet.magFilter=sheet.minFilter=THREE.LinearFilter;sheet.generateMipmaps=false;sheet.colorSpace=THREE.NoColorSpace;sheet.needsUpdate=true;
 const shared={uTime,uUp,uForward,sheet:{value:sheet},uCell:{value:core.cell}};
 /** @type {{dispose():void}[]} */
 const disposables=[sheet];
 /** @type {{mesh:import('three').Mesh,buffer:import('three').InterleavedBuffer|null,range:{start:number,count:number},first:number,last:number,dirty:number[]|null,stride:number,key:'sprite'|'mesh'|'beam'|'flat'|'distort'|'ribbon'}[]} */
 const batches=[];
 // Colour is premultiplied by the shader: alpha 0 adds, alpha 1 covers.
 const material=(vertexShader,fragmentShader,uniforms,solid=false)=>{
  const m=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{...shared,...uniforms},transparent:!solid,depthWrite:solid,toneMapped:false,fog:false,
   side:THREE.DoubleSide,blending:solid?THREE.NormalBlending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,
   blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor});
  m.extensions.derivatives=true;disposables.push(m);return m;
 };
 /** One instanced batch over a pool of core.js.
  *  @param {'sprite'|'mesh'|'beam'|'flat'|'distort'} key @param {import('three').BufferGeometry} base @param {Float32Array} data
  *  @param {number} stride @param {number} count @param {string} prefix @param {import('three').Material} mat @param {number} renderOrder */
 function instanced(key,base,data,stride,count,prefix,mat,renderOrder){
  const geometry=new THREE.InstancedBufferGeometry();
  geometry.index=base.index;for(const name of Object.keys(base.attributes))geometry.setAttribute(name,base.attributes[name]);
  const buffer=new THREE.InstancedInterleavedBuffer(data,stride);
  for(let i=0;i<stride/4;i++)geometry.setAttribute(prefix+i,new THREE.InterleavedBufferAttribute(buffer,4,i*4));
  geometry.instanceCount=count;
  const mesh=new THREE.Mesh(geometry,mat);
  mesh.frustumCulled=false;mesh.renderOrder=renderOrder;mesh.name='fx '+key;group.add(mesh);
  disposables.push(geometry);
  batches.push({mesh,buffer,range:{start:0,count:0},first:0,last:0,dirty:core.dirty[key],stride,key});
  return mesh;
 }
 const quad=new THREE.PlaneGeometry(1,1),square=new THREE.PlaneGeometry(2,2);
 disposables.push(quad,square);
 instanced('flat',square,core.flat,STRIDE.flat,cap.flats,'f',material(FLAT_VS,FLAT_FS,{}),order);
 if(cap.meshes){
  // A chipped wedge: six vertices are enough to catch the light as it tumbles.
  const shard=new THREE.OctahedronGeometry(.5,0);shard.scale(1,.42,.7);shard.computeVertexNormals();disposables.push(shard);
  instanced('mesh',shard,core.mesh,STRIDE.mesh,cap.meshes,'m',material(MESH_VS,MESH_FS,{},true),order+1);
 }
 const ribbonPosition=new THREE.BufferAttribute(core.ribbonPosition,3),ribbonTint=new THREE.BufferAttribute(core.ribbonColor,4);
 {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',ribbonPosition);geometry.setAttribute('tint',ribbonTint);geometry.setAttribute('uv',new THREE.BufferAttribute(core.ribbonUv,2));
  geometry.setIndex(new THREE.BufferAttribute(core.ribbonIndex,1));disposables.push(geometry);
  const mesh=new THREE.Mesh(geometry,material(RIBBON_VS,RIBBON_FS,{}));
  mesh.frustumCulled=false;mesh.renderOrder=order+2;mesh.name='fx ribbon';group.add(mesh);
  batches.push({mesh,buffer:null,range:{start:0,count:0},first:0,last:0,dirty:null,stride:0,key:'ribbon'});
 }
 instanced('beam',quad,core.beam,STRIDE.beam,cap.beams,'b',material(BEAM_VS,BEAM_FS,{}),order+2);
 instanced('sprite',quad,core.sprite,STRIDE.sprite,cap.sprites,'a',material(SPRITE_VS,SPRITE_FS,{}),order+3);
 // ---------- distortion: bends a copy of the picture drawn so far ----------
 let behind=null;
 if(cap.distorts){
  const size=new THREE.Vector2(),origin=new THREE.Vector2(),resolution={value:new THREE.Vector2(1,1)};
  renderer.getDrawingBufferSize(size);
  behind=new THREE.FramebufferTexture(Math.max(1,size.x),Math.max(1,size.y));
  behind.minFilter=behind.magFilter=THREE.LinearFilter;disposables.push(behind);
  const mat=material(DISTORT_VS,DISTORT_FS,{behind:{value:behind},uResolution:resolution});
  mat.blending=THREE.NormalBlending;
  const mesh=instanced('distort',quad,core.distort,STRIDE.distort,cap.distorts,'d',mat,order+4);
  const texture=behind;
  mesh.onBeforeRender=()=>{
   // The copy must have the size and the number format of whatever is being drawn into.
   const target=renderer.getRenderTarget(),w=target?target.width:renderer.getDrawingBufferSize(size).x,h=target?target.height:size.y;
   const type=target?target.texture.type:THREE.UnsignedByteType;
   if(texture.image.width!==w||texture.image.height!==h||texture.type!==type){
    texture.dispose();texture.image.width=w;texture.image.height=h;texture.type=type;texture.needsUpdate=true;
   }
   resolution.value.set(w,h);
   renderer.copyFramebufferToTexture(origin,texture);
  };
 }
 // ---------- lights: always in the scene, dark when idle, so the light count never changes ----------
 const lights=core.lights.map(()=>{const l=new THREE.PointLight(0xffffff,0,1,2);l.name='fx light';group.add(l);return l;});

 let warm=0,ready=false,drawCalls=0;
 const info={...core.stats(),drawCalls:0,drawCallsMax:batches.length,backend:renderer.capabilities.isWebGL2?'WebGL2':'WebGL1',soft:false,distortion:cap.distorts>0,ready:false};
 function upload(){
  for(const b of batches){
   if(!b.buffer||!b.dirty||b.dirty[1]<b.dirty[0])continue;
   // One range per buffer. A batch that is hidden keeps its range until it is next drawn, so widen it.
   const pending=b.buffer.updateRanges.length>0;
   const first=pending?Math.min(b.first,b.dirty[0]):b.dirty[0],last=pending?Math.max(b.last,b.dirty[1]):b.dirty[1];
   b.first=first;b.last=last;b.range.start=first*b.stride;b.range.count=(last-first+1)*b.stride;
   if(!pending)b.buffer.updateRanges.push(b.range);
   b.buffer.needsUpdate=true;
   b.dirty[0]=1e9;b.dirty[1]=-1;
  }
  if(core.dirty.ribbon){ribbonPosition.needsUpdate=true;ribbonTint.needsUpdate=true;core.dirty.ribbon=false;}
 }
 return {
  /** Shake, zoom and hit-stop for the host to apply: trauma 0..1, x/y/roll -1..1 (scale by your largest
   *  offset), zoom as a fraction of the field of view (positive pushes in), hitStop in ticks left. */
  camera:core.camera,
  /** Full-screen values for the host's overlay or post pass, each 0..1. flash is already capped. */
  screen:core.screen,
  group,names:core.names,droppedOf:core.droppedOf,
  /** @param {import('three').Camera} camera */
  setCamera(camera){viewCamera=camera;},
  /** @param {string} name @param {SpawnParams} [params] */
  spawn(name,params){return core.spawn(name,params);},
  move:core.move,stop:core.stop,cues:core.drainCues,setTier:core.setTier,setReducedMotion:core.setReducedMotion,reset:core.reset,
  /** Advance to a simulation tick; alpha is the render fraction toward the next one. Call once a frame, before render.
   *  @param {number} simTick @param {number} [alpha] */
  update(simTick,alpha=0){
   const p=viewCamera?viewCamera.matrixWorld.elements:null;
   uTime.value=core.update(simTick,alpha,p?p[12]:0,p?p[13]:0,p?p[14]:1e4);
   upload();
   drawCalls=0;
   for(const b of batches){
    // An empty batch is not drawn. During the frames after prewarm everything is, once, so that
    // buffers, the sheet and the distortion copy exist before play starts.
    const live=b.key==='ribbon'?core.ribbonsLive()>0:core.until[b.key]>simTick;
    b.mesh.visible=warm>0||live;
    if(b.mesh.visible)drawCalls++;
   }
   if(warm>0)warm--;
   for(let i=0;i<lights.length;i++){
    const from=core.lights[i],to=lights[i];
    to.position.set(from.x,from.y,from.z);to.color.setRGB(from.r,from.g,from.b);to.intensity=from.intensity*lightScale;to.distance=from.distance;
   }
  },
  /** Build every program now. Call it behind the loading cover, after the scene's own lights
   *  exist, then render at least two frames before play is judged.
   *  @param {import('three').Camera} [camera] */
  async prewarm(camera){
   if(camera)viewCamera=camera;
   for(const b of batches)b.mesh.visible=true;
   renderer.initTexture(sheet);
   if(viewCamera){
    if(typeof renderer.compileAsync==='function')await renderer.compileAsync(scene,viewCamera);
    else renderer.compile(scene,viewCamera);
   }
   warm=3;ready=true;
  },
  /** Live counts and what this back end is doing. The same object every call. */
  stats(){const s=Object.assign(info,core.stats());s.drawCalls=drawCalls;s.ready=ready;return s;},
  dispose(){
   group.removeFromParent();
   for(const d of disposables)d.dispose();
   for(const l of lights)l.dispose();
  }
 };
}
