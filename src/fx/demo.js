// Stand-alone demo of the effect kit's WebGL back end (fx-demo.html).
// It is not part of the game: the flight's field (720 x 1280 logical pixels, seen from above with
// the flight's tilt), two stand-in ships, a button per effect, a tier selector and an automatic
// run. Query: ?tier=phone-high&reduced=1&capture=1. Playwright drives it through window.__fxdemo.
import * as THREE from 'three';
import {createFx} from './kit.js';
import {EFFECTS,FIRST_EFFECTS,TIER_NAMES,FLASH,cost,budget} from './defs.js';

const query=new URLSearchParams(location.search);
const canvas=document.querySelector('canvas');
const el=id=>document.getElementById(id);
if(query.get('capture'))document.body.classList.add('capture');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:true,powerPreference:'high-performance'});
renderer.setClearColor(0x04060c,1);
const backend=renderer.capabilities.isWebGL2?'WebGL2':'WebGL1';

// The flight's camera: 34 degrees, tilted .46 rad, looking at the middle of the field.
const TILT=.46,FOV=34,PW=720,PH=1280,UNIT=64;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(FOV,1,10,6000);
const eye=new THREE.Vector3(),aim=new THREE.Vector3(0,0,0);
scene.add(new THREE.HemisphereLight(0x8fa8d0,0x10141c,1.2));
const sun=new THREE.DirectionalLight(0xfff0dc,1.4);sun.position.set(-300,200,600);scene.add(sun);
// A star field with a faint grid, so anything that hides the field shows.
function fieldTexture(){
 const c=document.createElement('canvas');c.width=512;c.height=1024;
 const g=c.getContext('2d');
 const sky=g.createLinearGradient(0,0,0,1024);sky.addColorStop(0,'#0a1024');sky.addColorStop(.6,'#0d1a2e');sky.addColorStop(1,'#141026');
 g.fillStyle=sky;g.fillRect(0,0,512,1024);
 let seed=37;const r=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 for(let i=0;i<340;i++){const s=r()<.08?2.2:1;g.fillStyle='rgba(210,225,255,'+(.25+r()*.6)+')';g.fillRect(r()*512,r()*1024,s,s);}
 g.strokeStyle='rgba(120,160,220,.13)';g.lineWidth=1;
 for(let i=0;i<=8;i++){g.beginPath();g.moveTo(i*64,0);g.lineTo(i*64,1024);g.stroke();}
 for(let i=0;i<=16;i++){g.beginPath();g.moveTo(0,i*64);g.lineTo(512,i*64);g.stroke();}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
const field=new THREE.Mesh(new THREE.PlaneGeometry(PW*1.6,PH*1.3),new THREE.MeshBasicMaterial({map:fieldTexture()}));
field.position.z=-60;scene.add(field);
const hull=(color,x,y,size,flip)=>{
 const shape=new THREE.ConeGeometry(size*.45,size,5);shape.rotateZ(flip?Math.PI:0);
 const m=new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color,roughness:.45,metalness:.5,flatShading:true}));
 m.position.set(x,y,0);m.scale.z=.45;scene.add(m);return m;
};
const ship=hull(0x58b8e0,0,-330,96,false),foe=hull(0xc0503c,0,240,110,true);
const S=ship.position,E=foe.position;
const at=(x,y,z=0)=>({x,y,z});

