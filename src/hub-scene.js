// Station hub: the hangar bay behind the interface. One WebGL renderer, built from first-party
// geometry and painted textures (nothing is downloaded), running only while the hub is on screen.
// Presentation only: it reads which ship, pilot and faction to show and decides nothing.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {sculptHull,clearBackdrop} from './hull.js';
import {loadShipImage} from './ship-image.js';

const noop=()=>{};
const INERT={active:false,shown:()=>false,failed:()=>false,showcase:noop,spin:noop,launch:noop,setShip:noop,setFrame:noop,
 setView:noop,setFaction:noop,setPilot:noop,setStage:noop,setQuality:noop,setCalm:noop,setDebrief:noop,rollBegin:noop,rollEnd:noop,rollShow:noop,rollLock:noop,rollReveal:noop,prepare:noop,stats:()=>null};
// Rarity colours are the UI kit's (tokens.css --ak-rarity-*), keyed by the catalogue's paint.
const RARITY={red:0xe8edf2,green:0x5fe08a,blue:0x6ab4ff,orange:0xc08fff,purple:0xffc94a};
const FACTION={concord:0x2fd4b4,dominion:0xf078cf};
const NEUTRAL=0x5fe3f2;
// The debrief lights the pad in the outcome's colour (tokens.css --ak-success, --ak-hostile, --ak-warning).
const OUTCOME={win:0x8cf07a,loss:0xff6170,neutral:0xffb982};
// Planet outside the bay door, by sector of the saved stage: [day, night side, atmosphere].
const PLANETS=[[0x3d7fd6,0x0a1430,0x7fd0ff],[0xc98a4b,0x1c0f0a,0xffc48a],[0x5fb7a6,0x071a1c,0x9dffe6],[0xa0524a,0x1a0808,0xff9a7a],[0x8f7fd8,0x0d0a24,0xc9b8ff]];
const SPAN=8,LENGTH=12.5,TILT=1.08,HOVER=3.25;
const COARSE=typeof matchMedia==='function'&&matchMedia('(hover: none) and (pointer: coarse)').matches;

export const hubStage=create();

function create(){
 if(typeof document==='undefined'||typeof window==='undefined'||!document.body?.insertBefore)return INERT;
 try{if(new URLSearchParams(location.search).get('render')==='2d')return INERT;}catch{return INERT;}
 const canvas=document.createElement('canvas');
 let renderer;
 try{
  const options={alpha:false,antialias:true,powerPreference:'high-performance',stencil:false};
  const gl=canvas.getContext('webgl2',options);
  if(!gl||typeof gl.getParameter!=='function'||!gl.getParameter(gl.VERSION))return INERT;
  renderer=new THREE.WebGLRenderer({canvas,context:gl,...options});
 }catch{return INERT;}
 try{return build(renderer,canvas);}catch(error){console.warn('Hub scene unavailable',error);try{renderer.dispose();}catch{}return INERT;}
}

