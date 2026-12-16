// The wide cockpit can cover millions of pixels. Project a single batch of
// tapered streaks when GPU-bound instead of evaluating polar noise per pixel.
// The parent has the same projection, tilt and parallax as the full warp plane.
import * as T from 'three';
export function warpLanes(clock){
 const positions=[],indices=[],colors=[];
 let seed=87239;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let lane=0;lane<240;lane++){
  const energy=random();
  if(energy<.5)continue;
  const a=(lane+.5)*Math.PI/120,x=Math.cos(a)*9/16,y=Math.sin(a);
  const tint=random();
  for(let segment=0;segment<6;segment++){
   const base=positions.length/3;
   for(const f of [0,.19,1]){
    for(const side of [-1,0,1]){
     positions.push(x-side*y*.0058,y+side*x*.016,segment+f*.38);
     colors.push(energy,tint,side?0:f===.19?1:0);
    }
   }
   for(const i of [0,1,3,4]){
    const j=base+i;
    indices.push(j,j+1,j+3,j+3,j+1,j+4);
   }
  }
 }
 const mesh=new T.BufferGeometry();
 mesh.setIndex(indices);
 mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 mesh.setAttribute('params',new T.Float32BufferAttribute(colors,3));
 const lanes=new T.Mesh(mesh,new T.ShaderMaterial({
  uniforms:{clock},depthWrite:false,side:T.DoubleSide,transparent:true,forceSinglePass:true,
  blending:T.AdditiveBlending,
  vertexShader:`attribute vec3 params;uniform float clock;varying vec3 light;
   void main(){
    float intensity=params.x;
    float age=mod(floor(position.z)-clock*(.7+intensity*1.1)+intensity*9.,6.);
    float r=.32*(.5+.5*intensity)/max(.16,age+fract(position.z));
    float opacity=smoothstep(.045,.25,r)*(1.-smoothstep(.9,1.65,r));
    light=mix(vec3(1.,.54,.24),vec3(1.,.92,.74),params.y)*params.z*opacity*(.64+.48*r);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy*r+vec2(0.,.12),0.,1.);
   }`,
  fragmentShader:'varying vec3 light; void main(){gl_FragColor=vec4(light,1.);}'
 }));
 lanes.frustumCulled=false;lanes.renderOrder=-9;
 return lanes;
}

// Approximate the amber glow around the vanishing point on the light tier.
// Precompute the display colors once. The fragment path just interpolates,
// without polar noise, a full-screen texture, a second draw or a post pass.
export function warpHaze(){
 const geometry=new T.PlaneGeometry(1,1,32,24);
 const points=geometry.getAttribute('position');
 const colors=new Float32Array(points.count*3);
 for(let i=0;i<points.count;i++){
  // The streak batch projects to (0, .12) on a 16:9 plane.
  const r=Math.hypot(points.getX(i)*16/9,points.getY(i)-.12);
  const light=Math.exp(-6.8*r);
  colors[i*3]=(22+63*light)/255;
  colors[i*3+1]=(15+33*light)/255;
  colors[i*3+2]=(21+10*light)/255;
 }
 geometry.setAttribute('haze',new T.BufferAttribute(colors,3));
 const material=new T.ShaderMaterial({
  depthWrite:false,
  vertexShader:`attribute vec3 haze;varying vec3 tint;
   void main(){tint=haze;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:'varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}'
 });
 return {geometry,material};
}