let variant=0;
// What the flight would send with each event, on this field. Lengths are logical pixels.
const stage={
 'ground.telegraph.circle':()=>({position:at(S.x,S.y+40),radius:110,ticks:26}),
 'ground.telegraph.lane':()=>({position:at(E.x,E.y-60),to:at(S.x,S.y-40),radius:44,ticks:26}),
 'ground.telegraph.cone':()=>({position:at(E.x,E.y-50),direction:Math.PI,radius:230,half:.95,ticks:24}),
 'ground.melee.slash':()=>({position:at(S.x,S.y),direction:0,radius:110}),
 'ground.bolt':()=>({position:at(E.x,E.y-60),to:at(S.x,S.y+50),ticks:16}),
 'ground.mortar':()=>({position:at(E.x,E.y-40),to:at(S.x+30,S.y+60),radius:96,ticks:40}),
 'ground.charge.streak':()=>({position:at(E.x,E.y-40),to:at(S.x,S.y+90),ticks:14}),
 'ground.leap.land':()=>({position:at(S.x,S.y+110),radius:120}),
 'pilot.dodge':()=>({position:at(S.x-150,S.y),to:at(S.x+150,S.y),ticks:8}),
 'pilot.pulse':()=>({position:at(S.x,S.y),radius:210,ticks:16}),
 'hit.spark':()=>({position:at(E.x,E.y-50,10),direction:0,variant:['metal','organic','shield','rock','energy'][variant++%5]}),
 'death.small':()=>({position:at(E.x,E.y),radius:40}),
 'death.medium':()=>({position:at(E.x,E.y),radius:64}),
 'death.large':()=>({position:at(E.x,E.y),radius:104}),
 'flight.blaster':()=>({position:at(S.x,S.y+56,6),to:at(E.x,E.y-56,6),ticks:14}),
 'flight.laser':()=>({position:at(S.x,S.y+56,6),to:at(E.x,E.y-56,6),ticks:16}),
 'pickup.collect':()=>({position:at(S.x+120,S.y+150,6),color:[0x6fffd0,0xffd25a,0xff6a8a,0x9f8cff][variant++%4],radius:48}),
 'shield.up':()=>({position:at(S.x,S.y,8),radius:72}),
 'boss.death':()=>({position:at(0,180,4),radius:130}),
 'race.boost':()=>({position:at(-200,-120,6),direction:0,ticks:48}),
 'race.emp':()=>({position:at(0,-40,4),radius:190}),
 'warp.streak':()=>({position:at(0,0,10),direction:0,radius:260,ticks:60})
};
// A boost follows its ship: the stand-in flies a slow arc up the field.
const flightPath=ticks=>at(-200+120*Math.sin(ticks*.05),-120+ticks*5,6);

let fx,tierName=query.get('tier')||'phone-high',reduced=query.get('reduced')==='1';
const clock={tick:0,alpha:0,frozen:false,origin:performance.now()};
const followers=[],frames=[],work=[],kitWork=[];
let lastFrame=0,recording=false,peakFlash=0,lastFlash=0,rendered=0;
const flashStarts=[];
async function build(){
 if(fx)fx.dispose();
 fx=createFx(THREE,renderer,scene,{tier:tierName,reducedMotion:reduced,camera,plane:'xy',unit:UNIT,depth:.3,gravity:0});
 followers.length=0;
 await fx.prewarm(camera);
}
function fire(name,tick){
 const p=stage[name]?stage[name]():{position:at(0,0)};
 if(tick!==undefined)p.tick=tick;
 const handle=fx.spawn(name,p);
 if(name==='race.boost'&&handle)followers.push({handle,start:tick??clock.tick+1});
 return handle;
}
function advance(tick,alpha){
 for(let i=followers.length-1;i>=0;i--)if(!fx.move(followers[i].handle,flightPath(tick+alpha-followers[i].start)))followers.splice(i,1);
 fx.update(tick,alpha);
}
const right=new THREE.Vector3(),up=new THREE.Vector3();
function draw(ms){
 const began=performance.now();
 if(!clock.frozen){const t=(ms-clock.origin)*.06;clock.tick=Math.floor(t);clock.alpha=t-clock.tick;advance(clock.tick,clock.alpha);}
 const afterKit=performance.now();
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(devicePixelRatio,2);
 if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;}
 // Far enough back that the field's height (and its width on a narrow screen) is in view.
 const half=Math.tan(THREE.MathUtils.degToRad(FOV/2)),distance=Math.max(PH*.5/half,PW*.5/(half*camera.aspect))*1.04;
 eye.set(0,-Math.sin(TILT)*distance,Math.cos(TILT)*distance);
 // The host applies the camera layer: the kit only says how much.
 const c=fx.camera;
 camera.position.copy(eye);camera.up.set(0,1,0);camera.lookAt(aim);
 right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1);
 camera.position.addScaledVector(right,c.x*18).addScaledVector(up,c.y*18);camera.rotateZ(c.roll*.012);
 camera.fov=FOV*(1-c.zoom);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 const s=fx.screen;
 el('flash').style.opacity=String(s.flash);el('vignette').style.opacity=String(s.vignette);el('lines').style.opacity=String(s.speedLines);el('fringe').style.opacity=String(s.fringe);
 if(s.flash>peakFlash)peakFlash=s.flash;
 if(s.flash>=FLASH.largeFrom&&lastFlash<FLASH.largeFrom)flashStarts.push(clock.tick);
 lastFlash=s.flash;
 renderer.render(scene,camera);rendered++;
 if(recording&&lastFrame){frames.push(ms-lastFrame);work.push(performance.now()-began);kitWork.push(afterKit-began);}
 lastFrame=ms;
 if(rendered%20===0&&!query.get('capture')){
  const st=fx.stats(),m=renderer.info.memory;
  el('caption').textContent=backend+' · '+st.tier+(st.reducedMotion?' · reduced motion':'')+'\nparticles '+st.particles+'/'+st.capacity.sprites+'  debris '+st.meshes+'  ribbons '+st.ribbons+
   '  beams '+st.beams+'  flat '+st.flats+'  lights '+st.lights+'\ndraw calls added '+st.drawCalls+'/'+st.drawCallsMax+'  geometries '+m.geometries+'  textures '+m.textures+
   '  programs '+renderer.info.programs.length+'  flash '+s.flash.toFixed(2);
 }
}
const settle=(n=2)=>new Promise(done=>{const target=rendered+n;const wait=()=>rendered>=target?done():requestAnimationFrame(wait);wait();});
const memory=()=>({geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,calls:renderer.info.render.calls,
 triangles:renderer.info.render.triangles,programs:renderer.info.programs.length});