function paint(width,height,draw,{repeat=null,srgb=true}={}){
 const c=document.createElement('canvas');c.width=width;c.height=height;
 draw(c.getContext('2d'),width,height);
 const t=new THREE.CanvasTexture(c);
 if(srgb)t.colorSpace=THREE.SRGBColorSpace;
 if(repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat[0],repeat[1]);}
 t.anisotropy=4;
 return t;
}
// Deterministic scatter, so the bay looks the same on every visit.
function seeded(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

function build(renderer,canvas){
 renderer.debug.checkShaderErrors=false;
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.12;
 canvas.id='hubCanvas';canvas.setAttribute('aria-hidden','true');
 document.body.insertBefore(canvas,document.body.firstChild);
 const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)');
 let calmOverride=null;
 const calm=()=>calmOverride??reducedQuery.matches;

 const scene=new THREE.Scene();
 const FOG=0x050a16;
 scene.background=new THREE.Color(FOG);
 scene.fog=new THREE.Fog(FOG,34,120);
 const camera=new THREE.PerspectiveCamera(50,1,.5,420);
 const rand=seeded(20261224);

 // ── Light: a cool key from the door, a warm fill from the deck lamps, the pad's own colour from below.
 scene.add(new THREE.HemisphereLight(0x9fc4ff,0x0b1020,.85));
 const key=new THREE.DirectionalLight(0xdcebff,1.5);key.position.set(9,14,10);scene.add(key);
 const rim=new THREE.DirectionalLight(0x6fb6ff,1.1);rim.position.set(-6,7,-16);scene.add(rim);
 const padLight=new THREE.PointLight(NEUTRAL,60,22,1.6);padLight.position.set(0,1.1,0);scene.add(padLight);
 const craneLight=new THREE.PointLight(0xffc27a,70,30,1.5);scene.add(craneLight);
 const pmrem=new THREE.PMREMGenerator(renderer);
 const environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;pmrem.dispose();

 // ── Painted surfaces ──
 const floorMap=paint(512,1024,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#0a111c');g.addColorStop(.55,'#121c2b');g.addColorStop(1,'#0b121d');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<900;i++){c.fillStyle='rgba('+(120+rand()*80|0)+','+(150+rand()*70|0)+',200,'+(rand()*.045)+')';c.fillRect(rand()*w,rand()*h,2+rand()*26,1+rand()*3);}
  c.strokeStyle='rgba(120,170,220,.16)';c.lineWidth=2;
  for(let x=0;x<=w;x+=64){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}
  for(let y=0;y<=h;y+=64){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
  // Taxi lane to the bay door, with hold bars.
  c.fillStyle='rgba(255,196,110,.5)';c.fillRect(w/2-74,0,5,h);c.fillRect(w/2+69,0,5,h);
  c.fillStyle='rgba(255,196,110,.28)';for(let y=20;y<h;y+=96)c.fillRect(w/2-3,y,6,44);
  // Light pooled on the deck under each overhead bar.
  for(let y=40;y<h;y+=128){const r=c.createRadialGradient(w/2,y,10,w/2,y,230);r.addColorStop(0,'rgba(150,200,255,.2)');r.addColorStop(1,'rgba(150,200,255,0)');c.fillStyle=r;c.fillRect(0,y-230,w,460);}
 });
 floorMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const wallMap=paint(512,512,(c,w,h)=>{
  c.fillStyle='#0d1522';c.fillRect(0,0,w,h);
  for(let i=0;i<26;i++){
   const x=rand()*w|0,y=rand()*h|0,pw=40+rand()*150|0,ph=24+rand()*110|0;
   c.fillStyle='rgba('+(22+rand()*22|0)+','+(34+rand()*26|0)+','+(52+rand()*34|0)+',.9)';c.fillRect(x,y,pw,ph);
   c.strokeStyle='rgba(140,190,240,.2)';c.lineWidth=1.5;c.strokeRect(x+.5,y+.5,pw,ph);
  }
  c.strokeStyle='rgba(90,130,175,.5)';c.lineWidth=7;for(const y of [70,96,300,410]){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
  for(let i=0;i<22;i++){c.fillStyle=rand()<.3?'rgba(255,196,110,.85)':'rgba(140,225,255,.85)';c.fillRect(rand()*w|0,rand()*h|0,10+rand()*14,3);}
 },{repeat:[5,1]});
 const softDot=paint(64,64,(c,w)=>{const r=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,255,255,.42)');r.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=r;c.fillRect(0,0,w,w);});
 const shaftMap=paint(64,256,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
  c.globalCompositeOperation='destination-in';const s=c.createLinearGradient(0,0,w,0);s.addColorStop(0,'rgba(0,0,0,0)');s.addColorStop(.5,'rgba(0,0,0,1)');s.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=s;c.fillRect(0,0,w,h);
 });
 const padMap=paint(512,512,(c,w)=>{
  const m=w/2;c.fillStyle='#101927';c.beginPath();c.arc(m,m,m,0,7);c.fill();
  const r=c.createRadialGradient(m,m,20,m,m,m);r.addColorStop(0,'rgba(120,180,240,.22)');r.addColorStop(1,'rgba(10,16,26,0)');c.fillStyle=r;c.beginPath();c.arc(m,m,m,0,7);c.fill();
  c.strokeStyle='rgba(170,215,255,.5)';c.lineWidth=3;for(const k of [.96,.72,.4]){c.beginPath();c.arc(m,m,m*k,0,7);c.stroke();}
  c.lineWidth=2;c.strokeStyle='rgba(170,215,255,.3)';for(let a=0;a<12;a++){const x=Math.cos(a*Math.PI/6),y=Math.sin(a*Math.PI/6);c.beginPath();c.moveTo(m+x*m*.42,m+y*m*.42);c.lineTo(m+x*m*.7,m+y*m*.7);c.stroke();}
  // Hazard ticks round the rim.
  c.fillStyle='rgba(255,196,110,.75)';for(let a=0;a<48;a+=2){c.save();c.translate(m,m);c.rotate(a*Math.PI/24);c.fillRect(m*.8,-5,m*.13,10);c.restore();}
 });
 const dashMap=paint(512,512,(c,w)=>{
  const m=w/2;c.strokeStyle='#fff';c.lineWidth=7;c.setLineDash([34,22]);c.beginPath();c.arc(m,m,m*.9,0,7);c.stroke();
  c.setLineDash([6,30]);c.lineWidth=14;c.beginPath();c.arc(m,m,m*.74,0,7);c.stroke();
 });
 const ringMap=paint(256,256,(c,w)=>{
  const m=w/2,r=c.createRadialGradient(m,m,m*.62,m,m,m);r.addColorStop(0,'rgba(255,255,255,0)');r.addColorStop(.42,'rgba(255,255,255,.95)');r.addColorStop(.6,'rgba(255,255,255,.3)');r.addColorStop(1,'rgba(255,255,255,0)');
  c.fillStyle=r;c.fillRect(0,0,w,w);
 });
 const shadowMap=paint(128,128,(c,w)=>{const m=w/2,r=c.createRadialGradient(m,m,4,m,m,m);r.addColorStop(0,'rgba(0,0,0,.78)');r.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=r;c.fillRect(0,0,w,w);});
 const hazardMap=paint(256,64,(c,w,h)=>{c.fillStyle='#161a20';c.fillRect(0,0,w,h);c.fillStyle='#e9b055';for(let x=-h;x<w;x+=64){c.beginPath();c.moveTo(x,h);c.lineTo(x+32,h);c.lineTo(x+32+h,0);c.lineTo(x+h,0);c.fill();}},{repeat:[6,1]});

 const metal=new THREE.MeshLambertMaterial({color:0x26354a});
 const dark=new THREE.MeshLambertMaterial({color:0x141d2b});
 const bay=new THREE.Group();scene.add(bay);
 const W=9.5,H=16,Z0=24,Z1=-46;   // half width, height, near and far ends

 const floor=new THREE.Mesh(new THREE.PlaneGeometry(W*2,Z0-Z1),new THREE.MeshBasicMaterial({map:floorMap}));
 floor.rotation.x=-Math.PI/2;floor.position.set(0,0,(Z0+Z1)/2);bay.add(floor);
 const wallMat=new THREE.MeshLambertMaterial({map:wallMap});
 for(const side of [-1,1]){
  const wall=new THREE.Mesh(new THREE.PlaneGeometry(Z0-Z1,H),wallMat);
  wall.rotation.y=-side*Math.PI/2;wall.position.set(side*W,H/2,(Z0+Z1)/2);bay.add(wall);
 }
 const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(W*2,Z0-Z1),new THREE.MeshLambertMaterial({color:0x0b1320}));
 ceiling.rotation.x=Math.PI/2;ceiling.position.set(0,H,(Z0+Z1)/2);bay.add(ceiling);

 // Frames: pillars and beams repeated down the bay, and the wall round the door, in one instanced draw.
 const RIBS=8,ribZ=i=>10-i*8;
 const DOOR={w:15,h:13,y:7.4};
 const boxes=[];
 for(let i=0;i<RIBS;i++){
  const z=ribZ(i);
  boxes.push([-W+.55,H/2,z,1.1,H,1.5],[W-.55,H/2,z,1.1,H,1.5],[0,H-.55,z,W*2,1.1,1.5],[-W+2.2,H-2.1,z,3.4,.6,1.1,.75],[W-2.2,H-2.1,z,3.4,.6,1.1,-.75]);
 }
 const sideW=(W*2-DOOR.w)/2,topH=H-(DOOR.y+DOOR.h/2),sill=DOOR.y-DOOR.h/2;
 boxes.push([-W+sideW/2,H/2,Z1,sideW,H,1.6],[W-sideW/2,H/2,Z1,sideW,H,1.6],[0,H-topH/2,Z1,DOOR.w,topH,1.6],[0,sill/2,Z1,DOOR.w,sill,1.6]);
 const frames=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),metal,boxes.length);
 const m4=new THREE.Matrix4(),q4=new THREE.Quaternion(),v3=new THREE.Vector3(),s3=new THREE.Vector3(),e3=new THREE.Euler();
 boxes.forEach((b,i)=>{e3.set(0,0,b[6]||0);q4.setFromEuler(e3);m4.compose(v3.set(b[0],b[1],b[2]),q4,s3.set(b[3],b[4],b[5]));frames.setMatrixAt(i,m4);});
 bay.add(frames);
 // Hazard trim round the door.
 const trim=new THREE.Group();
 const trimMat=new THREE.MeshBasicMaterial({map:hazardMap});
 for(const [x,y,w,h] of [[0,DOOR.y+DOOR.h/2+.3,DOOR.w+1.2,.6],[0,sill-.3,DOOR.w+1.2,.6]]){const t=new THREE.Mesh(new THREE.PlaneGeometry(w,h),trimMat);t.position.set(x,y,Z1+.85);trim.add(t);}
 bay.add(trim);

 // Light strips on every pillar and bars overhead: instanced, with a colour per instance so a
 // slow wave can run down the bay.
 const stripCount=RIBS*2+RIBS;
 const strips=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false,fog:true}),stripCount);
 const halos=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:softDot,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.55,toneMapped:false}),stripCount);
 let n=0;
 for(let i=0;i<RIBS;i++){
  const z=ribZ(i);
  for(const side of [-1,1]){
   e3.set(0,-side*Math.PI/2,0);q4.setFromEuler(e3);
   m4.compose(v3.set(side*(W-1.14),5.2,z),q4,s3.set(.34,7.4,1));strips.setMatrixAt(n,m4);
   m4.compose(v3.set(side*(W-1.2),5.2,z),q4,s3.set(3.4,11,1));halos.setMatrixAt(n,m4);n++;
  }
  e3.set(Math.PI/2,0,0);q4.setFromEuler(e3);
  m4.compose(v3.set(0,H-1.14,z),q4,s3.set(9,.5,1));strips.setMatrixAt(n,m4);
  m4.compose(v3.set(0,H-1.2,z),q4,s3.set(15,4,1));halos.setMatrixAt(n,m4);n++;
 }
 const stripColor=new THREE.Color();
 for(let i=0;i<stripCount;i++){strips.setColorAt(i,stripColor.set(0xffffff));halos.setColorAt(i,stripColor);}
 bay.add(strips,halos);

 // Light shafts through the haze under three of the overhead bars.
 const shafts=[];
 const shaftMat=()=>new THREE.MeshBasicMaterial({map:shaftMap,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.16,color:0x9fd0ff,side:THREE.DoubleSide,fog:false});
 for(const i of [1,2,4]){const s=new THREE.Mesh(new THREE.PlaneGeometry(11,H-1.4),shaftMat());s.position.set(0,(H-1.4)/2+.2,ribZ(i));shafts.push(s);bay.add(s);}

 // ── Outside the door: stars, the stage's planet, slow traffic ──
 const space=new THREE.Group();scene.add(space);
 {
  const count=420,pos=new Float32Array(count*3),col=new Float32Array(count*3);
  for(let i=0;i<count;i++){
   pos.set([(rand()-.5)*190,-24+rand()*86,-150-rand()*40],i*3);
   const b=.35+rand()*.65,warm=rand();col.set([b*(.8+warm*.2),b*.9,b*(1-warm*.25)],i*3);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));
  space.add(new THREE.Points(g,new THREE.PointsMaterial({size:1.6,sizeAttenuation:false,vertexColors:true,fog:false,toneMapped:false})));
 }
 const planetMap=paint(512,256,(c,w,h)=>{
  c.fillStyle='#808080';c.fillRect(0,0,w,h);
  for(let i=0;i<260;i++){const v=90+rand()*120|0;c.fillStyle='rgba('+v+','+v+','+v+','+(.1+rand()*.25)+')';c.beginPath();c.ellipse(rand()*w,rand()*h,12+rand()*70,3+rand()*14,0,0,7);c.fill();}
  for(let y=0;y<h;y+=3){c.fillStyle='rgba(255,255,255,'+(rand()*.05)+')';c.fillRect(0,y,w,2);}
 },{srgb:false});
 planetMap.wrapS=THREE.RepeatWrapping;
 const planetUniforms={map:{value:planetMap},day:{value:new THREE.Color()},night:{value:new THREE.Color()},air:{value:new THREE.Color()},sun:{value:new THREE.Vector3(.78,.36,.5).normalize()},turn:{value:0}};
 const planet=new THREE.Mesh(new THREE.SphereGeometry(40,48,32),new THREE.ShaderMaterial({uniforms:planetUniforms,fog:false,
  vertexShader:'varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:`uniform sampler2D map;uniform vec3 day,night,air,sun;uniform float turn;varying vec2 vUv;varying vec3 vN,vV;
   void main(){vec3 n=normalize(vN);float t=texture2D(map,vec2(vUv.x+turn,vUv.y)).r;
    float lit=smoothstep(-.12,.5,dot(n,sun));float edge=pow(1.-max(dot(n,normalize(vV)),0.),2.6);
    vec3 c=mix(night,day*(.55+t*.9),lit)+air*edge*(.25+.75*lit);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`}));
 planet.position.set(10,-35,-178);space.add(planet);
 const traffic=[];
 for(let i=0;i<3;i++){
  const t=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:softDot,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false,color:i===1?0xffc27a:0x9fe6ff}));
  t.userData={y:6+i*5,speed:(i%2?-1:1)*(2.2+i*.9),phase:i*37,size:1.1+i*.5};t.scale.setScalar(t.userData.size);traffic.push(t);space.add(t);
 }

 // ── Banners either side of the door: the faction's hue and emblem ──
 const EMBLEM={concord:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4.2a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6Zm0 3.3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  dominion:'M12 1.5 21.5 8v8L12 22.5 2.5 16V8Zm0 3.7L6 9.3v5.4l6 4.1 6-4.1V9.3Zm0 2.6 3.4 5.4L12 16.9l-3.4-3.7Z',
  none:'M12 2 3 7v10l9 5 9-5V7Zm0 2.3 6.9 3.8L12 11.9 5.1 8.1Z'};
 function bannerTexture(id){
  return paint(128,320,(c,w,h)=>{
   c.fillStyle='#fff';c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,h-46);c.lineTo(w/2,h);c.lineTo(0,h-46);c.fill();
   c.fillStyle='rgba(0,0,0,.72)';c.beginPath();c.moveTo(8,8);c.lineTo(w-8,8);c.lineTo(w-8,h-52);c.lineTo(w/2,h-12);c.lineTo(8,h-52);c.fill();
   c.save();c.translate(w/2-42,70);c.scale(3.5,3.5);c.fillStyle='#fff';try{c.fill(new Path2D(EMBLEM[id]||EMBLEM.none),'evenodd');}catch{}c.restore();
   c.fillStyle='rgba(255,255,255,.55)';for(let y=190;y<250;y+=16)c.fillRect(26,y,w-52,5);
  });
 }
 const bannerMaps={concord:bannerTexture('concord'),dominion:bannerTexture('dominion'),none:bannerTexture('none')};
 const banners=[-1,1].map(side=>{
  const b=new THREE.Mesh(new THREE.PlaneGeometry(3,7.5),new THREE.MeshBasicMaterial({map:bannerMaps.none,transparent:true,color:NEUTRAL,fog:true,toneMapped:false,alphaTest:.05}));
  b.position.set(side*6.5,10.6,-30);b.userData={side,color:new THREE.Color(NEUTRAL),target:new THREE.Color(NEUTRAL),level:.75};bay.add(b);return b;
 });

 // ── Things that move: a gantry crane, a service drone, steam and dust ──
 const crane=new THREE.Group();
 const craneBeam=new THREE.Mesh(new THREE.BoxGeometry(W*2-2.4,.7,1.1),dark);craneBeam.position.y=11.6;
 const trolley=new THREE.Mesh(new THREE.BoxGeometry(2.2,1,1.6),metal);trolley.position.y=10.9;
 const arm=new THREE.Mesh(new THREE.BoxGeometry(.3,3.2,.3),dark);arm.position.y=-2;trolley.add(arm);
 const lamp=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.6),new THREE.MeshBasicMaterial({map:softDot,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,color:0xffc27a,toneMapped:false}));
 lamp.position.set(0,-3.7,.4);trolley.add(lamp);
 crane.add(craneBeam,trolley);bay.add(crane);
 const drone=new THREE.Group();
 drone.add(new THREE.Mesh(new THREE.BoxGeometry(1.1,.34,.8),metal));
 const droneLamp=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.5),new THREE.MeshBasicMaterial({map:softDot,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,color:0xff6170,toneMapped:false}));
 droneLamp.position.set(0,-.3,.5);drone.add(droneLamp);bay.add(drone);
 // Amber beacons by the door: a slow breath, never a strobe.
 const beacons=[-1,1].map(side=>{const b=new THREE.Mesh(new THREE.PlaneGeometry(3,3),new THREE.MeshBasicMaterial({map:softDot,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,color:0xffb347,toneMapped:false}));b.position.set(side*(DOOR.w/2+1.4),DOOR.y+DOOR.h/2+.2,Z1+1.2);bay.add(b);return b;});

 const DUST=170,dustPos=new Float32Array(DUST*3),dustVel=new Float32Array(DUST*3);
 for(let i=0;i<DUST;i++){dustPos.set([(rand()-.5)*26,rand()*11,10-rand()*40],i*3);dustVel.set([(rand()-.5)*.22,.04+rand()*.1,(rand()-.5)*.16],i*3);}
 const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));
 const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({map:softDot,size:.16,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false,color:0xbfe2ff}));
 dust.frustumCulled=false;bay.add(dust);
 const VENTS=[[-7.4,-3],[7.8,-9],[-8.6,-21]],PUFFS=VENTS.length*5;
 const steamPos=new Float32Array(PUFFS*3),steamCol=new Float32Array(PUFFS*3),steamAge=new Float32Array(PUFFS);
 for(let i=0;i<PUFFS;i++)steamAge[i]=i%5/5;
 const steamGeo=new THREE.BufferGeometry();steamGeo.setAttribute('position',new THREE.BufferAttribute(steamPos,3));steamGeo.setAttribute('color',new THREE.BufferAttribute(steamCol,3));
 const steam=new THREE.Points(steamGeo,new THREE.PointsMaterial({map:softDot,size:3.4,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,vertexColors:true,opacity:.5}));
 steam.frustumCulled=false;bay.add(steam);

 // ── The pad ──
 const pad=new THREE.Group();scene.add(pad);
 const padBase=new THREE.Mesh(new THREE.CylinderGeometry(5.5,5.9,.36,48,1,true),metal);padBase.position.y=.18;
 const padTop=new THREE.Mesh(new THREE.CircleGeometry(5.5,48),new THREE.MeshBasicMaterial({map:padMap}));padTop.rotation.x=-Math.PI/2;padTop.position.y=.365;
 const additive=(map,opacity)=>new THREE.MeshBasicMaterial({map,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity,toneMapped:false,fog:false});
 const padRing=new THREE.Mesh(new THREE.PlaneGeometry(13.4,13.4),additive(ringMap,.95));padRing.rotation.x=-Math.PI/2;padRing.position.y=.39;
 const padDash=new THREE.Mesh(new THREE.PlaneGeometry(10.4,10.4),additive(dashMap,.5));padDash.rotation.x=-Math.PI/2;padDash.position.y=.4;
 const padGlow=new THREE.Mesh(new THREE.PlaneGeometry(9,9),additive(softDot,.3));padGlow.rotation.x=-Math.PI/2;padGlow.position.y=.41;
 const cone=new THREE.Mesh(new THREE.CylinderGeometry(3.6,5,5.4,40,1,true),additive(shaftMap,.1));cone.material.side=THREE.DoubleSide;cone.rotation.x=Math.PI;cone.position.y=3.1;
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(9,9),new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,opacity:.8}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.375;
 pad.add(padBase,padTop,shadow,padGlow,padRing,padDash,cone);
 // The fabrication gate: three rings round the hover point that spin up while a roll turns.
 const gate=new THREE.Group();gate.position.y=HOVER;scene.add(gate);
 const gateMaterial=new THREE.MeshBasicMaterial({color:NEUTRAL,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:0,toneMapped:false,fog:false});
 const gateRings=[[5.7,.05],[6.3,.035],[5.1,.03]].map(([radius,tube],i)=>{const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,tube,6,80),gateMaterial);ring.rotation.set(Math.PI/2+i*.5,i*.9,0);gate.add(ring);return ring;});
 // The arrival: sparks from the hull, a ring across the deck, a shaft of light for the rarest.
 const SPARKS=180,sparkPos=new Float32Array(SPARKS*3),sparkVel=new Float32Array(SPARKS*3);
 const sparkGeo=new THREE.BufferGeometry();sparkGeo.setAttribute('position',new THREE.BufferAttribute(sparkPos,3));
 const sparks=new THREE.Points(sparkGeo,new THREE.PointsMaterial({map:softDot,size:.5,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,color:NEUTRAL,fog:false,toneMapped:false}));
 sparks.frustumCulled=false;scene.add(sparks);
 const shocks=[0,1].map(()=>{const s=new THREE.Mesh(new THREE.PlaneGeometry(13.4,13.4),additive(ringMap,0));s.rotation.x=-Math.PI/2;s.position.y=.43;scene.add(s);return s;});
 const pillar=new THREE.Mesh(new THREE.PlaneGeometry(5.5,H-1),additive(shaftMap,0));pillar.position.set(0,(H-1)/2+.4,0);scene.add(pillar);
 const rollFx=[gate,sparks,...shocks,pillar];
 // Drawn for the hub's first two frames (at no opacity) so their programs and buffers exist.
 let fxWarm=2;
 const tint=new THREE.Color(NEUTRAL),tintTarget=new THREE.Color(NEUTRAL);

 // ── The ship ──
 const rig=new THREE.Group(),yawNode=new THREE.Group(),tiltNode=new THREE.Group();
 rig.position.y=HOVER;rig.add(yawNode);yawNode.add(tiltNode);scene.add(rig);
 const shipMaterial=new THREE.MeshStandardMaterial({metalness:.55,roughness:.4,envMap:environment,envMapIntensity:.85,alphaTest:.5,alphaToCoverage:true,vertexColors:true,side:THREE.DoubleSide,emissive:0x000000});
 const shipMesh=new THREE.Mesh(new THREE.BufferGeometry(),shipMaterial);shipMesh.visible=false;tiltNode.add(shipMesh);
 // ── The roll's stage dressing. All of it is built here, when the hub opens: a roll creates no
 // program, texture or buffer (hub-scene's stats and the roll capture count them). ──
 // A stand-in map and a stand-in hull: with them the ship's and the hologram's programs are
 // compiled on the hub's first frame, in the form a real hull uses.
 const blank=paint(2,2,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);});
 shipMaterial.map=blank;
 const stub=new THREE.PlaneGeometry(1,1);stub.setAttribute('color',new THREE.BufferAttribute(new Float32Array(12).fill(1),3));
 // The hologram over the pad while the reel turns: the hull under the reel's mark, as light.
 const holoMaterial=new THREE.MeshBasicMaterial({map:blank,color:NEUTRAL,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,alphaTest:.12,side:THREE.DoubleSide,opacity:.5,toneMapped:false,fog:false});
 const holoMesh=new THREE.Mesh(stub,holoMaterial);holoMesh.visible=false;tiltNode.add(holoMesh);
 // Each hull's geometry is drawn once, out of sight inside the pad, the frame after it is built.
 const warmShip=new THREE.Mesh(stub,shipMaterial),warmHolo=new THREE.Mesh(stub,holoMaterial);
 for(const m of [warmShip,warmHolo]){m.frustumCulled=false;m.scale.setScalar(.001);m.position.set(0,.12,0);scene.add(m);}
 const warmQueue=[stub];
 const flame=paint(64,128,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
  c.globalCompositeOperation='destination-in';const s=c.createRadialGradient(w/2,0,2,w/2,h*.3,w*.5);s.addColorStop(0,'rgba(0,0,0,1)');s.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=s;c.fillRect(0,0,w,h);});
 const engines=[-1,1].map(()=>{
  const g=new THREE.Group();
  const plume=new THREE.Mesh(new THREE.PlaneGeometry(1,1).translate(0,-.5,0),additive(flame,.9));
  const glow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),additive(softDot,.85));
  g.add(plume,glow);g.userData={plume,glow};g.visible=false;tiltNode.add(g);return g;
 });
 const navLights=[0xff6170,0x8cf07a,0xffffff].map(color=>{const l=new THREE.Mesh(new THREE.PlaneGeometry(1,1),additive(softDot,1));l.material.color.set(color);l.visible=false;tiltNode.add(l);return l;});

 const records=new Map();
 const path=source=>{try{return new URL(source,location.href).pathname;}catch{return String(source||'');}};
 function record(source){
  const id=path(source);
  let r=records.get(id);
  // A picture that failed to load (a dropped request, a slow first decode) is asked for again,
  // twice at most: before this, one failure left the pad empty until the page was reloaded.
  const again=!!r?.failed&&r.tries<3&&performance.now()-r.failedAt>1500;
  if(!again&&(r||!id))return r||{ready:false,failed:true};
  r={ready:false,failed:false,tries:(r?.tries||0)+1,failedAt:0,geometry:null,texture:null,width:1,height:1,body:[SPAN,SPAN],engine:{x:.17,y:-.5}};
  records.set(id,r);
  loadShipImage(new Image(),source,9000).then(image=>{
   const top=Math.min(1024,renderer.capabilities.maxTextureSize),k=Math.min(1,top/Math.max(image.naturalWidth,image.naturalHeight));
   const surface=document.createElement('canvas');surface.width=Math.max(2,Math.round(image.naturalWidth*k));surface.height=Math.max(2,Math.round(image.naturalHeight*k));
   const c=surface.getContext('2d');c.drawImage(image,0,0,surface.width,surface.height);
   if(/\.jpe?g$/i.test(id))clearBackdrop(c,surface.width,surface.height);
   const N=128,probe=document.createElement('canvas');probe.width=probe.height=N;
   const p=probe.getContext('2d',{willReadFrequently:true});p.drawImage(surface,0,0,N,N);
   const data=sculptHull(p.getImageData(0,0,N,N).data,N,72);
   if(!data.filled)throw Error('Empty hull');
   const g=new THREE.BufferGeometry();
   g.setAttribute('position',new THREE.BufferAttribute(data.position,3));
   g.setAttribute('uv',new THREE.BufferAttribute(data.uv,2));
   // The keel is the same paint in shadow.
   const shade=new Float32Array(data.side.length*3);
   for(let i=0;i<data.side.length;i++){const v=data.side[i]>.5?1:.34;shade[i*3]=shade[i*3+1]=shade[i*3+2]=v;}
   g.setAttribute('color',new THREE.BufferAttribute(shade,3));
   g.setIndex(new THREE.BufferAttribute(data.index,1));g.computeVertexNormals();g.computeBoundingSphere();
   const t=new THREE.CanvasTexture(surface);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
   const aspect=Math.max(.2,Math.min(5,image.naturalWidth/image.naturalHeight)),b=data.bounds,bw=Math.max(.05,b.u1-b.u0),bh=Math.max(.05,b.v1-b.v0);
   const s=Math.min(SPAN/(bw*aspect),LENGTH/bh);
   Object.assign(r,{ready:true,geometry:g,texture:t,width:aspect*s,height:s,body:[bw*aspect*s,bh*s],engine:data.engine});
   // Uploaded now, not at the first frame that shows it: the picture here, the mesh on the next frame.
   try{renderer.initTexture(t);}catch{}
   warmQueue.push(g);
   if(wanted===id)mount();
   wake();
  }).catch(()=>{r.failed=true;r.failedAt=performance.now();});
  return r;
 }
 let wanted='',mounted='',shipColor='',arrivedAt=-1e9,arriveLong=false,rolling=false;
 // Roll state: the gate's level, the hologram, the lock colour, the arrival's clock and tier.
 let gateLevel=0,holoOn=false,lockOn=false,revealAt=-1e9,revealTier=0,sparkCount=0,camPull=0;
 const holoColor=new THREE.Color(NEUTRAL),lockColor=new THREE.Color(NEUTRAL);
 function mount(){
  const r=records.get(wanted);
  if(!r?.ready)return;
  if(mounted!==wanted){
   mounted=wanted;
   shipMesh.geometry=r.geometry;shipMaterial.map=r.texture;shipMaterial.needsUpdate=true;
   shipMesh.scale.set(r.width,r.height,r.body[0]*.11);
   const [bw,bh]=r.body;
   engines.forEach((e,i)=>e.position.set((i?1:-1)*r.engine.x*bw,r.engine.y*bh,.02*bw));
   navLights[0].position.set(-bw*.47,-bh*.08,.04*bw);navLights[1].position.set(bw*.47,-bh*.08,.04*bw);navLights[2].position.set(0,-bh*.46,.07*bw);
   arrivedAt=clock;arriveLong=rolling;
   fit();
  }
  shipMesh.visible=true;
 }
 function setShip(source,color){
  shipColor=color||'';
  tintTarget.set(RARITY[shipColor]??NEUTRAL);
  const id=source?path(source):'';
  if(id===wanted){wake();return;}
  wanted=id;
  if(!id){mounted='';shipMesh.visible=false;wake();return;}
  if(record(source).ready)mount();
  wake();
 }

 // ── The pilot: a figure at human scale beside the pad, in the chosen pilot's colours ──
 const pilot=new THREE.Group();pilot.position.set(-3.4,0,5.2);pilot.rotation.y=.35;scene.add(pilot);
 const suit=new THREE.MeshLambertMaterial({color:0xd6d9d3}),trimColor=new THREE.MeshLambertMaterial({color:0x986d48}),visor=new THREE.MeshBasicMaterial({color:0x51ffff,toneMapped:false});
 const part=(geometry,material,x,y,z,parent=pilot)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;};
 const torso=new THREE.Group();pilot.add(torso);
 for(const side of [-1,1]){part(new THREE.CapsuleGeometry(.11,.62,3,8),suit,side*.13,.46,0);part(new THREE.BoxGeometry(.2,.1,.3),trimColor,side*.13,.05,.04);}
 part(new THREE.CapsuleGeometry(.21,.36,4,10),suit,0,1.2,0,torso);
 part(new THREE.BoxGeometry(.36,.3,.18),trimColor,0,1.28,.14,torso);
 part(new THREE.BoxGeometry(.42,.09,.3),trimColor,0,.9,0,torso);
 part(new THREE.SphereGeometry(.15,14,10),suit,0,1.67,0,torso);
 part(new THREE.SphereGeometry(.118,12,8,0,Math.PI*2,0,Math.PI*.6).rotateX(Math.PI*.42),visor,0,1.67,.052,torso);
 const arms=[-1,1].map(side=>{
  const shoulder=new THREE.Group();shoulder.position.set(side*.31,1.4,0);torso.add(shoulder);
  part(new THREE.CapsuleGeometry(.075,.5,3,8),suit,0,-.3,0,shoulder);part(new THREE.SphereGeometry(.1,10,8),trimColor,0,0,0,shoulder);
  shoulder.rotation.z=side*.12;return shoulder;
 });
 function setPilot(p){
  if(!p?.swatch)return;
  suit.color.set(p.swatch[0]);trimColor.color.set(p.swatch[1]);visor.color.set(p.swatch[2]);
  const heavy=p.loadout==='warden';
  pilot.scale.set(heavy?1.16:1,heavy?1.03:1,heavy?1.16:1);
  wake();
 }

 // ── Camera and framing ──
 // frame: where the stage sits on the page (CSS pixels). The ship is centred in it and sized to it.
 let cssW=0,cssH=0,ratio=1,frame=null,dirty=true,snap=true;
 let view='hub';
 const look={x:0,y:HOVER-.2,z:0,d:26,h:8.5},lookTo={...look};
 // Where the look-at point sits on the page. It eases like the camera does, so the ship glides
 // from the roll's stage to its place in the hub instead of jumping there; a resize snaps.
 const centre={x:0,y:0,set:false},centreTo={x:0,y:0};
 function aim(){camera.setViewOffset(cssW,cssH,cssW/2-centre.x,cssH/2-centre.y,cssW,cssH);camera.updateProjectionMatrix();}
 function fit(){
  if(!cssW||!cssH)return;
  const portrait=cssH>=cssW,f=frame||{left:0,top:cssH*.08,width:cssW,height:cssH*.55};
  camera.fov=portrait?50:36;
  const tan=Math.tan(camera.fov*Math.PI/360),r=records.get(mounted)||{body:[SPAN,SPAN]};
  if(view==='pilot'){Object.assign(lookTo,{x:pilot.position.x+.35,y:1.05,z:pilot.position.z,d:Math.max(3.6,2.5*cssH/Math.max(120,f.height)),h:1.5});}
  else if(view==='faction'){Object.assign(lookTo,{x:0,y:7.2,z:-30,d:Math.min(52,Math.max(30,25*cssH/(2*tan*Math.max(120,f.width)))),h:6.5});}
  else{
   // Wide enough for the ship to fill its share of the width, never taller than the stage allows.
   const [bw,bh]=r.body,tall=bh*Math.sin(TILT)+2.4;
   const px=Math.min(f.width*(portrait?.6:.62),f.height*.84*bw/tall);
   Object.assign(lookTo,{x:0,y:HOVER-.2,z:0,d:Math.min(34,Math.max(9,cssH*bw/(2*tan*Math.max(40,px)))),h:8.5});
  }
  centreTo.x=f.left+f.width/2;centreTo.y=f.top+f.height*(view==='hub'?.5:.52);
  if(!centre.set||snap){centre.x=centreTo.x;centre.y=centreTo.y;centre.set=true;snap=false;}
  camera.aspect=cssW/cssH;
  aim();
  dirty=true;
 }
 const TIERS={ultra:{cap:2.5,pixels:8294400,dust:1,layers:3},high:{cap:2,pixels:COARSE?2600000:5000000,dust:1,layers:3},auto:{cap:2,pixels:2600000,dust:1,layers:3},
  balanced:{cap:1.5,pixels:1900000,dust:.55,layers:2},saver:{cap:1,pixels:800000,dust:.25,layers:0}};
 let quality='auto',shed=0;
 const tier=()=>TIERS[quality]||TIERS.auto;
 // lean: the debrief drops a transparent layer and half the dust while its counters run.
 let lean=false;
 function applyLayers(){
  const t=tier(),layers=Math.max(0,t.layers-shed-(lean?1:0));
  shafts.forEach((s,i)=>{s.visible=i<layers;});
  cone.visible=layers>0;steam.visible=layers>1;halos.visible=layers>0;
  dustGeo.setDrawRange(0,Math.round(DUST*t.dust*(shed||lean?.5:1)));
 }
 function applyTier(){applyLayers();cssW=0;resize();}
 function resize(){
  const w=window.innerWidth,h=window.innerHeight;
  const t=tier(),next=Math.max(1,Math.min(window.devicePixelRatio||1,t.cap,Math.sqrt(t.pixels/Math.max(1,w*h))))*(shed>1?.8:1);
  if(w===cssW&&h===cssH&&next===ratio)return;
  cssW=w;cssH=h;ratio=next;snap=true;
  renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
  fit();
 }
 function setFrame(rect){
  if(rect&&rect.width>8&&rect.height>8)frame={left:rect.left,top:rect.top,width:rect.width,height:rect.height};
  fit();wake();
 }

 // ── State driven from the page ──
 let yaw=0,yawTarget=0,dragShift=0,launchAt=0,clock=0,last=0,loop=0,lightLevel=1,lightTarget=1,factionId=null,compare=false;
 const hue=new THREE.Color(NEUTRAL),hueTarget=new THREE.Color(NEUTRAL),scratch=new THREE.Color();
 function setFaction(id,{choosing=false}={}){
  factionId=FACTION[id]?id:null;compare=choosing;
  hueTarget.set(factionId?FACTION[factionId]:NEUTRAL);
  banners.forEach(b=>{
   const own=choosing?(b.userData.side<0?'concord':'dominion'):factionId;
   b.material.map=bannerMaps[own||'none'];b.material.needsUpdate=true;
   b.userData.target.set(own?FACTION[own]:NEUTRAL);
   b.userData.level=choosing?(own===factionId?1.25:.5):.9;
  });
  wake();
 }
 function setStage(stage){
  const p=PLANETS[Math.floor((Math.max(1,Number(stage)||1)-1)/4)%PLANETS.length];
  planetUniforms.day.value.set(p[0]);planetUniforms.night.value.set(p[1]);planetUniforms.air.value.set(p[2]);wake();
 }

 // The debrief (the flight report) is laid over the same bay, so the scene keeps running under it.
 let debrief=null;
 const report=document.getElementById('flightReport');
 const visible=()=>!document.hidden&&!document.body.matches('.playing,.planet-active,.spectating')&&
  (!!document.getElementById('startScreen')?.getClientRects().length||!!debrief&&!!report?.getClientRects().length);
 // The bay leaves the screen the moment play starts, whether or not a frame is due: with motion
 // reduced the loop only runs on demand, and a canvas left up would cover the flight.
 new MutationObserver(()=>{
  if(visible()){if(canvas.style.display!=='block')wake();return;}
  if(canvas.style.display!=='none'){canvas.style.display='none';document.body.classList.remove('hub-3d');last=0;}
 }).observe(document.body,{attributes:true,attributeFilter:['class']});
 let samples=0,slow=0,warm=0;
 function frameStep(now){
  loop=0;
  if(!visible()){canvas.style.display='none';document.body.classList.remove('hub-3d');last=0;return;}
  if(canvas.style.display!=='block'){canvas.style.display='block';document.body.classList.add('hub-3d');cssW=0;}
  resize();
  const still=calm();
  // Battery saver draws every other frame; reduced motion draws only when something changed.
  if(!still&&quality==='saver'&&now-last<30){loop=requestAnimationFrame(frameStep);return;}
  const dt=last?Math.min(.1,(now-last)/1000):1/60;last=now;
  if(!still)clock+=dt;
  // Auto sheds transparent layers first, then resolution, and never steps back up.
  if(!still&&quality==='auto'&&shed<2){
   if(warm<45)warm++;
   else{samples++;if(dt>1/42)slow++;
    if(samples>=120){if(slow>36){shed++;applyTier();}samples=slow=0;}}
  }
  const ease=k=>Math.min(1,dt*k);
  for(const k of ['x','y','z','d','h'])look[k]+=(lookTo[k]-look[k])*(still?1:ease(3.2));
  const breathe=still?0:1;
  if(Math.abs(centreTo.x-centre.x)+Math.abs(centreTo.y-centre.y)>.25){
   const k=still?1:ease(4.5);centre.x+=(centreTo.x-centre.x)*k;centre.y+=(centreTo.y-centre.y)*k;aim();
  }
  // The roll: the camera eases back while the gate turns, then pushes in on the arrival. A rarer
  // hull gets a deeper push and a slow sweep to one side.
  const sinceReveal=clock-revealAt,rollTier=revealTier;
  camPull+=((rolling?.1:0)-camPull)*(still?1:ease(2.6));
  const pushSpan=1.1+rollTier*.22,pushK=still||!rollTier?1:Math.min(1,sinceReveal/pushSpan),pushArc=Math.sin(Math.PI*pushK);
  const reach=look.d*(1+camPull-pushArc*(.03+.022*rollTier)),sweep=pushArc*Math.max(0,rollTier-2)*.55;
  camera.position.set(look.x+Math.sin(clock*.23)*.28*breathe+dragShift+sweep,look.h+Math.sin(clock*.31)*.14*breathe+camPull*4,look.z+reach);
  camera.lookAt(look.x,look.y,look.z);
  dragShift+=(0-dragShift)*ease(1.4);

  // Bay lights: a slow wave down the pillars, in the faction's hue; they drop while a roll spins up.
  lightLevel+=(lightTarget-lightLevel)*(still?1:ease(4));
  hue.lerp(hueTarget,still?1:ease(2.5));
  let k=0;
  for(let i=0;i<RIBS;i++){
   const wave=still?.85:.72+.28*Math.sin(clock*1.1-i*.8);
   scratch.copy(hue).lerp(WHITE,.38).multiplyScalar(wave*lightLevel*1.5);
   strips.setColorAt(k,scratch);halos.setColorAt(k++,scratch);strips.setColorAt(k,scratch);halos.setColorAt(k++,scratch);
   scratch.set(0xcfe6ff).multiplyScalar((.8+.2*wave)*lightLevel*1.35);
   strips.setColorAt(k,scratch);halos.setColorAt(k++,scratch);
  }
  strips.instanceColor.needsUpdate=true;halos.instanceColor.needsUpdate=true;
  shafts.forEach((s,i)=>{s.material.opacity=(.13+.05*Math.sin(clock*.4+i*2))*lightLevel;s.rotation.y=Math.atan2(camera.position.x-s.position.x,camera.position.z-s.position.z);});
  key.intensity=1.5*(.35+.65*lightLevel);floor.material.color.setScalar(.5+.5*lightLevel);

  // Pad: the ring carries the rarity colour. While a roll spins up it climbs through the tiers.
  if(lockOn)tint.lerp(lockColor,still?1:ease(9));
  else if(rolling&&!shipMesh.visible&&!still){
   const step=clock*1.6,a=CYCLE[Math.floor(step)%CYCLE.length],b=CYCLE[(Math.floor(step)+1)%CYCLE.length];
   tint.set(a).lerp(scratch.set(b),step%1);
  }else tint.lerp(debrief?debrief.color:tintTarget,still?1:ease(4));
  const sinceArrival=clock-arrivedAt,arrival=still?1:Math.min(1,sinceArrival/(arriveLong?1.1:.45));
  const burst=still?0:Math.exp(-(((sinceArrival-(arriveLong?.55:.2))/.22)**2));
  padRing.material.color.copy(tint);padDash.material.color.copy(tint);padGlow.material.color.copy(tint);cone.material.color.copy(tint);
  padRing.material.opacity=Math.min(1,.78+.14*Math.sin(clock*2.2)+burst*.4);
  padRing.scale.setScalar(1+burst*.12);
  padGlow.material.opacity=.26+.08*Math.sin(clock*1.7)+burst*.3;
  padDash.rotation.z=clock*.22;
  padLight.color.copy(tint);padLight.intensity=60+burst*90;
  cone.material.opacity=shipMesh.visible?.085+burst*.1:rolling?.2:.05;
  // The lock: the ring beats faster and brighter while it holds the result's colour.
  if(lockOn&&!still){const beat=.5+.5*Math.sin(clock*17);padRing.material.opacity=Math.min(1,.8+.2*beat);padRing.scale.setScalar(1+.035*beat);padLight.intensity=90+60*beat;}

  // The gate, the hologram and the arrival.
  gateLevel+=((rolling&&!still?1:0)-gateLevel)*(still?1:ease(rolling?3.2:6));
  const warming=fxWarm>0;if(warming)fxWarm--;
  gate.visible=warming||gateLevel>.01;
  if(gate.visible){
   gate.scale.setScalar(.55+.45*gateLevel);gateMaterial.opacity=warming?0:gateLevel*.85;gateMaterial.color.copy(tint).lerp(WHITE,.25);
   const spin=clock*(1.4+2.6*gateLevel);
   gateRings[0].rotation.z=spin;gateRings[1].rotation.set(Math.PI/2+.5+Math.sin(clock*.7)*.25,.9+spin*.6,0);gateRings[2].rotation.set(Math.PI/2+1+Math.cos(clock*.9)*.3,1.8-spin*.8,0);
  }
  holoMesh.visible=holoOn&&rolling&&!still&&!shipMesh.visible;
  if(holoMesh.visible){holoMaterial.color.copy(holoColor);holoMaterial.opacity=.5+.14*Math.sin(clock*38)+.1*Math.sin(clock*7.3);}
  const sparkSpan=1+rollTier*.16,sparkK=sinceReveal/sparkSpan;
  sparks.visible=warming||(!still&&sparkCount>0&&sparkK<1);
  if(sparks.visible&&!warming){
   for(let i=0;i<sparkCount;i++){
    const j=i*3;sparkVel[j+1]-=3.2*dt;
    for(let a=0;a<3;a++){sparkVel[j+a]*=1-1.5*dt;sparkPos[j+a]+=sparkVel[j+a]*dt;}
   }
   sparkGeo.attributes.position.needsUpdate=true;
   sparks.material.color.copy(tint).lerp(WHITE,.35);sparks.material.opacity=(1-sparkK)*(1-sparkK);
  }
  shocks.forEach((s,i)=>{
   const k=(sinceReveal-i*.28)/(.7+rollTier*.08),on=!still&&rollTier>0&&k>0&&k<1&&(i===0||rollTier>=4);
   s.visible=warming||on;
   if(on){s.scale.setScalar(.5+k*(1.3+rollTier*.3));s.material.color.copy(tint);s.material.opacity=(1-k)*(1-k)*.9;}
  });
  const beam=!still&&rollTier>=4?Math.max(0,1-sinceReveal/(1.5+.5*(rollTier-4)))*Math.min(1,sinceReveal/.12):0;
  pillar.visible=warming||beam>0;
  if(beam>0){pillar.material.color.copy(tint);pillar.material.opacity=beam*(rollTier>4?.5:.34);pillar.rotation.y=Math.atan2(camera.position.x,camera.position.z);pillar.scale.x=.7+.3*beam;}
  // A capped lift of the exposure on the arrival: under a quarter of a second, never a white frame.
  const flash=still||!rollTier?0:Math.exp(-(((sinceReveal-.08)/.1)**2));
  renderer.toneMappingExposure=1.12+flash*(.1+.05*rollTier);
  // One hull's mesh a frame goes to the GPU from the queue the catalogue fills (prepare).
  const queued=warmQueue.shift();
  warmShip.visible=warmHolo.visible=!!queued;
  if(queued)warmShip.geometry=warmHolo.geometry=queued;

  // Ship: a slow presentation turn, the player's drag on top, a breath of hover.
  const launch=launchAt?Math.min(1,(clock-launchAt)/1.05):0,go=launch*launch;
  const wreck=!!debrief?.wreck,turn=still||wreck?0:Math.sin(clock*.33)*.34;
  yaw+=(yawTarget-yaw)*(still?1:ease(7));
  yawNode.rotation.y=(yaw+turn)*(1-go);
  tiltNode.rotation.x=-Math.PI/2+TILT*(1-go)+.08*go+(still?0:Math.sin(clock*.8)*.03*(1-go));
  tiltNode.rotation.z=wreck?.16:still?0:Math.sin(clock*.52)*.035*(1-go);
  const ease3=1-Math.pow(1-arrival,3);
  rig.position.set(0,HOVER-(wreck?.9:0)+(still||wreck?0:Math.sin(clock*1.3)*.09)+(1-ease3)*1.6+go*2.2,-go*go*150);
  rig.scale.setScalar(.72+.28*ease3);
  shipMesh.visible=shipMesh.visible&&launch<1;
  shipMaterial.emissive.copy(tint).multiplyScalar((1-ease3)*1.4+burst*.5+(wreck?.05:0));
  shipMaterial.color.setScalar(wreck?.3:1);
  shadow.material.opacity=shipMesh.visible?.78*ease3*(1-go):0;
  const r=records.get(mounted),bw=r?r.body[0]:SPAN;
  engines.forEach((e,i)=>{
   e.visible=warming||shipMesh.visible&&!wreck;
   const flick=still?1:.86+.14*Math.sin(clock*41+i*2.1),power=(.55+go*5)*ease3;
   e.userData.plume.scale.set(bw*.13*flick,bw*.42*power*flick,1);
   e.userData.glow.scale.setScalar(bw*.2*flick*(1+go));
   scratch.copy(tint).lerp(WHITE,.45);e.userData.plume.material.color.copy(scratch);e.userData.glow.material.color.copy(scratch);
  });
  navLights.forEach((l,i)=>{
   l.visible=warming||shipMesh.visible&&launch<.5&&!wreck;
   const beat=still?.7:i<2?(Math.sin(clock*2.1+i*Math.PI)>.2?1:.25):(clock%1.6<.09?1:.12);
   l.scale.setScalar(bw*.05*(.6+.6*beat));l.material.opacity=beat;
  });

  // Life in the bay.
  crane.position.z=-22+(still?0:Math.sin(clock*.11)*13);trolley.position.x=still?5:Math.sin(clock*.17+1)*9.5;
  craneLight.position.set(trolley.position.x,7.6,crane.position.z);craneLight.intensity=70*lightLevel;
  const lap=(clock*.058)%1;
  drone.visible=!still;drone.position.set(-19+lap*38,7.4+Math.sin(clock*.9)*.5,-11-lap*6);
  droneLamp.material.opacity=clock%1.2<.12?1:.18;
  beacons.forEach((b,i)=>{b.material.opacity=still?.45:.35+.3*Math.sin(clock*1.3+i*Math.PI);});
  banners.forEach(b=>{b.userData.color.lerp(b.userData.target,still?1:ease(3));b.material.color.copy(b.userData.color).multiplyScalar(b.userData.level*(.6+.4*lightLevel));b.rotation.z=still?0:Math.sin(clock*.5+b.userData.side)*.012;});
  planetUniforms.turn.value=clock*.0016;
  traffic.forEach(t=>{const u=t.userData,x=((clock*u.speed+u.phase)%60+60)%60-30;t.position.set(x,u.y+Math.sin(clock*.2+u.phase)*.4,-150);});
  if(!still){
   const count=dustGeo.drawRange.count;
   for(let i=0;i<count;i++){
    const j=i*3;dustPos[j]+=dustVel[j]*dt;dustPos[j+1]+=dustVel[j+1]*dt;dustPos[j+2]+=dustVel[j+2]*dt;
    if(dustPos[j+1]>11.5){dustPos[j+1]=0;dustPos[j]=(Math.sin(i*12.9898+clock)*.5)*26;}
   }
   dustGeo.attributes.position.needsUpdate=true;
   if(steam.visible){
    for(let i=0;i<PUFFS;i++){
     steamAge[i]=(steamAge[i]+dt*.16)%1;
     const a=steamAge[i],v=VENTS[i%VENTS.length],j=i*3,fade=Math.sin(Math.PI*a)*.16*lightLevel;
     steamPos[j]=v[0]+Math.sin(a*5+i)*.5*a;steamPos[j+1]=.3+a*5.2;steamPos[j+2]=v[1]+Math.cos(a*4+i)*.4*a;
     steamCol[j]=fade*.8;steamCol[j+1]=fade*.92;steamCol[j+2]=fade;
    }
    steamGeo.attributes.position.needsUpdate=true;steamGeo.attributes.color.needsUpdate=true;
   }
   // The pilot breathes, and now and then raises a hand.
   const beat=(clock%11)/11,wave=beat>.78?Math.sin((beat-.78)/.22*Math.PI):0;
   torso.position.y=Math.sin(clock*1.5)*.008;torso.rotation.y=Math.sin(clock*.4)*.08;
   arms[1].rotation.z=.12+wave*2.3;arms[1].rotation.x=-wave*.3+Math.sin(clock*9)*.1*wave;
  }
  renderer.render(scene,camera);
  dirty=warmQueue.length>0||fxWarm>0;
  if(launch>=1&&launchAt){launchAt=0;wanted=mounted='';shipMesh.visible=false;}
  // With motion reduced a frame is drawn on demand; the warm-up frames above are asked for here.
  if(!still||dirty)loop=requestAnimationFrame(frameStep);
 }
 const WHITE=new THREE.Color(0xffffff),CYCLE=[RARITY.red,RARITY.green,RARITY.blue,RARITY.orange,RARITY.purple];
 function wake(){dirty=true;if(!loop&&visible())loop=requestAnimationFrame(frameStep);}

 new MutationObserver(wake).observe(document.body,{attributes:true,attributeFilter:['class']});
 const hangar=document.getElementById('startScreen');
 if(hangar)new MutationObserver(wake).observe(hangar,{attributes:true,attributeFilter:['style','hidden']});
 if(report)new MutationObserver(wake).observe(report,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',()=>{last=0;wake();});
 addEventListener('resize',wake);addEventListener('orientationchange',wake);addEventListener('pageshow',wake);
 reducedQuery.addEventListener?.('change',wake);
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();api.active=false;canvas.style.display='none';document.body.classList.remove('hub-3d');});
 // Reduced motion draws on demand, so anything the page changes asks for one more frame.
 setInterval(()=>{if(calm()&&dirty)wake();},400);

 const api={active:true,
  shown(source){const r=record(source);return !!r.ready;},
  failed(source){return !!record(source).failed;},
  // The reveal used to borrow the flight renderer for a large hull and then drop it. Here the
  // revealed ship is the one standing on the pad, so there is nothing to hand back.
  showcase:noop,
  spin(turn){yawTarget+=turn;dragShift=Math.max(-.8,Math.min(.8,dragShift-turn*.5));wake();},
  launch(){if(shipMesh.visible&&!calm()){launchAt=clock||1e-6;}wake();},
  setShip,setFrame,setFaction,setPilot,setStage,
  setView(next){view=next==='pilot'||next==='faction'?next:'hub';fit();wake();},
  setQuality(mode){quality=TIERS[mode]?mode:'auto';shed=0;samples=slow=warm=0;applyTier();wake();},
  setCalm(value){calmOverride=value===true?true:value===false?false:null;last=0;wake();},
  // The flight report borrows the bay: the pad takes the outcome's colour, a lost hull sits dark
  // on it, and the ship that flew arrives again. null hands the bay back to the hub.
  setDebrief(next){
   const was=!!debrief;
   debrief=next?{color:new THREE.Color(OUTCOME[next.tone]??OUTCOME.neutral),wreck:!!next.wreck}:null;
   lean=!!next?.lean;applyLayers();
   if(debrief&&!was){
    // A launch that never finished playing must not fly the ship off this screen.
    launchAt=0;
    if(wanted&&records.get(wanted)?.ready){if(mounted===wanted){shipMesh.visible=true;arrivedAt=clock;arriveLong=true;}else mount();}
   }
   last=0;wake();
  },
  rollBegin(){rolling=true;lockOn=holoOn=false;revealTier=0;lightTarget=.38;wake();},
  rollEnd(){rolling=lockOn=holoOn=false;lightTarget=1;wake();},
  // The hull under the reel's mark, as a hologram over the pad. Shown only once that hull is built.
  rollShow(source,color){
   const r=records.get(path(source));
   holoOn=!!r?.ready;
   if(holoOn){holoMesh.geometry=r.geometry;holoMaterial.map=r.texture;holoMesh.scale.set(r.width,r.height,r.body[0]*.11);holoColor.set(RARITY[color]??NEUTRAL);}
  },
  // The reel has landed: the pad's ring stops climbing and holds the result's colour.
  rollLock(color){lockOn=true;lockColor.set(RARITY[color]??NEUTRAL);wake();},
  // The hull is on the pad (setShip): light, sparks and the camera's push, scaled by the tier (1 to 5).
  rollReveal(level){
   rolling=lockOn=holoOn=false;lightTarget=1;
   revealTier=Math.max(1,Math.min(5,Math.round(level)||1));revealAt=clock;
   if(mounted===wanted&&shipMesh.visible){arrivedAt=clock;arriveLong=true;}
   sparkCount=[40,64,96,136,SPARKS][revealTier-1];
   for(let i=0;i<sparkCount;i++){
    const a=rand()*Math.PI*2,up=rand()*1.6-.5,speed=(2.6+rand()*4.4)*(1+revealTier*.16),j=i*3;
    sparkPos[j]=Math.cos(a)*1.4;sparkPos[j+1]=HOVER+up*.6;sparkPos[j+2]=Math.sin(a)*1.4;
    sparkVel[j]=Math.cos(a)*speed;sparkVel[j+1]=(up+.6)*speed*.55;sparkVel[j+2]=Math.sin(a)*speed;
   }
   wake();
  },
  // Every hull the hangar can show, built and uploaded one at a time while the hub idles.
  prepare(sources){
   const list=[...new Set((sources||[]).filter(Boolean))];
   let i=0;
   const next=()=>{if(i>=list.length)return;record(list[i++]);setTimeout(next,90);};
   setTimeout(next,400);
  },
  stats(){const i=renderer.info;return {calls:i.render.calls,triangles:i.render.triangles,textures:i.memory.textures,geometries:i.memory.geometries,programs:i.programs?.length??0,ratio,width:cssW,height:cssH,quality,shed,built:[...records.values()].filter(r=>r.ready).length,warming:warmQueue.length};}
 };
 // Nothing in the bay is culled: the scene is small, and an object that first entered the view when
 // the camera moved for a roll or a step would get its buffers made on that frame.
 scene.traverse(node=>{node.frustumCulled=false;});
 setStage(1);
 applyTier();
 wake();
 return api;
}
