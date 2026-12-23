import * as T from 'three';

// Linear HDR probe. Keep the equirectangular image unmodified for custom
// hull shaders; Standard materials use Three's prefiltered cube derivative.
export function flightProbe(){
 const w=256,h=128,data=new Uint16Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,k=(x+y*w)*4;
  const key=13*Math.exp(-((u-.41)**2+(v-.77)**2)*920);
  const rim=4*Math.exp(-((u-.83)**2*280+(v-.61)**2*47));
  const strip=Math.exp(-Math.abs(v-.51-.028*Math.sin(23*u))*44);
  const sky=v>.51?.16:.018;
  data[k]=T.DataUtils.toHalfFloat(sky+strip*.64+key+rim*.18);
  data[k+1]=T.DataUtils.toHalfFloat(sky+strip*.95+key*.68+rim*.47);
  data[k+2]=T.DataUtils.toHalfFloat(sky*1.6+strip*1.32+key*.48+rim);
  data[k+3]=T.DataUtils.toHalfFloat(1);
 }
 const image=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
 image.mapping=T.EquirectangularReflectionMapping;
 image.magFilter=image.minFilter=T.LinearFilter;image.needsUpdate=true;
 return image;
}

// Jitter affects only rasterization. Restore the exact game projection before
// any input raycast or HUD mapping. History holds linear HDR and view depth.
export function flightOptics(renderer){
 const canvas=renderer.domElement;
 const capable=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
 let current,front,back,lastKey='',index=0,failed=false;
 const previous=new T.Matrix4(),original=new T.Matrix4(),inverse=new T.Matrix4(),vp=new T.Matrix4();
 const jitter=[[-.25,.17],[.25,-.39],[-.375,-.055],[.125,.28],[-.125,-.28],[.375,.055],[-.437,.39],[.062,-.17]];
 const uniforms={frame:{value:null},depthMap:{value:null},history:{value:null},reproject:{value:new T.Matrix4()},
  pixel:{value:new T.Vector2()},weight:{value:0},shutter:{value:0}};
 const vertexShader='varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const resolve=new T.ShaderMaterial({uniforms,vertexShader,depthTest:false,depthWrite:false,fragmentShader:`
 varying vec2 coord;uniform sampler2D frame,history,depthMap;uniform vec2 pixel;
 uniform mat4 reproject;uniform float weight,shutter;
 void main(){
   vec3 center=texture2D(frame,coord).rgb;
   float z=texture2D(depthMap,coord).r;
   vec4 prev=reproject*vec4(vec3(coord,z)*2.-1.,1.);
   vec2 old=prev.xy/max(prev.w,.0001)*.5+.5;
   vec2 motion=coord-old;
   vec4 past=texture2D(history,old);
   vec3 lo=center,hi=center;
   for(int i=0;i<4;i++){
    vec2 dir=i<2?vec2(i==0?1.:-1.,0.):vec2(0.,i==2?1.:-1.);
    vec3 s=texture2D(frame,coord+dir*pixel).rgb;
    lo=min(lo,s);hi=max(hi,s);
   }
   // Reject occlusion changes and fast projectiles rather than trailing them.
   float dz=abs(past.a-(prev.z/max(prev.w,.0001)*.5+.5));
   float diff=length(center-past.rgb);
   float trust=weight*(1.-smoothstep(.0005,.002,dz))*(1.-smoothstep(.04,.33,diff));
   if(prev.w<=0.||any(lessThan(old,vec2(0.)))||any(greaterThan(old,vec2(1.))))trust=0.;
   vec3 color=mix(center,clamp(past.rgb,lo,hi),trust);
   vec2 delta=clamp(motion*shutter,-pixel*3.,pixel*3.);
   if(dot(delta,delta)>1.e-10){
    vec3 trail=texture2D(frame,coord+delta).rgb+texture2D(frame,coord-delta).rgb;
    color=mix(color,trail*.5,.18);
   }
   gl_FragColor=vec4(color,z);
 }`});
 const display=new T.ShaderMaterial({uniforms:{image:{value:null},pixel:uniforms.pixel,transparentBay:{value:0}},
  vertexShader,depthTest:false,depthWrite:false,fragmentShader:`
 varying vec2 coord;uniform sampler2D image;uniform vec2 pixel;uniform float transparentBay;
 void main(){
  vec4 base=texture2D(image,coord);vec3 glow=vec3(0.);
  for(int i=0;i<8;i++){
   float a=float(i)*.785398;
   vec2 offset=vec2(cos(a),sin(a))*pixel*(mod(float(i),2.)>.5?5.:2.);
   glow+=clamp(texture2D(image,coord+offset).rgb-.78,0.,3.);
  }
  vec3 x=max(vec3(0.),base.rgb+.019*glow);
  vec3 film=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
  float alpha=mix(1.,base.a,transparentBay);
  gl_FragColor=vec4(mix(x,film,.6),alpha);
  #include <colorspace_fragment>
  if(transparentBay>.5)gl_FragColor.rgb*=alpha;
 }`});
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),resolve),screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
 quad.frustumCulled=false;
 function reset(){
  current?.dispose();front?.dispose();back?.dispose();
  current=front=back=null;index=0;lastKey='';
 }
 canvas.addEventListener('webglcontextlost',reset);
 function draw(scene,camera,quality,key,still){
  const bay=key==='bay';
  const temporal=!bay&&quality==='ultra';
  const enabled=capable&&!failed&&(quality==='high'||quality==='ultra');
  if(!enabled){
   if(current)reset();
   canvas.dataset.optics='direct';renderer.render(scene,camera);return;
  }
  // Limit the working set on Retina and large external displays.
  const ratio=Math.min(1,Math.sqrt((temporal?3600000:4200000)/Math.max(1,canvas.width*canvas.height)));
  const w=Math.max(1,Math.floor(canvas.width*ratio)),h=Math.max(1,Math.floor(canvas.height*ratio));
  original.copy(camera.projectionMatrix);inverse.copy(camera.projectionMatrixInverse);
  try{
   if(current?.width!==w||current?.height!==h||!!front!==temporal){
    reset();
    current=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthTexture:temporal?new T.DepthTexture(w,h):null});
    if(temporal){
     front=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false});back=front.clone();
    }
   }
   if(lastKey!==key)index=0;
   lastKey=key;
   uniforms.pixel.value.set(1/w,1/h);
   if(temporal){
    const [x,y]=jitter[index%jitter.length];
    camera.projectionMatrix.elements[8]+=2*x/w;camera.projectionMatrix.elements[9]+=2*y/h;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
   }
   renderer.setRenderTarget(current);renderer.render(scene,camera);
   if(temporal){
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    uniforms.reproject.value.copy(vp).invert().premultiply(previous);previous.copy(vp);
    uniforms.frame.value=current.texture;uniforms.depthMap.value=current.depthTexture;
    uniforms.history.value=index?front.texture:current.texture;
    uniforms.weight.value=index ? .78 : 0;uniforms.shutter.value=index&&!still ? .24 : 0;
    quad.material=resolve;renderer.setRenderTarget(back);renderer.render(quad,screen);
    [front,back]=[back,front];index++;
   }
   display.uniforms.image.value=temporal?front.texture:current.texture;
   display.uniforms.transparentBay.value=Number(bay);
   quad.material=display;renderer.setRenderTarget(null);renderer.render(quad,screen);
   canvas.dataset.optics=temporal?'temporal':'hdr';
  }catch(error){
   failed=true;renderer.setRenderTarget(null);reset();console.warn('Flight optics disabled',error);
  }finally{camera.projectionMatrix.copy(original);camera.projectionMatrixInverse.copy(inverse)}
  if(failed)renderer.render(scene,camera);
 }
 return {draw,capable};
}