await build();
renderer.setAnimationLoop(draw);

// ---------- controls ----------
const panel=el('panel');
const select=document.createElement('select');
for(const name of TIER_NAMES){const o=document.createElement('option');o.value=o.textContent=name;o.selected=name===tierName;select.append(o);}
select.onchange=async()=>{tierName=select.value;await build();};
const calm=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=reduced;
calm.append(box,' reduced motion');box.onchange=()=>{reduced=box.checked;fx.setReducedMotion(reduced);};
const all=document.createElement('button');all.textContent='Fire everything in sequence';all.onclick=()=>sequence();
panel.append(select,calm,all);
for(const name of FIRST_EFFECTS){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{clock.frozen=false;fire(name);};panel.append(b);}
async function sequence(gap=45){
 clock.frozen=false;
 for(const name of FIRST_EFFECTS){
  const start=clock.tick;fire(name);
  await new Promise(done=>{const wait=()=>clock.tick-start>=gap?done():requestAnimationFrame(wait);wait();});
 }
}
if(query.get('auto'))sequence();

window.__fxdemo={
 backend,names:FIRST_EFFECTS,tiers:TIER_NAMES,fire,sequence,memory,
 stats:()=>({...fx.stats()}),
 screen:()=>({...fx.screen}),camera:()=>({...fx.camera}),
 dropped:name=>fx.droppedOf(name),cost:name=>cost(EFFECTS[name]),budget:()=>budget(tierName),
 peaks:()=>({peakFlash,flashStarts:[...flashStarts]}),
 async setTier(name,calmer=false){tierName=name;reduced=calmer;await build();await settle(4);},
 /** Hold one effect at a tick of its timeline (default: its declared peak) and keep drawing it. */
 async still(name,offset){
  clock.frozen=true;fx.reset();followers.length=0;
  const base=20000,peak=offset??EFFECTS[name].peak;
  fx.update(base-1,0);fire(name,base);
  for(let t=base;t<=base+peak;t++)advance(t,0);
  clock.tick=base+peak;
  await settle(3);
  return {...fx.stats(),flash:fx.screen.flash,vignette:fx.screen.vignette,speedLines:fx.screen.speedLines,fringe:fx.screen.fringe,trauma:fx.camera.trauma,zoom:fx.camera.zoom};
 },
 resume(){clock.frozen=false;clock.origin=performance.now()-clock.tick/.06;},
 /** Fire a set of effects together, again and again, and time the frames. */
 async measure(names,seconds=4,every=50){
  clock.frozen=false;await settle(5);
  frames.length=work.length=kitWork.length=0;recording=true;
  const end=performance.now()+seconds*1000;let next=0,peakParticles=0,peakCalls=0;
  while(performance.now()<end){
   if(clock.tick>=next){for(const n of names)fire(n);next=clock.tick+every;}
   await settle(1);
   const st=fx.stats();peakParticles=Math.max(peakParticles,st.particles);peakCalls=Math.max(peakCalls,st.drawCalls);
  }
  recording=false;
  const digest=list=>{
   const sorted=[...list].sort((a,b)=>a-b),q=k=>+(sorted[Math.min(sorted.length-1,Math.floor(sorted.length*k))]||0).toFixed(3);
   return {mean:+(sorted.reduce((a,b)=>a+b,0)/Math.max(1,sorted.length)).toFixed(3),p50:q(.5),p95:q(.95),p99:q(.99),worst:+(sorted.at(-1)||0).toFixed(3)};
  };
  // frame: time between animation frames. work: script time of one frame (kit update, host camera, render call). kit: fx.update alone.
  return {frames:frames.length,frame:digest(frames),work:digest(work),kit:digest(kitWork),peakParticles,peakCalls};
 }
};
document.body.dataset.ready=backend;
