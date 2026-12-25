// Share the active flight renderer and texture cache. The DOM disc remains
// available during loading, context recovery and lightweight Canvas flights.
// Where the planet rests on the field when the landing count ends (fraction 1), in field units:
// the dive's shot aims here (src/flight.js).
export const GLOBE_REST=Object.freeze({x:496,y:586,radius:211});
export function globe(T,scene){
 let globe,texture,primed;
 // Build the planet before it is first seen. Called behind the hub (stage3d.prepare), so its two
 // programs, its texture and its sphere are not made while the pilot is flying the approach.
 function prime(map){
  if(!map)return Promise.resolve();
  return primed??=new Promise(resolve=>{
   texture=new T.TextureLoader().load(map,map=>{
    map.colorSpace=T.SRGBColorSpace;
    const surface=new T.MeshStandardMaterial({map,roughness:.88,metalness:.07,emissive:0x182335,emissiveMap:map});
    globe=new T.Mesh(new T.SphereGeometry(1,48,32),surface);
    const atmosphere=new T.Mesh(globe.geometry,new T.ShaderMaterial({
     transparent:true,blending:T.AdditiveBlending,depthWrite:false,
     vertexShader:'varying vec3 N; varying vec3 V; void main(){ vec4 p=modelViewMatrix*vec4(position,1.);N=normalMatrix*normal;V=-p.xyz;gl_Position=projectionMatrix*p;}',
     fragmentShader:'varying vec3 N;varying vec3 V;void main(){vec3 n=normalize(N);float edge=pow(1.-max(dot(n,normalize(V)),0.),3.);gl_FragColor=vec4(mix(vec3(.25,.65,1.),vec3(1.,.62,.32),n.y*.5+.5),edge*.94);}'
    }));
    atmosphere.scale.setScalar(1.012);globe.visible=false;globe.add(atmosphere);scene.add(globe);resolve();
   },undefined,()=>{primed=null;resolve();});
  });
 }
 const place=(route,x,y,calm)=>{
  if(globe)globe.visible=false;
  if(!route?.map)return;
  if(!texture)void prime(route.map);
  if(!globe)return;
  route.disc.style.visibility='hidden';
  const a=calm?1:route.fraction,b=route.pass;
  globe.visible=true;globe.rotation.set(.27,-.5+a*.78+b*.38,-.18);
  globe.position.set(x(430+66*a+175*b),y(-88+674*(1-(1-a)**3)+1150*b*b),-164);
  globe.scale.setScalar(48+163*Math.sqrt(a)+156*b);
 };
 place.prime=prime;
 return place;
}
