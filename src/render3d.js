import {blackHole,flightPass} from './singularity.js';
import {autoPressure} from './auto-pressure.js';
import {flightOptics,flightProbe} from './flight-optics.js';
import {spriteBatch} from './sprite-batch.js';
import {warpHaze,warpLanes} from './warp-lanes.js';
import {flightRatio,flightCeiling} from './flight-budget.js';
import {tracerArt,hostileArt} from './flight-art.js';
import {sentinelArt} from './sentinel-art.js';
import {bossFx3d} from './boss-fx3d.js';
import {introOf,calmMotion,clamp,DEATH,deathOf,deathBeat,deathFamily,chainPoint,piecePose,hullClass} from './boss-read.js';
import {shotPose,shakeScale} from './seam.js';
import {settings,onSettings} from './settings.js';
import {DESKTOP_QUERY,DEPTH,flightView,fitDepth,depthPose,planePoint,laneBounds} from './flight-view.js';
import {SENTINELS,stageAt} from './abyss-simulation.js';
// 2.5D presentation layer. Game rules, hit tests, scores and inputs stay in the
// existing engine; this module only draws the state it is handed each frame.
// Everything that matters to gameplay sits on one flat plane, so what the pilot
// sees and what the engine tests line up exactly, and touches are mapped back on
// to that plane through the same camera.
import {globe} from './kestrel.js';
import {shardArt} from './shard-art.js';
import {sky,useSky} from './starfield.js';
import * as THREE from 'three';
import { POWERUP_ART, POWERUP_INFO, weaponColor } from './powerup-art.js';
import { sculptHull,clearBackdrop } from './hull.js';

const noop = () => {};
const INERT = { active: false, frame: noop, idle: noop, toGame: () => null, showcase: noop, shown: () => false, failed: () => false, spin: noop, launch: noop, prepareReturn: noop, setQuality: noop, prepare: () => Promise.resolve(), view: () => 'classic' };
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const TILT = .46, FOV = 34, HULL_SIZE = 96, PILOT_SCALE = 1.4;
const STAGES = [
  { streak: 0xffb060, rim: 0xff9a4a, speed: 1.0, dim: .28 },
  { streak: 0xffb060, rim: 0xff9a4a, speed: 1.0, dim: .28 },
  { streak: 0xcfe4ff, rim: 0x8fc4ff, speed: .7, dim: .12 },
  { streak: 0xffc890, rim: 0xff7a3a, speed: .9, dim: .74 },
  { streak: 0xfff2d8, rim: 0xffe2b0, speed: 1.1, dim: .8 },
  { streak: 0xffd080, rim: 0xffb050, speed: 1.4, dim: .66 },
  { streak: 0xff9a70, rim: 0xff4a2a, speed: 1.7, dim: .46 },
];

// Per-stage grade for the backdrop: colour, contrast, and how far bright gas lifts.
const LOOKS = {
  1: { grade: [1, 1, 1], contrast: 1, relief: 0 },
  2: { grade: [1, 1, 1.05], contrast: 1.1, relief: 140 },
  3: { grade: [1.08, .95, .82], contrast: 1.5, relief: 220 },
  4: { grade: [1.15, .78, .55], contrast: 2.4, relief: 170 },
  5: { grade: [1.2, .72, .45], contrast: 2.1, relief: 200 },
  6: { grade: [1.3, .62, .5], contrast: 1.6, relief: 240 },
};

export const stage3d = create();

function create() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return INERT;
  const host = document.getElementById('gameCanvas');
  if (!host || !host.parentNode || typeof host.parentNode.insertBefore !== 'function') return INERT;
  try { if (new URLSearchParams(location.search).get('render') === '2d') return INERT; } catch { return INERT; }
  let renderer;
  const canvas = document.createElement('canvas');
  try {
    // Keep multisampling on small touch buffers. A full desktop surface
    // would otherwise multiply bandwidth before the adaptive pass can run.
    const options = { alpha: true, antialias: COARSE, powerPreference: 'high-performance' };
    const gl = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
    if (!gl || typeof gl.getParameter !== 'function' || !gl.getParameter(gl.VERSION)) return INERT;
    renderer = new THREE.WebGLRenderer({ canvas, context: gl, ...options });
  } catch { return INERT; }
  try { return build(renderer, canvas, host); } catch (error) { console.warn('3D renderer unavailable', error); return INERT; }
}

function build(renderer, canvas, host) {
  // Shader error checks read compile logs synchronously and stall on every new program.
  renderer.debug.checkShaderErrors = false;
  canvas.id = 'gameCanvas3d';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', left: '0', top: '0', zIndex: '1', pointerEvents: 'none', display: 'none' });
  host.parentNode.insertBefore(canvas, host);
  renderer.setClearColor(0x000000, 0);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let launchAt = 0;
  // Graphics quality: 'saver' limits resolution and particles. 'auto' starts sharp
  // and steps the resolution down only if this device cannot hold a steady frame rate.
  let reducedLayers=false,headroom=0, overload=0, lightweight=false, saver = false, quality = 'auto', scale = 1;
  const pressure=autoPressure(COARSE);
  const api = { active: true, frame, idle, toGame,
    refitViewport(){ dirty=true; },
    projectGate(x,y){
      const rect=renderer.domElement.getBoundingClientRect();
      const point=new THREE.Vector3(gx(x),gy(y),0).project(camera);
      return [rect.left+(1+point.x)*rect.width/2,rect.top+(1-point.y)*rect.height/2];
    }, showcase, shown(source) { return sprite(source, 512).ready; }, failed(source) { return !!sprite(source, 512).failed; }, spin(turn) { padYawTarget += turn; }, launch() { launchAt = performance.now(); if (!loop) loop = requestAnimationFrame(idleLoop); },
    // What the frame-time gate watches: a rise in any of these during play or a cut is a stall cause.
    // `objects` counts pooled meshes and instance pages built after setup: the pools are sized so it stays still.
    counters() { const i = renderer.info; let pages = 0; for (const batch of allBatches) pages += batch.size(); return { programs: i.programs?.length || 0, textures: i.memory.textures, geometries: i.memory.geometries, objects: made + pages }; },
    prepare, view: () => deep ? 'depth' : 'classic',
    prepareReturn(width,height) {
      // The surface can be mounted for minutes and rotate between frames.
      // Don't feed its suspended interval or old budget into the new flight.
      if(scale!==1||lightweight)api.setQuality(quality);
      reducedLayers=false;overload=headroom=0;pressure.reset();
      last=paceAt=0;flightClock=performance.now();dirty=true;
      if(api.active&&running)resize(width,height);
    },
    setQuality(mode) { reducedLayers=false;if(lightweight){api.active=true;lightweight=false;overload=0;} document.body.classList.remove('abyss-strained'); headroom=0; overload=0; if (mode !== quality && warmed) warmWanted = true; quality = mode; saver = mode === 'saver'; scale = 1; pressure.reset(); cssW = 0; } };
  const pixelRatio = () => Math.min(Math.sqrt(flightCeiling(quality,COARSE)/Math.max(1,cssW*cssH)),flightRatio(cssW,cssH,window.devicePixelRatio||1,quality,COARSE,scale));
  let refit=false, fittedDpr=0;
  function fitBuffer(){
    // Changing pixel ratio and size separately allocates two framebuffers per change.
    fittedDpr=window.devicePixelRatio||1;
    renderer.setDrawingBufferSize(cssW,cssH,pixelRatio());
    refit=false;
  }
  function watchPace(dt) {
    if (quality !== 'auto' || document.hidden) return;
    // Severe, sustained stalls on the lowest tier can break the input lease.
    // Switch the existing presentation only. Timers, controls and rules are unchanged.
    overload=scale<=.51 && dt>.083 ? overload+1 : Math.max(0,overload-2);
    if(overload>=(COARSE?14:9)){
      idle(); lightweight=true; api.active=false; canvas.style.display='none';
      document.body.classList.add('abyss-strained');
      return;
    }
    // A brief overload should not keep a fast device at half resolution for
    // the entire session. Require sustained headroom before each small rise.
    headroom = dt < .020 ? headroom + dt : Math.max(0,headroom - dt * 3);
    if (headroom > 6 && (scale < 1 || reducedLayers)) {
      const before = pixelRatio();
      if(scale===1)reducedLayers=false;
      scale = Math.min(1,scale + .125);
      headroom = 0;
      if(scale>=.8)document.body.classList.remove('abyss-strained');
      if(Math.abs(pixelRatio()-before)>.02)refit=true;
    }
    const factor=pressure.sample(dt,reducedLayers);
    if(factor===0){
      reducedLayers=true;headroom=0;return;
    }
    if(factor<1 && scale>.5){
      headroom=0;const before=pixelRatio();scale=Math.max(.5,scale*factor);
      // Reallocating the drawing buffer is costly: only when the ratio really changes.
      if(scale<.72)document.body.classList.add('abyss-strained');
      if (Math.abs(pixelRatio() - before) > .02) refit = true;
      else {scale = .5;document.body.classList.add('abyss-strained');}
    }
  }
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lightweight=false; api.active = false; canvas.style.display = 'none'; document.body.classList.remove('stage-3d'); });
  canvas.addEventListener('webglcontextrestored',()=>{
    // Three has rebuilt its GL state. Invalidate the fitted viewport and baked sky.
    nebulaTarget?.dispose(); nebulaTarget=null; api.active=true; cssW=0; last=0; paceAt=0;
    for(const record of sprites.values())record.warm=false;
    warmed=false; warmWanted=true;
    if(running)document.body.classList.add('stage-3d');
    if(!running && !loop)loop=requestAnimationFrame(idleLoop);
  });

  const scene = new THREE.Scene();
  const optics=flightOptics(renderer);
  const probe=optics.capable?flightProbe():null;
  const enabled={value:0};
  const lit=()=>!!probe&&(quality==='high'||quality==='ultra');
  function present(phase) {
    enabled.value=lit()?1:0;
    scene.environment=enabled.value?probe:null;
    optics.draw(scene,camera,quality,phase,reduced.matches);
  }
  const approachGlobe=globe(THREE,scene);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 6000);
  const world = new THREE.Group();      // gameplay plane and everything on it
  const depth = new THREE.Group();      // parallax scenery behind the plane
  scene.add(depth, world);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x24161a, 1.15));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.6); key.position.set(-.55, .65, 1); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9a4a, 1.5); rim.position.set(.5, -.9, .35); scene.add(rim);
  const keyDirection = key.position.clone().normalize();

  // ---------- helpers ----------
  const pot = v => Math.max(2, 2 ** Math.round(Math.log2(Math.max(2, v))));
  function additive(material) {
    material.blending = THREE.CustomBlending;
    material.blendSrc = THREE.OneFactor; material.blendDst = THREE.OneFactor;
    material.blendSrcAlpha = THREE.OneFactor; material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    material.premultipliedAlpha = true; material.transparent = true; material.depthWrite = false;
    return material;
  }
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
  const sprites = new Map();
  function encounterHull(kind) {
    const key='sentinel/'+kind;
    if(!sprites.has(key)){
      const surface=sentinelArt(kind);if(!surface)return null;
      const texture=new THREE.CanvasTexture(surface);texture.colorSpace=THREE.SRGBColorSpace;
      sprites.set(key,{texture,aspect:1,ready:true,hull:null,bounds:FULL_BOUNDS,done:Promise.resolve()});
    }
    return sprites.get(key);
  }
  function spritePath(source) {
    if (!source) return '';
    if (source.startsWith('data:image/svg+xml,') || source.startsWith('/Sprites/') || source.startsWith('/Levels/')) return source;
    try { return new URL(source, location.href).pathname; } catch { return String(source); }
  }
  // Sprites are drawn small, so keep GPU memory low by resampling large originals.
  function sprite(source, max = 256) {
    const path = spritePath(source);
    let record = sprites.get(path);
    if (record) return record;
    record = { texture: blank, aspect: 1, ready: false, hull: null, bounds: FULL_BOUNDS, engine: { x: .17, y: -.5 } };
    sprites.set(path, record);
    // Settles when the picture is usable or has been given up on: stage setup waits on it.
    let settle = noop; record.done = new Promise(resolve => { settle = resolve; });
    if (!path) { settle(); return record; }
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
        const surface = document.createElement('canvas');
        surface.width = pot(image.naturalWidth * scale); surface.height = pot(image.naturalHeight * scale);
        const c = surface.getContext('2d');
        c.drawImage(image, 0, 0, surface.width, surface.height);
        const levelImage=path.startsWith('/Levels/');
        if (!levelImage && /\.jpe?g$/i.test(path)) clearBackdrop(c, surface.width, surface.height);
        const texture = new THREE.CanvasTexture(surface);
        texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 2;
        record.texture = texture; record.aspect = image.naturalWidth / image.naturalHeight; record.ready = true;
        // Backdrops and the blast atlas never become meshes. Skip synchronous
        // pixel readback and silhouette triangulation when they finish loading.
        if(levelImage || path==='/Sprites/Blank.png')return;
        const hull = hullGeometry(surface);
        if (hull) { record.hull = hull.geometry; record.bounds = hull.bounds; record.engine = hull.engine; }
      } catch { /* keep the blank placeholder */ }
      finally { settle(); if (warmed) warmRecords(); }
    };
    // A failed download used to leave this record blank until the page was reloaded,
    // which hid the ship on its pad. Try again a few times, then report it as failed.
    let tries = 0;
    image.onerror = () => {
      if (++tries > 3) { record.failed = true; settle(); return; }
      setTimeout(() => { image.src = path + (path.startsWith('data:') ? '' : (path.includes('?') ? '&' : '?') + 'retry=' + tries); }, 600 * tries);
    };
    image.src = path;
    return record;
  }
  function softTexture(draw, size = 128) {
    const surface = document.createElement('canvas'); surface.width = surface.height = size;
    draw(surface.getContext('2d'), size);
    const texture = new THREE.CanvasTexture(surface); texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const glowMap = softTexture((c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.75)');
    g.addColorStop(.5, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  });
  const boltMap = softTexture((c, s) => {
    c.translate(s / 2, s / 2); c.scale(.34, 1);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.9)');
    g.addColorStop(.6, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, s / 2, 0, Math.PI * 2); c.fill();
  });
  const quad = new THREE.PlaneGeometry(1, 1);
  // All basic fire, including the halo, uses a single instanced draw.
  const streakMap = new THREE.CanvasTexture(tracerArt());
  streakMap.colorSpace = THREE.SRGBColorSpace;
  const basicShots = new THREE.InstancedMesh(quad,new THREE.MeshBasicMaterial({
    map:streakMap,transparent:true,depthWrite:false,toneMapped:false
  }),128);
  const stamp = new THREE.Matrix4();
  basicShots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  basicShots.frustumCulled=false; basicShots.visible=false; basicShots.renderOrder=5;
  world.add(basicShots);

  // Pools are filled at stage setup (warm). `made` counts what had to be built on demand since:
  // the frame gate reads it, so a pool that is too small shows up as a cause, not as a hitch.
  let made = 0;
  function pool(make) {
    const free = [];
    return {
      take() { let item = free.pop(); if (!item) { item = make(); made++; } item.visible = true; return item; },
      give(item) { item.visible = false; free.push(item); },
      fill(count) { while (free.length < count) { const item = make(); item.visible = false; free.push(item); } },
    };
  }
  let seed = 9173;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);

  // ---------- ships: each sprite is sculpted into a solid hull that banks and catches light ----------
  const FULL_BOUNDS = { u0: 0, u1: 1, v0: 0, v1: 1 };
  // Size a hull so its painted area fits a box. 'contain' keeps the art's proportions
  // (the pilot's ship); otherwise the painted area fills the box exactly (hit areas).
  function fitHull(record, boxW, boxH, contain) {
    const b = record.bounds, bw = Math.max(.05, b.u1 - b.u0), bh = Math.max(.05, b.v1 - b.v0);
    if (!contain) return { width: boxW / bw, height: boxH / bh, bodyW: boxW, bodyH: boxH };
    const aspect = Math.max(.2, Math.min(5, record.aspect)), s = Math.min(boxW / (bw * aspect), boxH / bh);
    return { width: s * aspect, height: s, bodyW: bw * aspect * s, bodyH: bh * s };
  }
  const flatHull = (() => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.setAttribute('side', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
    return geometry;
  })();
  const hullScratch = document.createElement('canvas'); hullScratch.width = hullScratch.height = HULL_SIZE;
  const hullContext = hullScratch.getContext('2d', { willReadFrequently: true });
  function hullGeometry(surface) {
    try {
      hullContext.clearRect(0, 0, HULL_SIZE, HULL_SIZE); hullContext.drawImage(surface, 0, 0, HULL_SIZE, HULL_SIZE);
      const data = sculptHull(hullContext.getImageData(0, 0, HULL_SIZE, HULL_SIZE).data, HULL_SIZE);
      if (!data.filled) return null;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
      geometry.setAttribute('side', new THREE.BufferAttribute(data.side, 1));
      geometry.setIndex(new THREE.BufferAttribute(data.index, 1));
      geometry.computeVertexNormals();
      return { geometry, bounds: data.bounds, engine: data.engine };
    } catch { return null; }
  }
  const lightView = { value: new THREE.Vector3(0, 0, 1) };   // key light in view space, shared by every hull
  const plating=softTexture((ctx,size)=>{
    const image=ctx.createImageData(size,size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=4*(x+y*size);
      const slope=k=>k%32===0?-39:k%32===2?39:0;
      image.data[i]=128+slope(x);image.data[i+1]=128+slope(y);
      image.data[i+2]=x%32<3||y%32<3?202:93+15*Math.cos(y*.74);
      image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);
  },256);
  plating.colorSpace=THREE.NoColorSpace;
  function shipMaterial() {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide, alphaToCoverage: COARSE, extensions: { derivatives: true },
      uniforms: { environmentMap:{value:probe||blank}, platingMap:{value:plating}, coated:enabled, map: { value: blank }, light: lightView, rim: { value: new THREE.Color(0xff9a4a) }, flash: { value: 0 } },
      vertexShader: `attribute float side;varying vec2 vUv;varying vec3 vN,vT,vB,vV;varying float vSide;
        void main(){vUv=uv;vSide=side;vN=normalMatrix*normal;vT=normalMatrix*vec3(1.,0.,0.);vB=normalMatrix*vec3(0.,1.,0.);
          vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform sampler2D map,environmentMap,platingMap;uniform float coated;uniform vec3 light,rim;uniform float flash;varying vec2 vUv;varying vec3 vN,vT,vB,vV;varying float vSide;
        float tone(vec4 t){return dot(t.rgb,vec3(.3,.59,.11))*t.a;}
        void main(){
          vec4 t=texture2D(map,vUv);
          // Antialiased outline: coverage follows the painted edge.
          float cover=clamp((t.a-.7)/max(fwidth(t.a),.0001)+.5,0.,1.);
          if(cover<=0.)discard;
          vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
          vec3 v=normalize(vV),c;
          float fres=pow(1.-max(dot(n,v),0.),3.);
          if(vSide>.5){
            // Painted highlights double as fine surface relief.
            vec2 e=vec2(1./140.,0.);
            float l=tone(t),lx=tone(texture2D(map,vUv+e.xy)),ly=tone(texture2D(map,vUv+e.yx));
            n=normalize(n+normalize(vT)*(l-lx)*1.8+normalize(vB)*(l-ly)*1.8);
            vec3 coat=texture2D(platingMap,vUv).rgb;
            n=normalize(n+coated*((coat.r-.5)*normalize(vT)+(coat.g-.5)*normalize(vB))*.61);
            float lit=max(dot(n,light),0.);
            float shine=pow(max(dot(reflect(-light,n),v),0.),26.);
            vec3 reflected=reflect(-v,n);
            float strip=exp(-31.*abs(reflected.y-.31*reflected.x-.15));
            float rail=exp(-19.*abs(abs(reflected.x)-.68));
            vec3 env=vec3(.19,.55,1.)*strip+vec3(.82,.44,.22)*rail;
            c=t.rgb*(.51+1.04*lit)+shine*.46+rim*fres*.32+env*(.08+.46*fres);
            if(coated>.5){
              vec3 ray=reflected*mat3(viewMatrix);
              vec2 coords=vec2(atan(ray.z,ray.x)*.15915494+.5,asin(clamp(ray.y,-1.,1.))*.31830989+.5);
              vec3 ibl=texture2D(environmentMap,coords).rgb;
              float roughness=clamp(coat.b,.22,.94);
              vec3 f0=mix(vec3(.04),t.rgb,.56);
              vec3 spec=mix(f0,vec3(1.),pow(1.-clamp(dot(n,v),0.,1.),5.));
              c+=ibl*spec*(1.-roughness*.73);
            }
          }else{
            // Keel: the same plating in shadow, edged by the stage light.
            float lit=max(dot(n,light),0.);
            c=t.rgb*(.12+.22*lit)+rim*(.04+fres*.2);
          }
          gl_FragColor=vec4(c+flash,cover);
          #include <colorspace_fragment>
        }`,
    });
  }
  const ships = pool(() => {
    const mesh = new THREE.Mesh(flatHull, shipMaterial());
    mesh.frustumCulled = false; world.add(mesh); return mesh;
  });
  // Where an engine sits on a posed hull: the tail of the painted area, carried through the ship's turn.
  const tailScratch = new THREE.Vector3();
  function enginePoint(mesh, record, fit, side) {
    return tailScratch.set(side * record.engine.x * fit.bodyW, record.engine.y * fit.bodyH, 0).applyEuler(mesh.rotation).add(mesh.position);
  }
  // Shield bubble: flashes red on damage, green on repair, holds a pulse while a
  // shield buff or aegis is up. Returns the bubble's power (also drives the hull flash).
  function aura(bubble, memory, hp, buffed, dt) {
    const u = bubble.material.uniforms;
    if (Number.isFinite(hp)) {
      if (memory.hp !== null && hp < memory.hp) { u.tint.value.set(0xff6a4a); u.power.value = 1; }
      if (memory.hp !== null && hp > memory.hp) { u.tint.value.set(0x6fffae); u.power.value = 1.2; }
      memory.hp = hp;
    }
    const power = u.power.value = Math.max(buffed ? .55 + .12 * Math.sin(clock * 5) : 0, u.power.value - dt * 2.2);
    if (buffed && power < .9 && u.tint.value.getHex() !== 0x6fd8ff) u.tint.value.set(0x6fd8ff);
    bubble.visible = power > .01;
    return power;
  }
  function aimShip(mesh, record, rimColor, flash) {
    const u = mesh.material.uniforms, hull = record.hull || flatHull;
    if (mesh.geometry !== hull) mesh.geometry = hull;
    u.map.value = record.texture; u.flash.value = flash; u.rim.value.copy(rimColor);
  }

  // ---------- rocks ----------
  function rockGeometry(variant) {
    const geometry = new THREE.IcosahedronGeometry(1, 3);
    const p = geometry.attributes.position, color = [];
    const bump = (x, y, z) => {
      const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + variant * 11.7) * 43758.5453;
      return h - Math.floor(h);
    };
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = .9 + .11*Math.sin(4*x+variant)*Math.cos(5*y-2*z) + .13 * bump(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50));
      p.setXYZ(i, x * s, y * s, z * s * .82);
    }
    for (let f = 0; f < p.count / 3; f++) { const shade = .62 + .62 * bump(f, variant, 3); for (let k = 0; k < 3; k++) color.push(shade, shade, shade); }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
  const rockShapes = [0, 1, 2, 3, 4, 5].map(rockGeometry);
  // Bake fracture edges and impact pits once, shared by every asteroid.
  const regolith=softTexture((ctx,s)=>{
    let seed=73;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    ctx.fillStyle='#dddddd';ctx.fillRect(0,0,s,s);
    for(let j=0;j<1340;j++){
      const x=s*rand(),y=s*rand(),r=.4+rand()**6*13;
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'#292929aa');g.addColorStop(.65,'#48484888');g.addColorStop(.8,'#ffffffaf');g.addColorStop(1,'#ffffff00');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
  },256);
  regolith.wrapS=regolith.wrapT=THREE.RepeatWrapping;
  const mineral=regolith.clone();
  mineral.colorSpace=THREE.NoColorSpace;mineral.needsUpdate=true;
  const rocks = pool(() => {
    const mesh = new THREE.Mesh(rockShapes[0], new THREE.MeshStandardMaterial({ map:regolith,bumpMap:mineral,bumpScale:.025,roughnessMap:mineral, vertexColors: true, flatShading: true, roughness: .8, metalness: .09 }));
    world.add(mesh); return mesh;
  });
  // Molten rogue meteors glow from within.
  const lavaGeometry = new THREE.IcosahedronGeometry(1, 3);
  function lavaMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { clock: { value: 0 }, flash: { value: 0 } },
      vertexShader: 'varying vec3 vP;varying vec3 vN;void main(){vP=position;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float clock,flash;varying vec3 vP;varying vec3 vN;
        float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
        void main(){
          float crust=n(vP*2.6)*.55+n(vP*5.3)*.3+n(vP*11.)*.15;
          float vein=1.-smoothstep(0.,.085,abs(crust-.5));
          float pulse=.75+.25*sin(clock*3.+vP.y*4.);
          vec3 rock=vec3(.17,.075,.05)*(.4+.9*max(dot(vN,normalize(vec3(-.4,.5,.75))),0.));
          vec3 lava=mix(vec3(1.,.22,.02),vec3(1.,.72,.22),vein*vein)*pulse;
          vec3 c=mix(rock,lava,vein)+vec3(1.,.32,.06)*pow(1.-max(vN.z,0.),3.)*.45+flash;
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
  }
  const lavas = pool(() => { const mesh = new THREE.Mesh(lavaGeometry, lavaMaterial()); world.add(mesh); return mesh; });

  // ---------- glows, bolts, rings ----------
  function glowMesh(map) {
    const mesh = new THREE.Mesh(quad, additive(new THREE.MeshBasicMaterial({ map, color: 0xffffff })));
    mesh.frustumCulled = false; world.add(mesh); return mesh;
  }
  const glows = pool(() => glowMesh(glowMap));
  const bolts = pool(() => glowMesh(boltMap));
  const ringGeometry = new THREE.RingGeometry(.8, 1, 56);
  const rings = pool(() => {
    const mesh = new THREE.Mesh(ringGeometry, additive(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })));
    world.add(mesh); return mesh;
  });
  const thinRing = new THREE.RingGeometry(.975, 1, 96);
  const waves = pool(() => {
    const mesh = new THREE.Mesh(thinRing, additive(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })));
    world.add(mesh); return mesh;
  });
  function wave(x, y, to, color, span = .9) {
    const mesh = waves.take(); mesh.position.set(x, y, 1); mesh.material.color.set(color);
    effects.push({ mesh, pool: waves, life: 0, span, update(t) { mesh.scale.setScalar(to * (1 - (1 - t) ** 2.5)); mesh.material.opacity = .7 * (1 - t); } });
  }
  const blast = sprite('/Sprites/Blank.png', 256);
  const blasts = pool(() => {
    const mesh = new THREE.Mesh(quad, additive(new THREE.MeshBasicMaterial({ map: blank, color: 0xffffff })));
    world.add(mesh); return mesh;
  });
  const chips = pool(() => {
    const mesh = new THREE.Mesh(rockShapes[1], new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95 }));
    world.add(mesh); return mesh;
  });
  const effects = [];   // {mesh, pool, life, span, update}
  function ring(x, y, from, to, color, span = .45) {
    // A ring a fifth as thick as its radius reads as a spark when small and as a flat band
    // across the whole screen when large (a boss kill, a nova). Large ones use the thin edge.
    const big = to >= 240, source = big ? waves : rings;
    const mesh = source.take(); mesh.position.set(x, y, 2); mesh.material.color.set(color);
    effects.push({ mesh, pool: source, life: 0, span, update(t) { mesh.scale.setScalar(from + (to - from) * (1 - (1 - t) ** 3)); mesh.material.opacity = (big ? .85 : 1) * (1 - t) ** 1.5; } });
  }
  function burst(x, y, size, color = 0xffffff, span = .42) {
    const mesh = blasts.take(); mesh.material.map = blast.texture; mesh.material.color.set(color);
    // In the depth view a blast has height: its sheets stand at different levels over the plane.
    mesh.position.set(x, y, deep ? 6 + random() * 52 : 6); mesh.rotation.z = random() * 6.283;
    effects.push({ mesh, pool: blasts, life: 0, span, update(t) { mesh.scale.setScalar(size * (.45 + 1.1 * t)); mesh.material.opacity = 1 - t * t; } });
  }
  function shards(x, y, size, tint, count) {
    for (let i = 0; i < count; i++) {
      const mesh = chips.take(), a = random() * 6.283, v = 60 + random() * 190, s = size * (.12 + random() * .16);
      mesh.geometry = rockShapes[i % rockShapes.length]; mesh.material.color.set(tint);
      mesh.position.set(x, y, 0);
      const vx = Math.cos(a) * v, vy = Math.sin(a) * v, vz = 40 + random() * 160, axis = new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize(), spin = 3 + random() * 8;
      effects.push({ mesh, pool: chips, life: 0, span: .7 + random() * .4, update(t, dt) {
        mesh.position.x += vx * dt; mesh.position.y += vy * dt; mesh.position.z += vz * dt * (1 - 2 * t);
        mesh.rotateOnAxis(axis, spin * dt); mesh.scale.setScalar(s * (1 - t * t));
      } });
    }
  }

  // ---------- particles ----------
  const MAXP = 900, P = { p: new Float32Array(MAXP * 3), v: new Float32Array(MAXP * 3), c: new Float32Array(MAXP * 3), tint: new Float32Array(MAXP * 3), s: new Float32Array(MAXP), size: new Float32Array(MAXP), life: new Float32Array(MAXP), span: new Float32Array(MAXP), drag: new Float32Array(MAXP), next: 0 };
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(P.p, 3).setUsage(THREE.DynamicDrawUsage));
  particleGeometry.setAttribute('tint', new THREE.BufferAttribute(P.c, 3).setUsage(THREE.DynamicDrawUsage));
  particleGeometry.setAttribute('size', new THREE.BufferAttribute(P.s, 1).setUsage(THREE.DynamicDrawUsage));
  const particleMaterial = additive(new THREE.ShaderMaterial({
    uniforms: { map: { value: glowMap }, lens: { value: 800 } },
    vertexShader: `attribute vec3 tint;attribute float size;uniform float lens;varying vec3 vTint;
      void main(){vTint=tint;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*lens/-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform sampler2D map;varying vec3 vTint;
      void main(){float a=texture2D(map,gl_PointCoord).a;vec3 c=vTint*a;gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*.6);}`,
  }));
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  particles.frustumCulled = false; particles.renderOrder = 5; world.add(particles);
  const tintScratch = new THREE.Color();
  function spark(x, y, z, vx, vy, vz, span, size, color, drag = 1.5) {
    if (saver && random() < .5) return;
    const i = P.next; P.next = (i + 1) % MAXP;
    P.p[i * 3] = x; P.p[i * 3 + 1] = y; P.p[i * 3 + 2] = z;
    P.v[i * 3] = vx; P.v[i * 3 + 1] = vy; P.v[i * 3 + 2] = vz;
    tintScratch.set(color); P.tint[i * 3] = tintScratch.r; P.tint[i * 3 + 1] = tintScratch.g; P.tint[i * 3 + 2] = tintScratch.b;
    P.size[i] = size; P.life[i] = span; P.span[i] = span; P.drag[i] = drag;
  }
  function spray(x, y, count, speed, color, size = 7, span = .5) {
    for (let i = 0; i < count; i++) {
      const a = random() * 6.283, v = speed * (.25 + random());
      spark(x, y, 2, Math.cos(a) * v, Math.sin(a) * v, (random() - .3) * speed * .5, span * (.5 + random()), size * (.5 + random()), color);
    }
  }
  function stepParticles(dt) {
    for (let i = 0; i < MAXP; i++) {
      if (P.life[i] <= 0) { if (P.s[i]) P.s[i] = 0; continue; }
      P.life[i] -= dt;
      const k = Math.max(0, P.life[i] / P.span[i]), damp = Math.exp(-P.drag[i] * dt), j = i * 3;
      P.v[j] *= damp; P.v[j + 1] *= damp; P.v[j + 2] *= damp;
      P.p[j] += P.v[j] * dt; P.p[j + 1] += P.v[j + 1] * dt; P.p[j + 2] += P.v[j + 2] * dt;
      P.c[j] = P.tint[j] * k; P.c[j + 1] = P.tint[j + 1] * k; P.c[j + 2] = P.tint[j + 2] * k;
      P.s[i] = P.size[i] * (.35 + .65 * k);
    }
    particleGeometry.attributes.position.needsUpdate = true;
    particleGeometry.attributes.tint.needsUpdate = true;
    particleGeometry.attributes.size.needsUpdate = true;
  }

  // ---------- parallax scenery ----------
  const STREAKS = 240;
  const streakGeometry = new THREE.BufferGeometry();
  {
    const base = [], speed = [], end = [];
    for (let i = 0; i < STREAKS; i++) {
      const near = i % 9 === 0;   // a few motes pass above the plane
      const x = random() * 2 - 1, y = random() * 2 - 1, z = near ? 40 + random() * 140 : -60 - random() * random() * 780, v = (near ? 1.7 : .35 + random() * .9);
      for (const e of [0, 1]) { base.push(x, y, z); speed.push(v); end.push(e); }
    }
    streakGeometry.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
    streakGeometry.setAttribute('speed', new THREE.Float32BufferAttribute(speed, 1));
    streakGeometry.setAttribute('end', new THREE.Float32BufferAttribute(end, 1));
  }
  const streakMaterial = additive(new THREE.ShaderMaterial({
    uniforms: { travel: { value: 0 }, extent: { value: new THREE.Vector2(400, 700) }, tint: { value: new THREE.Color(0xffb060) }, stretch: { value: 1 } },
    vertexShader: `attribute float speed,end;uniform float travel,stretch;uniform vec2 extent;varying float vGlow;
      void main(){
        float wide=1.+max(0.,-position.z)/900.;
        float y=mod(position.y*.5+.5-travel*speed,1.)*2.-1.;
        vec3 p=vec3(position.x*extent.x*wide*1.25,y*extent.y*wide*1.2+end*speed*stretch*70.,position.z);
        vGlow=(1.-end*.9)*(.35+.65*fract(speed*7.13))*(position.z>0.?.3:clamp(1.2+position.z/1600.,.25,1.))*smoothstep(1.,.86,abs(y));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: 'uniform vec3 tint;varying float vGlow;void main(){vec3 c=tint*vGlow;gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*.5);}',
  }));
  const streaks = new THREE.LineSegments(streakGeometry, streakMaterial);
  streaks.frustumCulled = false; depth.add(streaks);
  // Tileable dust sheets at three depths between the flight plane and the backdrop.
  function tileNoise(size, layer) {
    const surface = document.createElement('canvas'); surface.width = surface.height = size;
    const c = surface.getContext('2d'), img = c.createImageData(size, size), lattice = new Float32Array(64 * 64);
    for (let i = 0; i < lattice.length; i++) lattice[i] = random();
    const at = (x, y, period) => lattice[((y % period + period) % period) * 64 + ((x % period + period) % period)];
    const smooth = t => t * t * (3 - 2 * t);
    const noise = (u, v, period) => {
      const x = u * period, y = v * period, ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
      const a = at(ix, iy, period), b = at(ix + 1, iy, period), d = at(ix, iy + 1, period), e = at(ix + 1, iy + 1, period);
      return a + (b - a) * fx + (d - a) * fy + (a - b - d + e) * fx * fy;
    };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const f = noise(u, v, 4) * .5 + noise(u, v, 8) * .27 + noise(u, v, 16) * .15 + noise(u, v, 32) * .08;
      const a = Math.max(0, Math.min(1, (f - .5 - layer * .02) * 3.2));
      const i = (y * size + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * a * 255;
    }
    c.putImageData(img, 0, 0);
    const texture = new THREE.CanvasTexture(surface); texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }
  const dustSheets = [0, 1, 2].map(i => {
    const map = tileNoise(256, i); map.repeat.set(1.4 + i * .5, 1.4 + i * .5);
    const mesh = new THREE.Mesh(quad, additive(new THREE.MeshBasicMaterial({ map, color: 0xffffff, opacity: .16 - i * .03 })));
    mesh.userData = { z: -240 - i * 210, speed: .035 - i * .009 }; mesh.frustumCulled = false; mesh.renderOrder = -5 + i; depth.add(mesh);
    return mesh;
  });
  // Soft clouds of lit dust drift far below the flight plane.
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(quad, additive(new THREE.MeshBasicMaterial({ map: glowMap, color: 0xffffff, opacity: .1 })));
    mesh.userData = { x: random() * 2 - 1, y: random(), z: -380 - random() * 450, size: 320 + random() * 420, speed: .03 + random() * .03, shade: .05 + random() * .07 };
    mesh.frustumCulled = false; depth.add(mesh); clouds.push(mesh);
  }
  // Dark drifting boulders far below sell the height of the flight plane.
  const farRocks = [];
  const farMaterial = new THREE.MeshStandardMaterial({ color: 0x1c212c, vertexColors: true, flatShading: true, roughness: 1, transparent: true, opacity: .55 });
  for (let i = 0; i < 7; i++) {
    const mesh = new THREE.Mesh(rockShapes[i % 6], farMaterial);
    mesh.userData = { x: random() * 2 - 1, y: random(), z: -420 - random() * 420, size: 10 + random() * 22, speed: .02 + random() * .035, axis: new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize(), spin: .1 + random() * .4 };
    depth.add(mesh); farRocks.push(mesh);
  }

  // ---------- stage backdrop, set deep below the flight plane ----------
  // The stage footage becomes a surface in the scene rather than a flat screen
  // behind it: it recedes with the camera tilt and shifts against the flight
  // plane as the camera sways. Bend only the sky near the moving horizon.
  const BACK_Z = -900;
  const backVideo = document.getElementById('levelVideo');
  const backMaterial = new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { lensField:{value:new THREE.Vector4()}, horizon:{value:new THREE.Vector4()}, map: { value: blank }, dim: { value: .3 }, ready: { value: 0 }, clock: { value: 0 }, mode: { value: 0 }, aspect: { value: 1.7 }, relief: { value: 0 }, grade: { value: new THREE.Vector3(1, 1, 1) }, contrast: { value: 1.6 } },
    // Bright gas lifts out of the surface toward the camera, so the footage has
    // real relief that shifts in parallax as the camera sways.
    vertexShader: `uniform sampler2D map;uniform float relief,ready;varying vec2 vUv;varying float vLift;
      float lum(vec2 p){return dot(texture2D(map,p).rgb,vec3(.3,.55,.15));}
      void main(){vUv=uv;
        vec2 e=vec2(.012,0.);
        float l=(lum(uv)*2.+lum(uv+e.xy)+lum(uv-e.xy)+lum(uv+e.yx)+lum(uv-e.yx))/6.;
        vLift=l;
        vec3 p=position;p.z+=l*l*relief*ready;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform sampler2D map;uniform vec4 horizon,lensField;uniform float dim,ready,clock,mode,aspect,contrast;uniform vec3 grade;varying vec2 vUv;varying float vLift;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*8.7)*.08;}
      vec3 stars(vec2 p,float cell){vec2 g=floor(p/cell),f=fract(p/cell)-.5;float k=h(g);if(k<.86)return vec3(0.);
        vec2 o=vec2(h(g+1.7),h(g+3.1))-.5;float d=length(f-o*.6);return mix(vec3(1.,.85,.7),vec3(.7,.85,1.),h(g+5.))*smoothstep(.09,0.,d)*(.6+.4*sin(clock*2.+k*40.));}
      void main(){
        vec3 c;
        vec2 q=(vUv-vec2(.5,.62))*vec2(aspect,1.);
        if(mode>1.5){
          // Deep field: drifting nebula with two layers of stars.
          vec2 p=vUv*vec2(aspect,1.)*3.+vec2(0.,clock*.02);
          float neb=fbm(p*1.2+fbm(p*.7+clock*.01)*1.5);
          c=mix(vec3(.01,.015,.04),vec3(.12,.16,.36),smoothstep(.35,.85,neb))+vec3(.32,.14,.36)*smoothstep(.62,.95,fbm(p*2.3-3.))*.6;
          c+=stars(vUv*vec2(aspect,1.)*900.+vec2(0.,clock*14.),14.)+stars(vUv*vec2(aspect,1.)*600.+vec2(0.,clock*6.),20.)*.6;
        }else if(mode>.5){
          // Hyperspace: streaks rushing out of the vanishing point in depth.
          float a=atan(q.y,q.x),r=length(q);
          float al=(a+3.1416)/6.2832*240.,lane=floor(al),seed=h(vec2(lane,7.));
          float thin=smoothstep(.42,.0,abs(fract(al)-.5));
          float run=fract(.32/max(r,.02)*(.5+seed*.5)-clock*(.7+seed*1.1)+seed*9.);
          float streak=smoothstep(.0,.05,run)*smoothstep(.55,.05,run)*step(.5,seed)*thin;
          vec3 tint=mix(vec3(.35,.49,1.),vec3(1.,.79,.55),h(vec2(lane,3.)));
          c=tint*streak*smoothstep(.03,.3,r)*(.35+r*1.2)+vec3(.22,.08,.4)*exp(-r*6.)*.34+vec3(.005,.009,.027);
        }else {
          vec2 st=vUv;
          if(lensField.z>0.){
            vec2 d=(vUv-lensField.xy)/lensField.zw;
            float d2=dot(d,d);
            float blend=1.-smoothstep(9.,32.,d2);
            st-=d*lensField.zw*(3.8*blend/max(1.,d2));
          }
          c=pow(texture2D(map,st).rgb,vec3(contrast))*grade*ready*(1.05+vLift*.35);
        }
        // A grazing orbital limb at scene depth. Reconstruct the sunlit
        // hemisphere only inside the disc, leaving the flight lane clear.
        if(horizon.w>.5&&mode<1.5){
          vec2 orbit=(vUv-.5)*vec2(aspect,1.)*horizon.x;
          orbit.x*=horizon.y;
          orbit-=vec2(horizon.z*.5+.21,.055+.085*sin(clock*.071));
          float distanceToLimb=length(orbit)-.41;
          vec3 atmosphere=mix(vec3(.15,.48,1.),vec3(.52,.16,1.),smoothstep(-.18,.29,orbit.y));
          if(distanceToLimb<0.){
            vec2 xy=orbit/.41;
            vec3 normal=vec3(xy,sqrt(max(0.,1.-dot(xy,xy))));
            vec2 uv=vec2(atan(normal.x,normal.z)+clock*.012,asin(clamp(normal.y,-1.,1.)));
            float wind=fbm(uv*4.);
            float billow=fbm(uv*vec2(7.,14.)+wind*3.);
            float ocean=smoothstep(.43,.71,billow);
            float sun=max(0.,dot(normal,normalize(vec3(-.7,.64,-.48))));
            vec3 surface=mix(vec3(.012,.044,.14),vec3(.41,.62,.82),ocean);
            if(horizon.w>1.5){
              float city=smoothstep(.80,.97,n(uv*195.))*smoothstep(.53,.66,wind);
              surface+=.19*smoothstep(.5,.68,fbm(uv*38.+billow*4.));
              c=vec3(1.,.54,.19)*city*.62*(1.-sun);
            }else c=vec3(0.);
            c+=surface*(.042+sun*.8)+atmosphere*pow(1.-normal.z,4.)*.48;
          }
          // Inclined ice belt. Occlude the far half behind the planet
          // and attenuate the dust where it passes through the umbra.
          vec2 belt=mat2(.935,.355,-.355,.935)*orbit;
          float band=length(belt*vec2(1.,5.5));
          if(band>.483&&band<.719&&(distanceToLimb>0.||belt.y<0.)){
            float grain=n(vec2(band*168.,17.));
            float ice=(.08+.24*grain+.15*sin(100.*band))*(.73+.27*sin(321.*band));
            ice*=smoothstep(.483,.524,band)*(1.-smoothstep(.665,.719,band));
            ice*=smoothstep(.004,.009,abs(band-.605));
            vec3 dust=mix(vec3(.29,.45,.74),vec3(1.,.65,.44),smoothstep(.53,.66,band));
            c=mix(c,dust,clamp(ice*(.61+.39*abs(belt.x)),0.,.46));
          }
          float limb=abs(distanceToLimb);
          vec2 sunrise=orbit-vec2(-.347,.218);
          float flare=length(sunrise);
          c+=vec3(.79,.64,1.)*(1.8*exp(-flare*67.)+.24*exp(-flare*14.)+.65*exp(-abs(sunrise.y)*500.-abs(sunrise.x)*11.));
          float dawn=.26+.74*smoothstep(-.25,.23,orbit.y);
          c+=dawn*(atmosphere*(.57*exp(-limb*35.)+.13*exp(-limb*9.))+vec3(.87,.98,1.)*exp(-limb*295.));
        }
        float edge=smoothstep(0.,.12,vUv.x)*smoothstep(1.,.88,vUv.x)*smoothstep(0.,.1,vUv.y)*smoothstep(1.,.9,vUv.y);
        gl_FragColor=vec4(c*pow(1.-dim,2.2)*mix(.2,1.,edge),1.);
        #include <colorspace_fragment>
      }`,
  });
  const reliefPlane = new THREE.PlaneGeometry(1, 1, COARSE?48:80, COARSE?48:80);
  const backPlane = new THREE.Mesh(reliefPlane, backMaterial);
  backPlane.renderOrder = -10; backPlane.frustumCulled = false; depth.add(backPlane);
  const lanes=warpLanes(backMaterial.uniforms.clock);
  const haze=warpHaze();
  backPlane.add(lanes);lanes.visible=false;
  // The stage 2 nebula is drawn once into a texture instead of every frame.
  let nebulaTarget = null;
  function bakeNebula() {
    if (nebulaTarget) return nebulaTarget.texture;
    nebulaTarget = new THREE.WebGLRenderTarget(1024, 576, { colorSpace: THREE.SRGBColorSpace });
    const bakeCamera = new THREE.OrthographicCamera(-.5, .5, .5, -.5, 0, 2), bake = new THREE.Scene();
    const u = backMaterial.uniforms, saved = { mode: u.mode.value, aspect: u.aspect.value, dim: u.dim.value, relief: u.relief.value };
    u.mode.value = 2; u.aspect.value = 16 / 9; u.dim.value = 0; u.relief.value = 0;
    const sheet = new THREE.Mesh(quad, backMaterial); sheet.position.z = -1; bake.add(sheet);
    renderer.setRenderTarget(nebulaTarget); renderer.render(bake, bakeCamera); renderer.setRenderTarget(null);
    for (const [k, v] of Object.entries(saved)) u[k].value = v;
    return nebulaTarget.texture;
  }
  const stills = new Map();
  let videoTexture = null, backAspect = 16 / 9;
  function stageStill(n) {
    if (!stills.has(n)) stills.set(n, sprite('/Levels/stage' + n + '.jpg', 1024));
    return stills.get(n);
  }
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]], cornerHit = new THREE.Vector3(), backPlaneMath = new THREE.Plane(new THREE.Vector3(0, 0, 1), -BACK_Z);
  let skyMap,skyLevel;
  const anchorPoint=new THREE.Vector3(),projection=new THREE.Vector3();
  function placeBackdrop(core) {
    const n = stage >= 6 ? 3 : Math.max(1, Math.min(5, stage || 1));
    backMaterial.uniforms.clock.value = clock;
    backMaterial.uniforms.mode.value = useSky(level)?0:n === 1 ? 1 : 0;
    const look = LOOKS[stage >= 6 ? 6 : n] || LOOKS[3];
    backMaterial.uniforms.grade.value.set(...look.grade); backMaterial.uniforms.contrast.value = look.contrast;
    backMaterial.uniforms.relief.value = reduced.matches ? 0 : look.relief;
    const playing = backVideo && backVideo.readyState >= 2 && !backVideo.paused && backVideo.videoWidth > 0 && (backVideo.currentSrc || backVideo.src || '').includes('stage' + n + '.');
    // Stage one is a procedural field, with zero displacement. Interpolated
    // UVs on two triangles yield the same projection as the full relief grid.
    const warpField = backMaterial.uniforms.mode.value === 1;
    // Pixel-bound phones can keep a sharper hull by shading the visible
    // streaks only. The premium procedural field stays on the higher tier.
    lanes.visible=warpField&&(saver||reducedLayers||scale<.8)&&!reduced.matches;
    backPlane.geometry=lanes.visible?haze.geometry:(warpField||!backMaterial.uniforms.relief.value?quad:reliefPlane);
    backPlane.material=lanes.visible?haze.material:backMaterial;
    if (warpField) {
      backMaterial.uniforms.map.value = blank;
      backMaterial.uniforms.ready.value = 0;
      backAspect = 16 / 9;
    } else if(useSky(level)){
      if(skyLevel!==level){
        const image=sky(level);
        if(!skyMap){skyMap=new THREE.CanvasTexture(image);skyMap.colorSpace=THREE.SRGBColorSpace;}
        skyMap.needsUpdate=true;skyLevel=level;
      }
      const u=backMaterial.uniforms;
      u.map.value=skyMap;u.ready.value=1;u.grade.value.set(1,1,1);u.contrast.value=.8;u.dim.value=.23;
      backAspect=720/1024;
    }else if (n === 2) {
      backMaterial.uniforms.map.value = bakeNebula(); backAspect = 16 / 9; backMaterial.uniforms.ready.value = 1;
    } else if (playing) {
      if (!videoTexture) { videoTexture = new THREE.VideoTexture(backVideo); videoTexture.colorSpace = THREE.SRGBColorSpace; }
      backMaterial.uniforms.map.value = videoTexture; backAspect = backVideo.videoWidth / backVideo.videoHeight; backMaterial.uniforms.ready.value = 1;
    } else {
      const still = stageStill(n);
      backMaterial.uniforms.map.value = still.texture; backAspect = still.aspect; backMaterial.uniforms.ready.value = still.ready ? 1 : 0;
    }
    // Where the anchor of the footage should appear on screen.
    const anchorU = .5, anchorV = .5;
    ndc.set(0, 0);
    ray.setFromCamera(ndc, camera);
    const anchor = ray.ray.intersectPlane(backPlaneMath, anchorPoint);
    if (!anchor) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of corners) {
      ray.setFromCamera(ndc.set(x * 1.04, y * 1.04), camera);
      if (!ray.ray.intersectPlane(backPlaneMath, cornerHit)) continue;
      minX = Math.min(minX, cornerHit.x); maxX = Math.max(maxX, cornerHit.x); minY = Math.min(minY, cornerHit.y); maxY = Math.max(maxY, cornerHit.y);
    }
    let width = Math.max((anchor.x - minX) / anchorU, (maxX - anchor.x) / (1 - anchorU));
    width = Math.max(width, backAspect * Math.max((anchor.y - minY) / anchorV, (maxY - anchor.y) / (1 - anchorV))) * 1.06;
    const height = width / backAspect;
    const span=Math.max(1,maxY-minY);
    const detail=saver||reducedLayers||scale<.8?0:quality==='ultra'||quality==='high'?2:1;
    backMaterial.uniforms.horizon.value.set(height/span,level%2?1:-1,(maxX-minX)/span-Math.min(.66,Math.max(0,cssW/Math.max(1,cssH)-1)*.74),detail);
    const field=backMaterial.uniforms.lensField.value;
    field.set(0,0,0,0);
    if(core&&!core.warning&&!reduced.matches){
      const p=projection.set(gx(core.x),gy(core.y),0).project(camera);
      ray.setFromCamera(ndc.set(p.x,p.y),camera);
      if(ray.ray.intersectPlane(backPlaneMath,cornerHit)){
        const r=core.radius*(1-BACK_Z/camera.position.z);
        field.set(.5+(cornerHit.x-anchor.x)/width,.5+(cornerHit.y-anchor.y)/height,r*spread/width,r/height);
      }
    }
    backMaterial.uniforms.aspect.value = backAspect;
    backPlane.scale.set(width, height, 1);
    backPlane.position.set(anchor.x + (.5 - anchorU) * width, anchor.y + (.5 - anchorV) * height, BACK_Z);
  }

  // ---------- hazards and instruments on the plane ----------
  const flat = color => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
  const bar = (back, fill) => { const group = new THREE.Group(), a = new THREE.Mesh(quad, flat(back)), b = new THREE.Mesh(quad, flat(fill)); a.material.opacity = .72; group.add(a, b); group.visible = false; world.add(group); return { group, back: a, fill: b }; };
  const armorBar = bar(0x120c10, 0x35e06a), timeBar = bar(0x120c10, 0xffcc00), bossBar = bar(0x120c10, 0x35e06a);
  function placeBar(b, x, y, width, height, ratio, color) {
    b.group.visible = true; b.group.position.set(0, 0, 1);
    b.back.position.set(gx(x + width / 2), gy(y + height / 2), 0); b.back.scale.set(width + 3, height + 3, 1);
    const w = Math.max(.001, width * Math.max(0, Math.min(1, ratio)));
    b.fill.position.set(gx(x + width / 2) - (width - w) / 2, gy(y + height / 2), .5); b.fill.scale.set(w, height, 1); b.fill.material.color.set(color);
  }
  // Guardians and majors turn at 67% and 34%: two notches on the bar over the hull.
  const bossNotches = [.34, .67].map(at => { const mesh = new THREE.Mesh(quad, flat(0xf4f8ff)); mesh.userData.at = at; mesh.visible = false; bossBar.group.add(mesh); return mesh; });
  // Faint rails along the edges of the flight plane give the eye a vanishing line.
  const rails = [-1, 1].map(side => {
    const mesh = new THREE.Mesh(quad, additive(new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color(0xff9a4a) }, travel: { value: 0 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 tint;uniform float travel;varying vec2 vUv;
        void main(){float core=smoothstep(.5,.0,abs(vUv.x-.5));float dash=.55+.45*step(.5,fract(vUv.y*14.+travel));
          vec3 c=tint*core*core*dash*.5*smoothstep(0.,.08,vUv.y)*smoothstep(1.,.8,vUv.y);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*.4);}`,
    })));
    mesh.userData.side = side; mesh.frustumCulled = false; world.add(mesh); return mesh;
  });
  const lens=blackHole(THREE),coreRing=lens.root;
  coreRing.visible=false;world.add(coreRing);
  const burnWall = new THREE.Mesh(quad, additive(new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float clock;varying vec2 vUv;
      void main(){float edge=pow(vUv.x,1.6);float lick=.6+.4*sin(vUv.y*38.+clock*5.+sin(vUv.y*11.-clock*3.)*2.);
        vec3 c=vec3(1.,.42,.1)*edge*lick*.55+vec3(1.,.8,.4)*smoothstep(.06,0.,vUv.x)*.5;gl_FragColor=vec4(c,max(c.r,c.g)*.5);}`,
  })));
  burnWall.visible = false; world.add(burnWall);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), additive(new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(0x6fd8ff) }, power: { value: 0 } },
    vertexShader: 'varying vec3 vN;varying vec3 vV;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 tint;uniform float power;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.-abs(dot(vN,vV)),2.2);vec3 c=tint*(f*1.4+.08)*power;gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*.5);}',
  })));
  shield.visible = false; world.add(shield);
  const finishes={blue:0x4ce7ff,orange:0xff9738,purple:0xca73ff,elite:0xffe197};
  const finishColor=new THREE.Color();
  const wingTint=new THREE.Color(0x55ffcb);
  const wingShip=ships.take();
  const wingMarker=new THREE.Mesh(new THREE.CircleGeometry(9,3),new THREE.MeshBasicMaterial({color:wingTint}));
  wingMarker.rotation.z=Math.PI/2;
  // The wingmate wears the same shield, aegis, magnet and beam effects as the pilot.
  const wingShield=new THREE.Mesh(shield.geometry,shield.material.clone());
  wingShield.visible=false;world.add(wingShield);
  const wingAura={hp:null};
  wingShip.visible=wingMarker.visible=false;
  world.add(wingMarker);
  const playerShip = ships.take(); playerShip.visible = false; playerShip.renderOrder = 3;
  const driveTexture=softTexture((ctx,size)=>{
    for(let y=0;y<size;y++){
      const t=y/size,w=size*(.25+.16*Math.sin(5*t))*(1+.09*Math.cos(48*t));
      const g=ctx.createLinearGradient(size/2-w,0,size/2+w,0);
      for(const [p,c] of [[0,'#0077ff00'],[.3,'#589dffa1'],[.45,'white'],[.55,'white'],[.7,'#589dffa1'],[1,'#0077ff00']])g.addColorStop(p,c);
      ctx.globalAlpha=Math.min(1,t*15)*(1-t)**1.45;ctx.fillStyle=g;ctx.fillRect(0,y,size,1);
    }
  });
  const engines = [glowMesh(driveTexture),glowMesh(driveTexture)]; engines.forEach(m => { m.visible = false; m.renderOrder = 2; });
  const tide=new THREE.Mesh(new THREE.RingGeometry(.96,1,96),additive(new THREE.MeshBasicMaterial({color:0xffaa56,side:THREE.DoubleSide})))
  const tideGap={value:0}
  tide.material.onBeforeCompile=shader=>{
    shader.uniforms.tideGap=tideGap
    shader.fragmentShader='uniform float tideGap;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n if (abs(vUv.x*2.-1.)<tideGap) discard;')
  }
  tide.material.defines={USE_UV:''}
  world.add(tide);tide.visible=false
  const scan=softTexture((c,n)=>{
   const g=c.createLinearGradient(0,0,n,0)
   for(const [x,v] of [[0,'#ff7a28'],[.06,'#ff450022'],[.49,'#ff5300aa'],[.5,'#ffffff'],[.51,'#ff5300aa'],[.94,'#ff450022'],[1,'#ff7a28']])g.addColorStop(x,v)
   c.fillStyle=g;c.fillRect(0,0,n,n)
   for(let i=0;i<n;i+=12){c.fillStyle='#ffeaaa';c.fillRect(0,i,n*.09,3);c.fillRect(.91*n,i,n*.09,3)}
  },256)
  const warnings=[0,1].map(()=>{
    const marker=new THREE.Mesh(new THREE.PlaneGeometry(70,1280),new THREE.MeshBasicMaterial({map:scan,color:0xffffff,transparent:true,opacity:.32,depthWrite:false}));
    world.add(marker);marker.visible=false;return marker;
  });
  const satellites=Array.from({length:7},()=>{
    const ring=new THREE.Mesh(new THREE.RingGeometry(.77,1,32),additive(new THREE.MeshBasicMaterial({color:0xffcd70,side:THREE.DoubleSide})));
    ring.visible=false;world.add(ring);return ring;
  });
  const bossShip = ships.take(); bossShip.visible = false;
  const bossGlow = glows.take(); bossGlow.visible = false;

  // ---------- the boss's death (directive D-6; its timeline and family table are in boss-read.js) ----------
  // Everything it shows is made here, once: the hull's picture cut into pieces (six on a phone, eight
  // on a desktop), the lights of the cracks, the light of the one flash and the motes of cargo that
  // fly to the ship. Blasts, rings, chips and sparks come from the pools. The rules have already
  // removed the boss; this plays from the hit they left on `clear.impact`, by the rules' clock.
  const PIECES = COARSE ? 6 : 8;
  const pieceShapes = Array.from({ length: PIECES }, (_, i) => {
    const cols = PIECES > 6 ? 4 : 3, rows = Math.ceil(PIECES / cols), cx = i % cols, cy = Math.floor(i / cols);
    const geometry = new THREE.PlaneGeometry(1 / cols, 1 / rows), uv = geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k)) / cols, 1 - (cy + 1 - uv.getY(k)) / rows);
    geometry.setAttribute('side', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
    return geometry;
  });
  const lone = source => { const mesh = source.take(); mesh.visible = false; return mesh; };
  const deathPieces = pieceShapes.map(() => lone(ships));
  const deathCracks = Array.from({ length: 8 }, () => lone(glows));
  const deathMotes = Array.from({ length: 8 }, () => lone(glows));
  const deathLight = lone(glows);
  // Depth view (directive J-1): a boss's drone wing is announced before it exists (the 'vee' warning
  // names its columns). While the warning runs, five hulls fly in from the two sides to the places
  // above the far edge where the rules will make the drones when it ends; then these are hidden and
  // the rules' drones are there. Nothing the rules hold is moved.
  // The pilot's muzzle flash: two glows of its own, so a shot never grows a shared batch.
  const muzzleGlow = lone(glows), muzzleCore = lone(glows);
  const wingGhosts = Array.from({ length: 5 }, () => lone(ships));
  let wingFrom = -1, wingAt = -1;
  function wingEntry(b, tick, calm) {
    const w = b?.warning, on = deep && w?.mode === 'vee' && tick < w.at;
    if (!on) { if (wingAt >= 0) { for (const mesh of wingGhosts) mesh.visible = false; wingAt = -1; } return; }
    if (wingAt !== w.at) { wingAt = w.at; wingFrom = Number.isFinite(w.start) ? w.start : tick; }
    const k = clamp((tick - wingFrom) / Math.max(1, w.at - wingFrom), 0, 1), e = 1 - (1 - k) ** 3, record = sprite('/Sprites/enemyRed1.png', 256);
    for (let i = 0; i < wingGhosts.length; i++) {
      const mesh = wingGhosts[i], n = i - 2, side = n < 0 ? -1 : n > 0 ? 1 : (w.x < PW / 2 ? -1 : 1);
      const tx = clamp(w.x + n * 105, 32, PW - 32), ty = -45 - Math.abs(n) * 36 + 22;
      // Up the outside of the lane from the pilot's end, then in over the far edge: never over the field.
      const sx = PW / 2 + side * (PW / 2 + 70 + Math.abs(n) * 34), sy = 760 + Math.abs(n) * 70, fit = fitHull(record, 45, 45, false);
      const kx = k ** 2.6, ky = 1 - (1 - k) ** 1.6;
      mesh.visible = record.ready !== false;
      mesh.position.set(gx(calm ? tx : sx + (tx - sx) * kx), gy(calm ? ty : sy + (ty - sy) * ky), calm ? 0 : 50 * (1 - e));
      mesh.scale.set(fit.width, fit.height, 7);
      // Nose up the lane's side, then round through the inward turn to nose down, as the drones fly.
      mesh.rotation.set(0, calm ? 0 : side * Math.sin(k * Math.PI) * .6, calm ? 0 : -side * Math.PI * (1 - k ** 1.5));
      aimShip(mesh, record, rimColor, calm ? .2 * (1 - k) : 0);
    }
  }
  let death = null, fxRate = 1;
  function deathClear() {
    for (const mesh of deathPieces) mesh.visible = false;
    for (const mesh of deathCracks) mesh.visible = false;
    for (const mesh of deathMotes) mesh.visible = false;
    deathLight.visible = false;
  }
  // Returns the sequence while it runs (the frame then leaves the boss's hull and glow to it), else null.
  function deathFrame(state, calm) {
    const d = deathOf(state);
    if (!d) { if (death) { deathClear(); death = null; fxRate = 1; } return null; }
    if (!death || death.seq !== d.seq) {
      // Joined after the start (a resumed flight): what has already happened is not replayed.
      const fam = deathFamily(d.kind), late = d.age > 12;
      death = { seq: d.seq, kind: d.kind, fam, x: d.x, y: d.y, popped: late ? fam.pops : 0, flashed: late, rewarded: late, implode: 0, whole: false,
        record: d.kind === 'graviton' ? null : encounterHull(d.kind) || (d.art ? sprite('/Sprites/' + d.art, 512) : null) };
    }
    const fam = death.fam, t = d.age / 60, beat = deathBeat(t, fam.pops, calm), w = d.width, h = d.height, big = Math.max(w, h);
    const X = gx(d.x), Y = gy(d.y);
    // Time: the picture of the blast holds for the hit, then runs slow up to the flash. Effects only;
    // the rules, the ship and every shot keep their own time.
    fxRate = calm ? 1 : beat.hold ? .12 : t < DEATH.flash ? .55 + .45 * t / DEATH.flash : 1;
    death.implode = d.kind === 'graviton' && beat.hull ? Math.max(.001, Math.min(1, t / DEATH.breakAt)) : 0;
    // The hull, whole: it holds still for the hit, then shakes harder as the cracks spread and heats up.
    death.whole = !!death.record && beat.hull === 1;
    if (death.whole) {
      const fit = fitHull(death.record, w, h, false), shiver = calm || beat.hold ? 0 : beat.crack;
      bossShip.visible = bossGlow.visible = true;
      bossShip.position.set(X + Math.sin(clock * 61) * 2.2 * shiver, Y + Math.cos(clock * 53) * 1.6 * shiver, 0);
      bossShip.scale.set(fit.width, fit.height, 24);
      bossShip.rotation.set(.12, 0, Math.sin(clock * 38) * .035 * shiver);
      aimShip(bossShip, death.record, rimColor, .1 + .38 * beat.crack * beat.crack);
      shadow(d.x, d.y, w, h, 24);
      bossGlow.material.color.set(fam.tint); bossGlow.position.set(X, Y, -14); bossGlow.scale.set(w * (2.2 + .6 * beat.crack), h * (2.4 + .6 * beat.crack), 1);
    } else bossShip.visible = bossGlow.visible = false;
    // Cracks of light along the family's line; each becomes a burning hole when its explosion has gone off.
    for (let i = 0; i < deathCracks.length; i++) {
      const mesh = deathCracks[i], grow = clamp(beat.crack * fam.pops - i * .8, 0, 1);
      mesh.visible = beat.hull === 1 && i < fam.pops && grow > 0;
      if (!mesh.visible) continue;
      const at = chainPoint(fam, i, w, h), lit = i < death.popped;
      mesh.position.set(gx(d.x + at[0]), gy(d.y + at[1]), 14); mesh.material.color.set(lit ? fam.hot : fam.tint);
      mesh.scale.setScalar(big * (lit ? .2 : .07 + .09 * grow)); mesh.material.opacity = lit ? .9 : .5 + .4 * grow;
    }
    // The chain: small explosions walk the hull. They are local and tinted; the one bright flash comes after.
    while (death.popped < beat.pops) {
      const at = chainPoint(fam, death.popped++, w, h), x = gx(d.x + at[0]), y = gy(d.y + at[1]);
      burst(x, y, big * .3, fam.tint, .36); ring(x, y, 8, big * .34, fam.hot, .34);
      spray(x, y, calm ? 6 : 14, 230, fam.tint, 8, .5); if (!calm) shards(x, y, 30, 0x8794ad, 1);
      deckFlash(x, y, w * .5, fam.tint);
      if (!calm) { shake = Math.max(shake, .42); kickSize = .4; }
    }
    // A black hole has no hull to break: it draws its light in until it closes.
    if (d.kind === 'graviton' && beat.hull === 1 && !beat.hold && !calm) for (let n = 0; n < 3; n++) {
      const a = random() * 6.283, r = 150 + random() * 90;
      spark(X + Math.cos(a) * r, Y + Math.sin(a) * r, 2, -Math.cos(a) * r * 2.6, -Math.sin(a) * r * 2.6, 0, .36, 8, fam.tint, .2);
    }
    // The one flash, with its shockwave, its light on the deck and the shake.
    if (t >= DEATH.flash && !death.flashed) {
      death.flashed = true;
      ring(X, Y, 40, PW * .85, fam.wave, 1); wave(X, Y, PW * 1.3, fam.wave, 1.15);
      if (fam.style === 'bays' || fam.style === 'dark' || fam.style === 'cloak' || fam.style === 'implode') wave(X, Y, PW * .8, fam.tint, 1.5);
      spray(X, Y, calm ? 24 : 90, 440, fam.tint, 10, 1.1); spray(X, Y, calm ? 8 : 30, 260, fam.hot, 12, .8);
      if (!calm) shards(X, Y, fam.style === 'rock' ? 150 : 70, fam.style === 'rock' ? 0x6a3a22 : 0x8794ad, fam.style === 'rock' ? 16 : 8);
      if (fam.style === 'plates' && !calm) for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + .2;
        for (let n = 0; n < 6; n++) spark(X, Y, 4, Math.cos(a) * (220 + n * 70), Math.sin(a) * (220 + n * 70), 20, .9, 11, fam.hot, .9);
      }
      if (fam.style === 'segments' && !calm) for (let k = 1; k <= 3; k++) burst(X + (k % 2 ? 38 : -38), Y + k * big * .3, big * .3, fam.tint, .4 + k * .1);
      deckFlash(X, Y, big * 1.5, fam.hot);
      if (!calm) { shake = 1; kickSize = 1; }
    }
    deathLight.visible = beat.flash > .01;
    if (deathLight.visible) {
      deathLight.position.set(X, Y, 20); deathLight.material.color.set(fam.hot);
      deathLight.scale.setScalar(big * (2.4 + 2.6 * (1 - beat.flash))); deathLight.material.opacity = .82 * beat.flash;
    }
    // The hull, in pieces: each leaves from its own place, turning, lit at first and then cold.
    const apart = !!death.record && fam.pieces > 0 && beat.hull === 0 && !beat.done;
    for (let i = 0; i < deathPieces.length; i++) {
      const mesh = deathPieces[i]; mesh.visible = apart;
      if (!apart) continue;
      const pose = piecePose(i, PIECES, beat.apart, fam, w, h, calm), fit = fitHull(death.record, w, h, false), size = pose.scale * pose.alpha;
      if (size < .03) { mesh.visible = false; continue; }
      mesh.position.set(gx(d.x + pose.x), gy(d.y + pose.y), pose.lift);
      mesh.scale.set(fit.width * size, fit.height * size, 24);
      mesh.rotation.set(.12 + pose.turn * .28, pose.turn * .2, -pose.turn);
      aimShip(mesh, death.record, rimColor, Math.max(.06, .6 - beat.apart * 1.3));
      mesh.geometry = pieceShapes[i];
      if (!calm && pose.alpha > .5 && (tick + i) % 3 === 0) spark(mesh.position.x, mesh.position.y, pose.lift, (random() - .5) * 40, (random() - .5) * 40, 20, .4, 6, fam.tint);
    }
    // The reward beat: the cargo's light is drawn to the ship, and the ship answers when it lands.
    const p = state.player, flying = !!p && beat.draw > 0 && beat.draw < 1;
    for (let i = 0; i < deathMotes.length; i++) {
      const mesh = deathMotes[i], k = clamp(beat.draw * 1.5 - i * .06, 0, 1);
      mesh.visible = flying && k > 0 && k < 1;
      if (!mesh.visible) continue;
      const at = chainPoint(fam, i % fam.pops, w * 1.3, h * 1.3), sx = d.x + at[0], sy = d.y + at[1], tx = p.x + p.width / 2, ty = p.y + p.height / 2, e = k * k;
      mesh.position.set(gx(sx + (tx - sx) * e + Math.sin(k * Math.PI) * (i % 2 ? 60 : -60)), gy(sy + (ty - sy) * e), 10);
      mesh.material.color.set(i % 3 ? 0x7fe9ff : fam.hot); mesh.scale.setScalar(34 - 14 * k); mesh.material.opacity = Math.min(1, k * 6) * .9;
    }
    if (beat.reward && !death.rewarded) {
      death.rewarded = true;
      if (p) { const x = gx(p.x + p.width / 2), y = gy(p.y + p.height / 2); ring(x, y, 12, 96, 0x8bf8cf, .5); spray(x, y, calm ? 6 : 18, 150, 0x8bf8cf, 6, .5); }
    }
    return beat.done ? null : death;
  }
  // Laser beam: a hot core with a coloured sheath that crawls upward.
  const beamMaterial = () => additive(new THREE.ShaderMaterial({
    uniforms: { core: { value: new THREE.Color(0xffffff) }, tint: { value: new THREE.Color(0xff3a9a) }, clock: { value: 0 }, power: { value: 1 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 core,tint;uniform float clock,power;varying vec2 vUv;
      void main(){float x=abs(vUv.x-.5)*2.;float ripple=.75+.25*sin(vUv.y*60.-clock*40.)*sin(vUv.y*13.+clock*9.);
        float hot=smoothstep(.34,0.,x);float sheath=smoothstep(1.,.1,x)*ripple;float tip=smoothstep(1.,.97,vUv.y);
        vec3 c=(core*hot*1.6+tint*sheath)*power*(1.-tip*.8)*smoothstep(0.,.03,vUv.y);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*.6);}`,
  }));
  const beam = new THREE.Mesh(quad, beamMaterial()); beam.visible = false; beam.frustumCulled = false; beam.renderOrder = 4; world.add(beam);
  const beamGlow = glows.take(); beamGlow.visible = false;
  // Extraction: a tractor column over the ship.
  const tractor = new THREE.Mesh(quad, beamMaterial()); tractor.visible = false; tractor.frustumCulled = false; world.add(tractor);
  tractor.material.uniforms.core.value.set(0xd8fff6); tractor.material.uniforms.tint.value.set(0x3affd0);
  const magnetRing = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 64, 1, 0, Math.PI * 1.6), additive(new THREE.MeshBasicMaterial({ color: 0xffc94a, side: THREE.DoubleSide })));
  magnetRing.visible = false; world.add(magnetRing);
  // Hangar hologram pad: glowing rings, a soft disc and a light cone under the menu ship.
  const pad = new THREE.Group(); pad.visible = false; world.add(pad);
  const padRingA = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 72), additive(new THREE.MeshBasicMaterial({ color: 0x5fe3f2, side: THREE.DoubleSide, opacity: .9 })));
  const padRingB = new THREE.Mesh(new THREE.RingGeometry(.62, .66, 72, 1, 0, Math.PI * 1.55), additive(new THREE.MeshBasicMaterial({ color: 0xa8f6ff, side: THREE.DoubleSide, opacity: .8 })));
  const padRingC = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.14, 72, 1, 0, Math.PI * .7), additive(new THREE.MeshBasicMaterial({ color: 0xff9a3a, side: THREE.DoubleSide, opacity: .7 })));
  const padTint=new THREE.Color(),tints={common:0xd7e1ef,uncommon:0x42fc9c,rare:0x398aff,epic:0xff9c37,sheet:0xc35aff};
  const padDisc = new THREE.Mesh(new THREE.CircleGeometry(.95, 48), additive(new THREE.ShaderMaterial({
    uniforms: { tint: { value: padTint }, clock: { value: 0 } },
    vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 tint;uniform float clock;varying vec2 q;void main(){float r=length(q);float grid=step(.92,fract(r*9.-clock*.6))*.25;float a=(1.-smoothstep(.0,.95,r))*.35+grid*(1.-r);gl_FragColor=vec4(tint*a,a);}',
  })));
  const padCone = new THREE.Mesh(new THREE.CylinderGeometry(.55, .95, 1, 48, 1, true), additive(new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { tint: { value: padTint }, clock: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 tint;uniform float clock;varying vec2 vUv;void main(){float a=pow(1.-vUv.y,1.6)*.22*(.85+.15*sin(vUv.x*60.+clock*3.));gl_FragColor=vec4(tint*a,a);}',
  })));
  padCone.rotation.x = -Math.PI / 2; padCone.position.z = .5;
  pad.add(padDisc, padRingA, padRingB, padRingC, padCone);
  pad.rotation.x=-1.17;
  const markers=new THREE.InstancedMesh(quad,additive(new THREE.MeshBasicMaterial({color:0x88e8ff,side:THREE.DoubleSide,opacity:.83})),72);
  for(let j=0;j<72;j++){
    const a=j*Math.PI/36;
    markers.setMatrixAt(j,new THREE.Matrix4().makeRotationZ(a).scale(new THREE.Vector3(j%6?.045:.14,.016,1)).setPosition(Math.cos(a)*1.09,Math.sin(a)*1.09,.02));
  }
  pad.add(markers);
  let padYaw = 0, padYawTarget = 0;
  const wingMagnet = new THREE.Mesh(magnetRing.geometry, magnetRing.material); wingMagnet.visible = false; world.add(wingMagnet);
  const wingBeam = new THREE.Mesh(quad, beamMaterial()); wingBeam.visible = false; wingBeam.frustumCulled = false; wingBeam.renderOrder = 4; world.add(wingBeam);
  const wingTractor = new THREE.Mesh(quad, tractor.material); wingTractor.visible = false; wingTractor.frustumCulled = false; world.add(wingTractor);
  const gemMap=new THREE.CanvasTexture(shardArt());
  gemMap.colorSpace=THREE.SRGBColorSpace;
  const gemMaterial=new THREE.MeshBasicMaterial({map:gemMap,transparent:true,depthWrite:false});
  const gems=spriteBatch(world,quad,gemMaterial,3);
  const shafts=spriteBatch(world,quad,additive(new THREE.MeshBasicMaterial({map:boltMap})),4);
  const halos=spriteBatch(world,quad,additive(new THREE.MeshBasicMaterial({map:glowMap})),2);
  const hostileMap=new THREE.CanvasTexture(hostileArt());
  hostileMap.colorSpace=THREE.SRGBColorSpace;
  const lances=spriteBatch(world,quad,new THREE.MeshBasicMaterial({map:hostileMap,transparent:true,depthWrite:false}),6);
  const shotBatches=[gems,shafts,halos,lances];
  // Flight rules v13: rings, hazards, lanes, parts and the rest of a boss's state (boss-fx3d.js).
  const fx=bossFx3d(THREE,world,quad,{renderer,scene,camera,gx:x=>gx(x),gy:y=>gy(y),spread:()=>spread,cover:()=>deep?[reach.x*2.8,reach.y*2.8]:null,rim:()=>rimColor,ships,glows,aimShip,fitHull,hull:encounterHull,
    ring:(...a)=>ring(...a),wave:(...a)=>wave(...a),spray:(...a)=>spray(...a)});
  const fade=(color,k)=>(Math.round((color>>16&255)*k)<<16)|(Math.round((color>>8&255)*k)<<8)|Math.round((color&255)*k);
  // One flush per material, including both pilots' spread and plasma volleys.

  // ---------- desktop depth view (J-1): the lane's frame and the world around it ----------
  // Dressing only. The rules' field is the same flat 720 x 1280 plane; every threat is still
  // drawn where the state has it, on that plane. Built once, for a fine pointer: a phone never
  // enters this view and does not hold these objects.
  const DECK_Z = -70;
  const desktop = typeof matchMedia === 'function' ? matchMedia(DESKTOP_QUERY) : null;
  const finePointer = typeof matchMedia === 'function' ? matchMedia('(pointer:fine)') : null;
  let deep = false, wantDeep = false;
  // What the camera sees of the play plane at rest: half extents in field units.
  const reach = { x: 1200, y: 760, midY: 0 };
  const dress = COARSE ? null : buildDressing();
  function buildDressing() {
    const plain = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
    const size = { value: new THREE.Vector2(720, 1280) }, tint = { value: new THREE.Color(0xff9a4a) }, flow = { value: 0 };
    const onPlane = new THREE.Group(), scenery = new THREE.Group();
    onPlane.visible = scenery.visible = false; world.add(onPlane); depth.add(scenery);
    // A thin line where the rules' field ends, brighter at the corners.
    const frame = new THREE.Mesh(quad, additive(new THREE.ShaderMaterial({
      uniforms: { tint, size, flow, pad: { value: 80 } }, vertexShader: plain,
      fragmentShader: `uniform vec3 tint;uniform vec2 size;uniform float flow,pad;varying vec2 vUv;
        void main(){
          vec2 p=(vUv-.5)*(size+2.*pad),q=abs(p)-size*.5;
          float d=max(q.x,q.y);
          float corner=step(-70.,q.x)*step(-70.,q.y);
          float along=q.x>q.y?p.y:p.x;
          float dash=mix(.45+.55*step(.5,fract(along/52.+flow)),1.,corner);
          float line=(1.-smoothstep(1.,3.2,abs(d)))*(.4+.6*corner)*dash;
          float halo=d>0.?exp(-d/20.)*.15:exp(d/46.)*.045;
          vec3 c=tint*(line+halo);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*.4);}`,
    })));
    frame.frustumCulled = false; frame.position.z = -2; onPlane.add(frame);
    // A faint deck under the lane: the layer the ships' shadows fall on.
    const deck = new THREE.Mesh(quad, additive(new THREE.ShaderMaterial({
      uniforms: { tint, size, flow }, vertexShader: plain,
      fragmentShader: `uniform vec3 tint;uniform vec2 size;uniform float flow;varying vec2 vUv;
        void main(){
          vec2 p=vUv*size;p.y+=flow*96.;
          vec2 g=abs(fract(p/96.)-.5);
          float grid=smoothstep(.478,.5,max(g.x,g.y));
          vec2 e=min(vUv,1.-vUv)*size;
          float a=(grid*.075+.02)*smoothstep(0.,200.,min(e.x,e.y));
          vec3 c=tint*a;gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))*.4);}`,
    })));
    deck.frustumCulled = false; deck.position.z = DECK_Z; deck.renderOrder = -2; onPlane.add(deck);
    // Beyond the far edge. A phone's view ends at that edge, so what has not entered the field yet
    // is shown here through a haze: it is seen arriving, not read early (the J contract).
    const veilMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: plain,
      fragmentShader: `varying vec2 vUv;
        void main(){float side=smoothstep(0.,.14,vUv.x)*smoothstep(1.,.86,vUv.x);
          float a=smoothstep(.03,.7,vUv.y)*.62*side;gl_FragColor=vec4(vec3(.01,.016,.035)*a,a);}`,
    });
    veilMaterial.blending = THREE.CustomBlending; veilMaterial.blendSrc = THREE.OneFactor; veilMaterial.blendDst = THREE.OneMinusSrcAlphaFactor;
    veilMaterial.blendSrcAlpha = THREE.OneFactor; veilMaterial.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; veilMaterial.premultipliedAlpha = true;
    const veil = new THREE.Mesh(quad, veilMaterial); veil.frustumCulled = false; veil.renderOrder = 7; onPlane.add(veil);
    // Soft blobs on the deck under every hull.
    const shadows = spriteBatch(world, quad, new THREE.MeshBasicMaterial({ map: glowMap, color: 0x000000, transparent: true, depthWrite: false, opacity: .62 }), -1);
    // A beam is two crossed sheets, so it has a height when seen at a pitch.
    const fin = source => { const m = new THREE.Mesh(quad, source.material); m.visible = false; m.frustumCulled = false; m.renderOrder = 4; m.rotation.y = Math.PI / 2; world.add(m); return m; };
    const beamFin = fin(beam), wingFin = fin(wingBeam);
    // Debris tumbling past above and below the play plane. Above it, only outside the lane.
    const DEBRIS = 60, rock = new THREE.InstancedMesh(rockShapes[4], new THREE.MeshStandardMaterial({ map: regolith, vertexColors: true, flatShading: true, roughness: .95, metalness: .05 }), DEBRIS);
    rock.frustumCulled = false; rock.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scenery.add(rock);
    const shade = new THREE.Color(), white = new THREE.Color(0xffffff), bits = [];
    for (let i = 0; i < DEBRIS; i++) {
      const above = i % 4 === 0, k = above ? .3 + random() * .22 : .16 + random() * .3;
      bits.push({ above, z: above ? 70 + random() * 230 : -110 - random() * 470, x: random(), side: random() < .5 ? -1 : 1, y: random(), speed: (above ? .08 : .028) + random() * .05,
        size: above ? 6 + random() * 12 : 9 + random() ** 2 * 30, axis: new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize(), angle: random() * 6.283, spin: .15 + random() * .7 });
      rock.setColorAt(i, shade.setRGB(k * 1.06, k, k * .9));
    }
    // Far traffic: convoys of running lights on lanes well below, to either side.
    // Each convoy is three freighters in line: a dark hull with a lit edge, which stands out against a
    // bright backdrop as a shape, an engine glow astern and a running light at the bow, which stand out
    // against a dark one.
    const PER = 6, SHIPS = 3, convoys = [];
    const lights = new THREE.InstancedMesh(quad, additive(new THREE.MeshBasicMaterial({ map: boltMap })), PER * 6);
    lights.frustumCulled = false; lights.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scenery.add(lights);
    const hullMap = softTexture((c, s) => {
      // Top view of a freighter, nose up: a wedge bow, a boxed hold, two engine pods.
      c.translate(s / 2, 0); c.lineJoin = 'round';
      c.beginPath(); c.moveTo(0, s * .05); c.lineTo(s * .16, s * .3); c.lineTo(s * .3, s * .4); c.lineTo(s * .3, s * .74); c.lineTo(s * .4, s * .8); c.lineTo(s * .4, s * .95); c.lineTo(s * .16, s * .95); c.lineTo(s * .12, s * .86);
      c.lineTo(-s * .12, s * .86); c.lineTo(-s * .16, s * .95); c.lineTo(-s * .4, s * .95); c.lineTo(-s * .4, s * .8); c.lineTo(-s * .3, s * .74); c.lineTo(-s * .3, s * .4); c.lineTo(-s * .16, s * .3); c.closePath();
      c.fillStyle = 'rgb(22,29,43)'; c.fill(); c.lineWidth = s * .03; c.strokeStyle = 'rgb(200,222,250)'; c.stroke();
      c.fillStyle = 'rgb(58,72,96)'; for (let i = 0; i < 3; i++) { c.fillRect(-s * .24, s * (.43 + i * .1), s * .2, s * .07); c.fillRect(s * .04, s * (.43 + i * .1), s * .2, s * .07); }
      c.fillStyle = 'rgb(255,236,190)'; c.fillRect(-s * .03, s * .2, s * .06, s * .05);
    }, 128);
    const hullMaterial = new THREE.MeshBasicMaterial({ map: hullMap, transparent: true, depthWrite: false });
    const hulls = new THREE.InstancedMesh(quad, hullMaterial, SHIPS * 6);
    hulls.frustumCulled = false; hulls.instanceMatrix.setUsage(THREE.DynamicDrawUsage); hulls.renderOrder = -1; scenery.add(hulls);
    for (let c = 0; c < 6; c++) {
      const color = [0x8fd8ff, 0xffc27a, 0xff7a5a, 0xbfffe0][c % 4];
      convoys.push({ side: c % 2 ? 1 : -1, x: random(), z: -300 - random() * 420, speed: (random() < .5 ? -1 : 1) * (.03 + random() * .04), phase: random(), gap: .12 + random() * .05, size: 70 + random() * 40 });
      for (let j = 0; j < PER; j++) lights.setColorAt(c * PER + j, shade.setHex(j % 2 ? color : 0xfff1d6).multiplyScalar(j % 2 ? 1 : .8));
      for (let j = 0; j < SHIPS; j++) hulls.setColorAt(c * SHIPS + j, shade.setHex(color).lerp(white, .55));
    }
    // The stage's planet, far beneath the lane: the lit limb of a globe drawn on one sheet, its horizon
    // under the near half of the lane, turning slowly and dim enough that nothing on the lane is lost
    // against it. It rises as the stage's quota fills, and gives way to the approach's own planet when
    // that takes over.
    const globeMaterial = new THREE.ShaderMaterial({
      uniforms: { land: { value: new THREE.Color(0x7a5a3a) }, sea: { value: new THREE.Color(0x0b1830) }, air: { value: new THREE.Color(0x8fc4ff) }, clock: { value: 0 }, show: { value: 1 } },
      transparent: true, depthWrite: false, vertexShader: plain,
      fragmentShader: `uniform vec3 land,sea,air;uniform float clock,show;varying vec2 vUv;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){return n(p)*.5+n(p*2.1)*.25+n(p*4.3)*.125+n(p*8.7)*.0625;}
        void main(){
          vec2 p=(vUv*2.-1.)/.84;float r=length(p);
          if(r>1.19)discard;
          float halo=smoothstep(1.19,1.,r)*smoothstep(.93,1.01,r);
          vec3 c=air*halo*.55;float a=halo*.6;
          if(r<1.){
            vec3 N=vec3(p,sqrt(1.-r*r));
            float lon=atan(N.x,N.z)+clock,lat=asin(N.y);
            float ground=fbm(vec2(lon*2.2,lat*3.4)+3.),cloud=fbm(vec2(lon*3.1+clock*.5,lat*5.2)+11.);
            vec3 face=mix(sea,land,smoothstep(.45,.57,ground));
            face=mix(face,vec3(.86,.92,1.),smoothstep(.56,.76,cloud)*.55);
            float lit=clamp(dot(N,normalize(vec3(-.25,.8,.55))),0.,1.);
            c=face*(.05+.95*lit)+air*pow(1.-N.z,3.)*(.25+.6*lit);
            a=1.;
          }
          gl_FragColor=vec4(c*show,a*show);
          #include <colorspace_fragment>
        }`,
    });
    globeMaterial.blending = THREE.CustomBlending; globeMaterial.blendSrc = THREE.OneFactor; globeMaterial.blendDst = THREE.OneMinusSrcAlphaFactor;
    globeMaterial.blendSrcAlpha = THREE.OneFactor; globeMaterial.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; globeMaterial.premultipliedAlpha = true;
    const planet = new THREE.Mesh(quad, globeMaterial); planet.frustumCulled = false; planet.renderOrder = -9; scenery.add(planet);
    let nearK = 0;
    const at = new THREE.Vector3(), turnQ = new THREE.Quaternion(), grow = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
    let drift = 0;
    return {
      shadows, beamFin, wingFin,
      show(on) { onPlane.visible = scenery.visible = on; if (!on) beamFin.visible = wingFin.visible = false; },
      update(dt, theme, calm, speed, thin, near = 0, approach = false) {
        tint.value.copy(rimColor); size.value.set(PW, PH); flow.value = calm ? 0 : travel * 2.2;
        frame.scale.set(PW + 160, PH + 160, 1);
        deck.visible = !thin; deck.scale.set(PW, PH, 1);
        veil.position.set(0, PH / 2 + 130, 9); veil.scale.set(PW + 260, 260, 1);
        const pace = calm ? .12 : 1; drift += dt * pace;
        const eye = camera.position.z, lane = PW / 2;
        for (let i = 0; i < DEBRIS; i++) {
          const b = bits[i], spanK = 1 - b.z / eye;
          b.y = (b.y + b.speed * dt * speed * pace) % 1; b.angle += b.spin * dt * pace;
          // Above the plane a rock stays clear of the lane, so it can never pass over a threat.
          // Below it too: a rock under the lane would read as one of the field's own asteroids.
          const x = b.side * (lane + 130 + b.size + b.x * Math.max(80, reach.x - lane - 160)) * (b.above ? 1 : spanK);
          at.set(x, reach.midY + (1 - b.y * 2) * reach.y * spanK * 1.18, b.z);
          stamp.compose(at, turnQ.setFromAxisAngle(b.axis, b.angle), grow.setScalar(b.size));
          rock.setMatrixAt(i, stamp);
        }
        rock.count = thin ? 24 : DEBRIS; rock.instanceMatrix.needsUpdate = true;
        for (let c = 0; c < convoys.length; c++) {
          // In the outer quarter of the view, clear of the lane and of the instrument panels beside it.
          const v = convoys[c], spanK = 1 - v.z / eye, x = v.side * Math.max(lane + 190, reach.x * (.76 + .2 * v.x)) * spanK;
          const way = Math.sign(v.speed), long = v.size * 1.7;
          for (let j = 0; j < SHIPS; j++) {
            const y = (((v.phase + drift * v.speed + j * v.gap * way) % 1) + 1) % 1, cy = reach.midY + (1 - y * 2) * reach.y * spanK * 1.2;
            // Travel up the screen is the texture's own way up; the other way the hull is turned round.
            at.set(x, cy, v.z); stamp.compose(at, way < 0 ? turnQ.identity() : turnQ.setFromAxisAngle(zAxis, Math.PI), grow.set(v.size, long, 1));
            hulls.setMatrixAt(c * SHIPS + j, stamp);
            at.set(x, cy + way * long * .62, v.z + 1); stamp.compose(at, turnQ.identity(), grow.set(v.size * .7, v.size * 1.1, 1)); lights.setMatrixAt(c * PER + j * 2 + 1, stamp);
            at.set(x, cy - way * long * .3, v.z + 1); stamp.compose(at, turnQ.identity(), grow.set(v.size * .2, v.size * .3, 1)); lights.setMatrixAt(c * PER + j * 2, stamp);
          }
        }
        lights.visible = hulls.visible = !thin; lights.instanceMatrix.needsUpdate = hulls.instanceMatrix.needsUpdate = true;
        const g = globeMaterial.uniforms, rim = STAGES[Math.max(0, Math.min(6, theme | 0))].rim;
        g.air.value.setHex(rim); g.land.value.setHex(rim).multiplyScalar(.42).addScalar(.06); g.sea.value.setRGB(.03, .07, .14);
        g.clock.value += dt * pace * .006;
        nearK += (Math.max(0, Math.min(1, near)) - nearK) * Math.min(1, dt * 1.5);
        g.show.value += ((approach || thin ? 0 : .5) - g.show.value) * Math.min(1, dt * 2.2);
        planet.visible = g.show.value > .01;
        const deepK = 1 - (BACK_Z + 60) / eye, span = 4300, radius = span * .42, top = reach.midY - reach.y * deepK * (.3 - .22 * nearK);
        planet.position.set(lane * .5, top - radius, BACK_Z + 60); planet.scale.set(span, span, 1);
      },
    };
  }
  const allBatches = dress ? [...shotBatches, dress.shadows] : shotBatches;
  function shadow(cx, cy, w, h, lift = 0) {
    if (!deep) return;
    const drop = (lift - DECK_Z) * .5, soft = 1.5 + lift / 260;
    dress.shadows.add(gx(cx) + drop * .62, gy(cy) - drop * .74, DECK_Z + 1, w * soft, h * soft);
  }
  // A blast lights the deck under it.
  function deckFlash(x, y, size, color) {
    if (!deep) return;
    const mesh = blasts.take(); mesh.material.map = glowMap; mesh.material.color.set(color);
    mesh.position.set(x, y, DECK_Z + 2); mesh.rotation.z = 0;
    effects.push({ mesh, pool: blasts, life: 0, span: .5, update(t) { mesh.scale.setScalar(size * (1.6 + 2.4 * t)); mesh.material.opacity = .42 * (1 - t) ** 2; } });
  }

  // ---------- state ----------
  let PW = 390, PH = 700, cssW = 0, cssH = 0, cssLeft = -1, cssTop = -1;
  let spread=1;
  const gx = x => (x - PW / 2)*spread, gy = y => PH / 2 - y;
  const base = { distance: 1000, targetY: 0 };
  const target = new THREE.Vector3(), rimColor = new THREE.Color(0xff9a4a);
  let last = 0, clock = 0, travel = 0, shake = 0, warp = 0, stage = 0, lastFrame = 0, running = false, loop = 0;
  const enemies = new Map(), shots = new Map(), hostile = new Map(), pickups = new Map(), loot = new Map(), rockets = new Map();
  let level = 0, novaSeq = 0, finalStatus = null, flightClock = 0, paceAt = 0;
  const pilot = { x: 0, y: 0, bank: 0, pitch: 0, hp: null, seen: false, shots: null, muzzle: 0 };
  let bossState = null, showcaseShip = null;

  // Where the scenery and the instrument clusters may stand: measured on the rest pose.
  function measure(width, height) {
    depthPose(camera, base, null, PW, PH, true);
    const left = planePoint(camera, -1, 0, hit)?.x ?? -1200, right = planePoint(camera, 1, 0, hit)?.x ?? 1200;
    const top = planePoint(camera, 0, 1, hit)?.y ?? 760, bottom = planePoint(camera, 0, -1, hit)?.y ?? -760;
    reach.x = Math.max(PW / 2, (right - left) / 2); reach.y = Math.max(PH / 2, (top - bottom) / 2); reach.midY = (top + bottom) / 2;
    // The lane's footprint on screen, with room for the camera's follow: the HUD keeps outside it.
    const lane = laneBounds(camera, width, height, PW, PH, 58), body = document.body.style;
    body.setProperty('--lane-l', Math.round(cssLeft + lane.left) + 'px');
    body.setProperty('--lane-r', Math.round(cssLeft + lane.right) + 'px');
  }
  function fitCamera(width, height) {
    if (deep) {
      // The field keeps its shape at every aspect; the world fills the rest of the window.
      spread = 1;
      Object.assign(base, fitDepth(camera, width, height, PW, PH));
      measure(width, height);
      return;
    }
    // A desktop window never stretches the field (J-6). Other landscape screens keep the wide layout.
    spread=running&&width>height&&!desktop?.matches?Math.min(2.75,width/height*1.55):1;
    camera.aspect = width / height; camera.fov = FOV; camera.updateProjectionMatrix();
    const corner = new THREE.Vector3();
    const pose = (distance, targetY) => {
      target.set(0, targetY, 0);
      camera.position.set(0, targetY - Math.sin(TILT) * distance, Math.cos(TILT) * distance);
      camera.up.set(0, 1, 0); camera.lookAt(target); camera.updateMatrixWorld(true);
    };
    const edge = (x, y) => corner.set(x, y, 0).project(camera);
    const settle = distance => {
      // Rest the near edge of the plane on the bottom of the screen; spare room goes under the HUD.
      let targetY = 0;
      for (let i = 0; i < 12; i++) { pose(distance, targetY); const bottom = edge(0, -PH / 2).y; targetY += (-.97 - bottom) * -.5 * PH * .5; }
      pose(distance, targetY);
      return targetY;
    };
    // Wide screens fit the portrait field by height, which used to put its far edge
    // (where bosses fight) behind the HUD. Keep the HUD's band clear there, plus
    // room for a boss's raised hull. Portrait phones are width-bound: unchanged.
    const top = width / height > .75 ? .985 - Math.min(.3, 2 * 150 / height) : .985;
    let lo = 50, hi = 20000;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2; settle(mid);
      const fits = Math.abs(edge(PW*spread / 2, -PH / 2).x) <= .97 && edge(0, PH / 2).y <= top && Math.abs(edge(PW*spread / 2, PH / 2).x) <= .97;
      if (fits) hi = mid; else lo = mid;
    }
    base.distance = hi; base.targetY = settle(hi);
  }
  let pitch=0,bank=0;
  function poseCamera(dt,focus,state) {
    const turn=reduced.matches||!state?0:Math.min(1,(state.stage-1)*.24);
    const heading=(state?.tick||0)/370+(state?.stage||0)*1.72;
    const blend=1-Math.exp(-dt*1.45);
    pitch+=(turn*(.13*Math.sin(heading)-.04)-pitch)*blend;
    bank+=(turn*Math.cos(heading*.67)*.085-bank)*blend;
    const reach=base.distance*(1+Math.abs(bank)*.87+Math.abs(pitch)*.32);
    const sway = pilot.seen ? (pilot.x - PW / 2) / PW : 0;
    shake = Math.max(0, shake - dt * 2.6); warp = Math.max(0, warp - dt * .9);
    const jolt = reduced.matches ? 0 : shake * shake * 9 * shakeScale();
    const mix=focus?.mix||0;
    const fov=FOV+warp*5-mix*FOV*.27;if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    target.set(sway * PW * .03 + (random() - .5) * jolt, base.targetY + (random() - .5) * jolt, 0);
    if(mix){target.x+=(gx(focus.x)-target.x)*mix*.66;target.y+=(gy(focus.y)-target.y)*mix*.67;}
    camera.position.set(target.x + sway * PW * .07+bank*reach, base.targetY - Math.sin(TILT+pitch) * reach, Math.cos(TILT+pitch) * reach);
    camera.up.set(reduced.matches ? 0 : sway * .035+bank*.54, 1, 0); camera.lookAt(target); camera.updateMatrixWorld(true);
    lightView.value.copy(keyDirection).transformDirection(camera.matrixWorldInverse);
    particleMaterial.uniforms.lens.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  // The depth camera: a slight follow of the ship, a small kick on a heavy hit, a pull-back while
  // a boss is on the field. All of it is dropped under reduced motion; the pointer is mapped
  // through whatever pose this leaves, so aiming is exact in every case.
  const motion = { x: 0, y: 0, kick: 0, boss: 0, roll: 0, focus: null };
  let kickSize = 1, kickSide = 1;
  function poseDepth(dt, focus, state, calm, encounter) {
    const ease = 1 - Math.exp(-dt * 3), slow = 1 - Math.exp(-dt * 1.3);
    const sx = pilot.seen ? Math.max(-1, Math.min(1, (pilot.x - PW / 2) / (PW / 2))) : 0, sy = pilot.seen ? Math.max(-1, Math.min(1, (pilot.y - PH / 2) / (PH / 2))) : 0;
    motion.x += (sx - motion.x) * ease; motion.y += (sy - motion.y) * ease;
    shake = Math.max(0, shake - dt * 2.6); warp = Math.max(0, warp - dt * .9);
    motion.kick = shake * shake * kickSize * shakeScale(); motion.roll = kickSide * motion.kick * .012;
    motion.boss += ((encounter ? 1 : 0) - motion.boss) * slow;
    const mix = focus?.mix || 0;
    if (mix) { motion.focus ??= { x: 0, y: 0, mix: 0 }; motion.focus.x = gx(focus.x); motion.focus.y = gy(focus.y); motion.focus.mix = mix; }
    else if (motion.focus) motion.focus.mix = 0;
    const fov = DEPTH.fov + (calm ? 0 : warp * 4);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    depthPose(camera, base, motion, PW, PH, calm);
    lightView.value.copy(keyDirection).transformDirection(camera.matrixWorldInverse);
    particleMaterial.uniforms.lens.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  // A seam's shot (src/seam.js): from the pose play left the camera in, aim at the shot's focus,
  // close in, tilt forward and roll. Only existing objects move; nothing is built for a shot.
  const shotAim = new THREE.Vector3(), shotRest = new THREE.Vector3();
  function poseShot(shot, cam) {
    const rest = planePoint(camera, 0, 0, shotRest); if (!rest) return;
    const from = camera.position, reach = from.distanceTo(rest) * cam.zoom, tilt = Math.atan2(rest.y - from.y, from.z) + cam.tilt, keep = 1 - cam.to;
    shotAim.set(rest.x + (gx(shot.x) - rest.x) * cam.to, rest.y + (gy(shot.y) - rest.y) * cam.to, 0);
    camera.position.set(shotAim.x + (from.x - rest.x) * keep, shotAim.y - Math.sin(tilt) * reach, Math.cos(tilt) * reach);
    camera.up.set(camera.up.x + cam.roll, 1, 0); camera.lookAt(shotAim); camera.updateMatrixWorld(true);
    lightView.value.copy(keyDirection).transformDirection(camera.matrixWorldInverse);
  }
  // Reading geometry after the HUD is changed forces synchronous layout.
  // ResizeObserver also handles the dock changing size without a window resize.
  let dirty=true;
  const invalidate=()=>{dirty=true;};
  if(typeof ResizeObserver==='function')new ResizeObserver(invalidate).observe(host);
  window.addEventListener('resize',invalidate);
  window.visualViewport?.addEventListener('resize',invalidate);
  // The depth view follows the desktop layout's own media query and the "Flight view" setting.
  desktop?.addEventListener?.('change',invalidate);
  onSettings(invalidate);
  function chooseView() {
    wantDeep = !!dress && running && flightView({ width: window.innerWidth, height: window.innerHeight, fine: !!finePointer?.matches, view: settings.view }) === 'depth';
    return wantDeep !== deep;
  }
  function setView(on) {
    deep = on;
    document.body.classList.toggle('flight-depth', on);
    dress?.show(on);
    if (!on) { document.body.style.removeProperty('--lane-l'); document.body.style.removeProperty('--lane-r'); }
    motion.x = motion.y = motion.kick = motion.boss = motion.roll = 0;
  }
  function resize(width, height) {
    if(fittedDpr!==(window.devicePixelRatio||1))refit=true;
    if(running&&!dirty&&!refit&&cssW&&width===PW&&height===PH&&typeof ResizeObserver==='function')return true;
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    dirty=false;
    const viewChanged = chooseView();
    const sized = refit || rect.width !== cssW || rect.height !== cssH || width !== PW || height !== PH;
    const changed = sized || viewChanged;
    if (rect.left !== cssLeft || rect.top !== cssTop || changed) {
      cssLeft = rect.left; cssTop = rect.top;
      Object.assign(canvas.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
    }
    if (changed) {
      const projectionChanged=viewChanged||rect.width!==cssW||rect.height!==cssH||width!==PW||height!==PH;
      cssW = rect.width; cssH = rect.height; PW = width; PH = height;
      if(viewChanged)setView(wantDeep);
      // A change of view alone keeps the drawing buffer: nothing is reallocated and no frame is lost.
      if(sized)fitBuffer();
      if(projectionChanged)fitCamera(rect.width, rect.height);
      // In the depth view the star streaks cover the whole window, not only the lane.
      if(deep)streakMaterial.uniforms.extent.value.set(reach.x / 1.25, Math.max(PH / 2, reach.y / 1.2));
      else streakMaterial.uniforms.extent.value.set(PW / 2, PH / 2);
    }
    return true;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
  // Pointer to play plane: unprojected through the camera exactly as it was posed for the last frame.
  function toWorld(clientX, clientY) {
    if (!cssW) return null;
    return planePoint(camera, (clientX - cssLeft) / cssW * 2 - 1, 1 - (clientY - cssTop) / cssH * 2, hit);
  }
  function toGame(clientX, clientY) {
    if (!api.active || !running) return null;
    const point = toWorld(clientX, clientY);
    if (!point) return null;
    return { x: Math.max(0, Math.min(PW, point.x/spread + PW / 2)), y: Math.max(0, Math.min(PH, PH / 2 - point.y)) };
  }

  // ---------- entity bookkeeping ----------
  const keyOf = item => Number.isSafeInteger(item.id) ? item.id : item;
  const assetOf = item => { const source = item.asset || item.img?.src || ''; return source.slice(source.lastIndexOf('/') + 1); };
  const inside = r => r.cx > 0 && r.cx < PW && r.cy > 0 && r.cy < PH;
  let tick = 0;
  function sync(list, map, enter, update, leave) {
    for (const item of list || []) {
      const key = keyOf(item);
      let record = map.get(key);
      if (!record) { record = enter(item); map.set(key, record); }
      record.tick = tick; update(record, item);
    }
    for (const [key, record] of map) if (record.tick !== tick) { leave(record); map.delete(key); }
  }
  function clear(map, leave) { for (const record of map.values()) leave(record, true); map.clear(); }

  // Something to do a moment later (the next blast of a chain). Run by the frame, on the stage's clock.
  const pending = [];
  function later(delay, run) { if (pending.length < 24) pending.push({ at: clock + delay, run }); }
  function enemyEnter(item) {
    const asset = assetOf(item), record = { asset, hp: item.hp, flash: 0, spin: 0, cx: 0, cy: 0, size: 0, px: null };
    if (asset.startsWith('rogue') || item.rogue || item.isRogue) {
      record.kind = 'lava'; record.mesh = lavas.take(); record.glow = glows.take(); record.glow.material.color.set(0xff5a14);
    } else if (asset.startsWith('enemy')) {
      record.kind = 'ship'; record.mesh = ships.take(); record.sprite = sprite('/Sprites/' + asset, 256);
    } else {
      record.kind = 'rock'; record.mesh = rocks.take(); record.grey = asset.includes('Grey');
      record.mesh.geometry = rockShapes[Math.floor(random() * rockShapes.length)];
      record.mesh.material.color.set(record.grey ? 0x9aa6b4 : 0xb07a52);
      record.mesh.rotation.set(random() * 6, random() * 6, random() * 6);
    }
    record.axis = new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize(); record.turn = .6 + random() * 2.2;
    // Depth view (directive J-1): a hull the rules bring in over the far edge arrives with a streak from
    // the nearer side and banks out of the turn. Its place is the rules' from its first frame: only its
    // roll and the streak are added.
    record.entry = deep && record.kind === 'ship' && item.y + item.height <= 4 && !calmMotion(settings, reduced) ? 1 : 0;
    if (record.entry) {
      const cx = item.x + item.width / 2, cy = item.y + item.height / 2, side = cx < PW / 2 ? -1 : 1; record.side = side;
      for (let i = 1; i <= 9; i++) { const k = i / 9; spark(gx(cx) + side * k * k * 330, gy(cy) + k * 46 - k * k * 90, 6 + k * 40, -side * 60 * k, 0, 0, .16 + .035 * i, 15 - k * 7, 0x9fd8ff, 1.5); }
    }
    return record;
  }
  function enemyUpdate(record, item, dt) {
    const cx = item.x + item.width / 2, cy = item.y + item.height / 2;
    const vx = record.px === null ? 0 : cx - record.px; record.px = cx;
    record.cx = cx; record.cy = cy; record.size = Math.max(item.width, item.height);
    if (Number.isFinite(item.hp) && Number.isFinite(record.hp) && item.hp < record.hp) {
      record.flash = 1; spray(gx(cx), gy(cy + item.height * .3), 5, 150, record.kind === 'rock' ? 0xffd9a0 : 0xffb070, 5, .3);
    }
    record.hp = item.hp; record.flash = Math.max(0, record.flash - dt * 6);
    const mesh = record.mesh;
    mesh.position.set(gx(cx), gy(cy), 0);
    shadow(cx, cy, item.width, item.height);
    if (record.kind === 'rock') {
      mesh.scale.setScalar(record.size * .56); mesh.rotateOnAxis(record.axis, record.turn * dt);
      mesh.material.emissive.setScalar(record.flash * .8);
    } else if (record.kind === 'lava') {
      mesh.scale.setScalar(record.size * .5); mesh.rotateOnAxis(record.axis, record.turn * dt);
      mesh.material.uniforms.clock.value = clock; mesh.material.uniforms.flash.value = record.flash;
      record.glow.position.set(gx(cx), gy(cy), -4); record.glow.scale.setScalar(record.size * 2.3 * (1 + .08 * Math.sin(clock * 9)));
      if (random() < .8) spark(gx(cx) + (random() - .5) * record.size * .5, gy(cy) + (random() - .5) * record.size * .5, 0, (random() - .5) * 30, (random() - .5) * 30, 20 + random() * 40, .5 + random() * .4, record.size * .28, random() < .5 ? 0xff7a1c : 0xffc24a, .6);
    } else {
      const fit = fitHull(record.sprite, item.width, item.height, false);
      mesh.scale.set(fit.width, fit.height, Math.min(item.width, item.height) * .15);
      record.spin += (Math.max(-1, Math.min(1, vx * .35)) - record.spin) * .12;
      if (record.entry) record.entry = Math.max(0, record.entry - dt * 2.4);
      mesh.rotation.set(.1 * Math.sin(clock * 2 + cx * .01), record.spin * .7 + .12 * Math.sin(clock * 1.6 + cy * .02) - (record.entry ? record.side * record.entry * record.entry * 1.15 : 0), 0);
      // A suicide drone flashes three times a second; with reduced motion it holds a steady glow.
      aimShip(mesh, record.sprite, rimColor, item.blink ? Math.max(record.flash, calmMotion(settings,reduced) ? .32 : .62 * (.5 + .5 * Math.sin(clock * 18.85))) : record.flash);
      if (item.blink) halos.add(gx(cx), gy(cy), -2, item.width * 2.1, item.height * 2.1, 0xff3a2a);
    }
  }
  function enemyLeave(record, silent) {
    (record.kind === 'rock' ? rocks : record.kind === 'lava' ? lavas : ships).give(record.mesh);
    if (record.glow) glows.give(record.glow);
    if (silent || !inside(record)) return;
    const x = gx(record.cx), y = gy(record.cy), size = record.size;
    if (record.kind === 'ship') {
      // Each class of hull dies its own way (directive D-8): a small one pops, a medium one breaks up,
      // a large one goes in a chain of three. Debris is a few chips from the pool, gone within a second.
      const cls = hullClass(size);
      if (cls === 'small') { burst(x, y, size * 1.7, 0xffffff, .3); ring(x, y, size * .25, size * 1.1, 0x9fd8ff, .32); spray(x, y, 10, 220, 0x9fd8ff, 7, .45); }
      else if (cls === 'medium') {
        burst(x, y, size * 2.1, 0xffffff); deckFlash(x, y, size, 0x9fd8ff); ring(x, y, size * .3, size * 1.5, 0x9fd8ff);
        spray(x, y, 16, 260, 0x9fd8ff, 8, .6); shards(x, y, size * .6, 0x8794ad, 4);
      } else {
        burst(x - size * .22, y + size * .1, size * 1.2, 0xffe2b0, .3); spray(x - size * .22, y, 8, 200, 0xffb65c, 7, .4);
        later(.09, () => { burst(x + size * .24, y - size * .08, size * 1.3, 0xffe2b0, .32); spray(x + size * .24, y, 8, 200, 0xffb65c, 7, .4); });
        later(.19, () => { burst(x, y, size * 2.3, 0xffffff, .5); deckFlash(x, y, size * 1.3, 0xffc27a); ring(x, y, size * .3, size * 1.9, 0xffd9a0, .55); spray(x, y, 22, 300, 0x9fd8ff, 9, .7); shards(x, y, size * .7, 0x8794ad, 7); });
      }
      return;
    }
    burst(x, y, size * 2.1, record.kind === 'lava' ? 0xffd0a0 : 0xffffff);
    deckFlash(x, y, size, 0xffc27a);
    ring(x, y, size * .3, size * 1.5, 0xffc27a);
    spray(x, y, 16, 260, 0xffb65c, 8, .6);
    shards(x, y, size, record.kind === 'lava' ? 0x3a1c12 : record.grey ? 0x9aa6b4 : 0xb07a52, size > 40 ? 7 : 4);

  }
  function boltEnter(color, heat) {
    return () => {
      const mesh = bolts.take(), halo = glows.take();
      mesh.material.color.set(heat); halo.material.color.set(color); mesh.renderOrder = 4;
      return { mesh, halo, cx: 0, cy: 0, color, fresh: true };
    };
  }
  function boltLeave(record, silent) { if(record.basic)return !silent && inside(record); bolts.give(record.mesh); glows.give(record.halo); return !silent && inside(record); }

  // ---------- frame ----------
  function show() { if (canvas.style.display !== 'block') canvas.style.display = 'block'; }
  function step(now) {
    const dt = last ? Math.min((now - last) / 1000, .05) : .016; last = now; clock += dt;
    const mood = STAGES[Math.max(0, Math.min(6, stage))];
    travel += dt * (reduced.matches ? .02 : .12 * mood.speed * (1 + warp * 5));
    streakMaterial.uniforms.travel.value = travel; streakMaterial.uniforms.tint.value.set(mood.streak);
    streakMaterial.uniforms.stretch.value = (reduced.matches ? .2 : mood.speed) * (1 + warp * 4);
    rimColor.set(mood.rim); rim.color.copy(rimColor);
    for (const rail of rails) {
      rail.visible = running && !deep; rail.position.set(rail.userData.side * (PW / 2 + 3), 0, -2); rail.scale.set(7, PH, 1);
      rail.material.uniforms.tint.value.copy(rimColor); rail.material.uniforms.travel.value = travel * 9;
    }
    // Shed layers with high overdraw before dropping the whole renderer.
    // Keep the streak shader, ship detail, pickups and all hazard effects.
    const thin=running&&(saver||reducedLayers||scale<.8);
    for (let i=0;i<farRocks.length;i++) {
      const mesh=farRocks[i];
      mesh.visible=!thin||i<3;
      if(!mesh.visible)continue;
      const u = mesh.userData; u.y = (u.y + u.speed * dt * mood.speed * (1 + warp * 4)) % 1;
      const wide = 1 - u.z / 900;
      mesh.position.set(u.x * (deep ? reach.x * .92 : PW * .6) * wide, (1 - u.y * 2) * PH * .75 * wide, u.z); mesh.scale.setScalar(u.size); mesh.rotateOnAxis(u.axis, u.spin * dt);
    }
    for (let i=0;i<dustSheets.length;i++) {
      const sheet=dustSheets[i];
      sheet.visible=!thin||(i===0&&scale>.51);
      if(!sheet.visible)continue;
      const u = sheet.userData, wide = 1 - u.z / 700;
      // The depth view shows the whole window's width of each sheet; its grain keeps its scale.
      const across = deep ? Math.max(PW * 1.9, reach.x * 2.3) : PW * 1.9;
      sheet.position.set(0, deep ? reach.midY : 0, u.z); sheet.scale.set(across * wide, PH * 1.9 * wide, 1);
      if (dress) sheet.material.map.repeat.x = sheet.material.map.repeat.y * across / (PW * 1.9);
      sheet.material.map.offset.y += u.speed * dt * mood.speed * (1 + warp * 5) * (reduced.matches ? .1 : 1);
      sheet.material.color.set(mood.streak);
      // Spread over the whole window the sheets would wash the scene out: thinner there.
      if (deep) sheet.material.color.multiplyScalar(.5);
    }
    for (let i=0;i<clouds.length;i++) {
      const mesh=clouds[i];
      mesh.visible=!thin||i<2;
      if(!mesh.visible)continue;
      const u = mesh.userData; u.y = (u.y + u.speed * dt * mood.speed * (1 + warp * 4)) % 1;
      const wide = 1 - u.z / 900;
      mesh.position.set(u.x * (deep ? reach.x * .95 : PW * .7) * wide, (1 - u.y * 2) * PH * 1.1 * wide, u.z); mesh.scale.set(u.size, u.size * 1.5, 1);
      mesh.material.color.set(mood.rim); mesh.material.opacity = u.shade;
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i]; e.life += dt * fxRate;
      if (e.life >= e.span) { e.pool.give(e.mesh); effects.splice(i, 1); } else e.update(e.life / e.span, dt * fxRate);
    }
    for (let i = pending.length - 1; i >= 0; i--) if (clock >= pending[i].at) pending.splice(i, 1)[0].run();
    stepParticles(dt * fxRate);
    return dt;
  }
  function frame(state) {
    if (!api.active) return;
    if (!resize(state.width, state.height)) return;
    if (!running) {
      pad.visible = false; running = true; flightClock = performance.now(); paceAt = 0; showcaseShip = null; launchAt = 0; depth.visible = true; canvas.style.zIndex = '1'; renderer.setClearColor(0x05060b,1); document.body.classList.add('stage-3d'); last = 0;
      // The view is chosen now that a flight is on: the desktop depth camera, or the flat one.
      dirty = true; resize(state.width, state.height);
      // Normally done in the hub or behind the launch (prepare). This is the last moment before play.
      if (!warmed) warm();
    }
    if (warmWanted) warm(); else if (warmExtra) warmAlone();
    show(); tick++; lastFrame = performance.now();
    const lvl = state.level || state.stage;
    if (state.stage !== stage || lvl !== level) {
      // Bright backdrops are dimmed so ships, rocks and shots stay readable.
      backMaterial.uniforms.dim.value = STAGES[Math.max(0, Math.min(6, state.stage))].dim;
      if (level) { warp = 1; wave(gx(pilot.x), gy(pilot.y), Math.max(PW, PH) * 1.2, STAGES[Math.max(0, Math.min(6, state.stage))].rim, 1.1); }
      stage = state.stage; level = lvl;
    }
    if (Number.isFinite(state.novaSeq) && state.novaSeq !== novaSeq) {
      if (novaSeq || state.novaSeq === 1) { wave(gx(pilot.x), gy(pilot.y), Math.max(PW, PH) * 1.6, 0xffe27a, 1); ring(gx(pilot.x), gy(pilot.y), 30, 600, 0xfff2c0, .8); burst(gx(pilot.x), gy(pilot.y), 500, 0xffe9a0, .6); }
      novaSeq = state.novaSeq;
    }
    const wall = paceAt ? Math.min(.25, (lastFrame - paceAt) / 1000) : 0; paceAt = lastFrame;
    // A seam's shot: where the ship and the camera are this frame. Still under reduced motion.
    const shot = state.shot && !state.shot.still && !calmMotion(settings, reduced) ? state.shot : null, staged = shot ? shotPose(shot.kind, shot.k, shot.side) : null;
    if (staged) warp = Math.max(warp, staged.warp);
    const dt = step(lastFrame);
    if (wall && lastFrame - flightClock > (COARSE?800:400)) watchPace(wall);
    if(!api.active)return;

    if (dress) dress.shadows.begin();
    // Player
    const p = state.player;
    if (p) {
      const cx = p.x + p.width / 2, cy = p.y + p.height / 2;
      const vx = pilot.seen ? cx - pilot.x : 0, vy = pilot.seen ? cy - pilot.y : 0;
      pilot.x = cx; pilot.y = cy; pilot.seen = true;
      pilot.bank += (Math.max(-1, Math.min(1, vx / 9)) - pilot.bank) * .16;
      pilot.pitch += (Math.max(-1, Math.min(1, vy / 9)) - pilot.pitch) * .16;
      const record = sprite(p.image, 512);
      playerShip.visible = !(p.hurt && Math.floor(clock * 14) % 2);
      const lift = state.departure!==undefined ? 40+state.departure*120 : state.extract ? state.extract.progress ** 3 * 40 : 0;
      // Drawn a little larger than its hit area, so near misses really are misses.
      const fit = fitHull(record, p.width * PILOT_SCALE, p.height * PILOT_SCALE, true);
      playerShip.position.set(gx(cx), gy(cy), lift);
      playerShip.scale.set(fit.width, fit.height, fit.bodyW * .15);
      if(state.teleport){
        playerShip.scale.x*=Math.max(.008,1-state.teleport*2.4);
        playerShip.scale.y*=1+state.teleport*2.4;
        playerShip.visible=state.teleport<.54;
      }
      playerShip.rotation.set(-pilot.pitch * .28, pilot.bank * .75, -pilot.bank * .1);
      if (staged) {
        // The ship leaves its place for the shot's focus (a planet's limb, a gate's mouth), or arrives from it.
        const at = playerShip.position, move = staged.ship, fx = gx(shot.x), fy = gy(shot.y), heading = Math.atan2(at.x - fx, fy - at.y);
        playerShip.rotation.x += move.pitch; playerShip.rotation.y += move.roll; playerShip.rotation.z += heading * move.turn;
        at.set(at.x + (fx - at.x) * move.to, at.y + (fy - at.y) * move.to, lift + move.z);
        playerShip.scale.multiplyScalar(move.scale);
      }
      if (playerShip.visible && !(staged && staged.ship.to > .5)) shadow(cx, cy, fit.bodyW, fit.bodyH, lift);
      if (Number.isFinite(p.hp) && pilot.hp !== null) {
        // The depth camera's kick is full only for a heavy hit (8% of the hull or more).
        if (p.hp < pilot.hp) { kickSize = pilot.hp - p.hp >= Math.max(2, (p.maxHP || 20) * .08) ? 1 : .4; kickSide = cx < PW / 2 ? 1 : -1; shake = 1; spray(gx(cx), gy(cy), 14, 240, 0xff8a5a, 7, .5); }
        if (p.hp > pilot.hp) ring(gx(cx), gy(cy), 20, 110, 0x6fffae, .6);
      }
      const power = aura(shield, pilot, p.hp, state.immuneSeconds>0||state.buffs?.shield > 0, dt);
      const finish=state.hullLevel>=10?finishes.elite:finishes[state.color];
      // The hull is lit by its own muzzle flash for a moment after each shot.
      aimShip(playerShip, record, finish?finishColor.set(finish).multiplyScalar(1.7):rimColor, Math.max(0, power - .9) * .6 + pilot.muzzle * .14);
      shield.position.copy(playerShip.position); shield.scale.setScalar(p.width * .78 * (staged ? staged.ship.scale : 1));
      const thrust = 1 - pilot.pitch * .35 + (state.departure||0)*2.5, flick = .85 + .15 * Math.sin(clock * 47);
      const size = staged ? staged.ship.scale : 1, tailFit = staged ? { ...fit, bodyW: fit.bodyW * size, bodyH: fit.bodyH * size } : fit;
      engines.forEach((glow, i) => {
        const at = enginePoint(playerShip, record, tailFit, i ? 1 : -1), length = p.width * size * (finish?1.6:1.15) * thrust * flick;
        glow.visible = playerShip.visible; glow.material.color.set(state.buffs?.overdrive ? 0x7dffb0 : (finish||0x74c8ff));
        const rz = staged ? playerShip.rotation.z : 0; glow.rotation.z = rz;
        glow.position.set(at.x + Math.sin(rz) * length * .38, at.y - Math.cos(rz) * length * .38, at.z - 2); glow.scale.set(p.width * size * .42 * flick, length, 1);
        if (!state.teleport&&!reduced.matches&&(!saver||tick%2===0)) spark(at.x + (random() - .5) * 4, at.y, at.z - 1, (random() - .5) * 26 - vx * 6, -170 - random() * 120, -10, .22 + random() * .16, 7 + random() * 5, state.buffs?.overdrive ? 0x58ff9a : 0x4aa8ff, .4);
      });
      if (p.bars) {
        const ratio = p.hp / Math.max(1, p.maxHP), blink = Math.floor(clock * 10) % 2;
        const under = cy + fit.bodyH * .5 + 20;   // clear of the hull and its exhaust
        placeBar(armorBar, p.x + 8, under, p.width - 16, 5, ratio, ratio <= .35 ? (blink ? 0xff3a2a : 0x8a1408) : ratio <= .7 ? 0xffa02a : 0x35e06a);
        placeBar(timeBar, p.x + 8, under + 8, p.width - 16, 3, Math.min(1, p.time / 100), p.time <= 15 ? (Math.floor(clock * 4) % 2 ? 0xff3a2a : 0xaa1408) : 0xffcc00);
      } else { armorBar.group.visible = false; timeBar.group.visible = false; }
      // Magnet field and extraction column.
      magnetRing.visible = state.buffs?.magnet > 0;
      if (magnetRing.visible) { magnetRing.position.set(gx(cx), gy(cy), -1); magnetRing.scale.setScalar(p.width * (1.05 + .06 * Math.sin(clock * 6))); magnetRing.rotation.z = clock * 2.4; magnetRing.material.opacity = .5; }
      tractor.visible = Boolean(state.extract);
      if (state.extract) {
        const k = state.extract.progress;
        tractor.position.set(gx(cx), gy(cy) + PH * .5, -2); tractor.scale.set(p.width * (1.4 - k * .6), PH, 1);
        tractor.material.uniforms.clock.value = clock; tractor.material.uniforms.power.value = .35 + k * .9;
        if (random() < .7) spark(gx(cx) + (random() - .5) * p.width * 1.2, gy(cy) - p.height * .4, 4, 0, 420 + random() * 300, 0, .5, 9 + random() * 6, 0x7fffe0, .3);
        if (Math.floor(clock * 3) !== Math.floor((clock - dt) * 3)) ring(gx(cx), gy(cy), p.width * 1.6, p.width * .5, 0x7fffe0, .33);
      }
      if (state.status === 'death' && finalStatus !== 'death') {
        // The ship goes out the moment it is lost, not when the report arrives.
        finalStatus = 'death'; playerShip.visible = shield.visible = tractor.visible = magnetRing.visible = false; engines.forEach(m => { m.visible = false; });
        armorBar.group.visible = timeBar.group.visible = false;
        const x = gx(cx), y = gy(cy);
        for (let i = 0; i < 5; i++) burst(x + (random() - .5) * 60, y + (random() - .5) * 60, 130 + random() * 110, 0xffffff, .5 + random() * .4);
        ring(x, y, 20, 340, 0xffb070, .8); wave(x, y, PW, 0xff8a4a, .9); spray(x, y, 70, 400, 0xff9a4a, 9, 1); shards(x, y, 90, 0x55606e, 10); shake = 1;
      } else if (state.status === 'death') {
        // The loss is drawn for the length of its shot now: the hull stays gone while the wreck burns.
        playerShip.visible = shield.visible = false; engines.forEach(m => { m.visible = false; });
      }
    }
    wingShip.visible=wingMarker.visible=Boolean(state.ally);
    if(state.ally){
      const ally=state.ally,record=sprite(ally.image,512);
      const fit=fitHull(record,ally.width*PILOT_SCALE,ally.height*PILOT_SCALE,true);
      const acx=ally.x+ally.width/2,acy=ally.y+ally.height/2;
      const lift=ally.extract?ally.extract.progress**3*40:0;
      wingShip.position.set(gx(acx),gy(acy),lift);
      wingShip.scale.set(fit.width,fit.height,fit.bodyW*.14);
      shadow(acx,acy,fit.bodyW,fit.bodyH,lift);
      const power=aura(wingShield,wingAura,ally.hp,ally.immuneSeconds>0||ally.buffs?.shield>0,dt);
      aimShip(wingShip,record,wingTint,Math.max(ally.hurt?.45:0,Math.max(0,power-.9)*.6));
      wingShield.position.copy(wingShip.position);wingShield.scale.setScalar(ally.width*.78);
      wingMarker.position.set(wingShip.position.x,wingShip.position.y-ally.height*.68,2);
      wingMagnet.visible=ally.buffs?.magnet>0;
      if(wingMagnet.visible){wingMagnet.position.set(gx(acx),gy(acy),-1);wingMagnet.scale.setScalar(ally.width*(1.05+.06*Math.sin(clock*6+1)));wingMagnet.rotation.z=-clock*2.4;}
      wingBeam.visible=Boolean(ally.beam);
      if(ally.beam){
        const [heat,color]=weaponColor('laser',ally.beam.level||1),top=-40,from=ally.y+6,height=from-top,u=wingBeam.material.uniforms;
        u.core.value.set(heat);u.tint.value.set(color);u.clock.value=clock;u.power.value=.75+.1*Math.sin(clock*50+2);
        wingBeam.position.set(gx(ally.beam.x),gy(from-height/2),2);wingBeam.scale.set(ally.beam.width*2.6,height,1);
      }
      if(dress){const fin=dress.wingFin;fin.visible=deep&&wingBeam.visible;if(fin.visible){fin.position.copy(wingBeam.position);fin.scale.set(ally.beam.width*1.5,wingBeam.scale.y,1);}}
      wingTractor.visible=Boolean(ally.extract);
      if(ally.extract){wingTractor.position.set(gx(acx),gy(acy)+PH*.5,-2);wingTractor.scale.set(ally.width*(1.4-ally.extract.progress*.6),PH,1);}
    }else{wingShield.visible=wingBeam.visible=wingMagnet.visible=wingTractor.visible=false;wingAura.hp=null;if(dress)dress.wingFin.visible=false;}

    // Enemies, shots and pickups
    for(const batch of shotBatches)batch.begin();
    sync(state.enemies, enemies, enemyEnter, (r, e) => enemyUpdate(r, e, dt), enemyLeave);
    basicShots.count=0;
    sync(state.bullets, shots, b => {
      if(!b.kind||b.kind==='blaster')return {basic:true,color:0x62efff};
      const [heat,color]=weaponColor(b.kind,b.level||1);
      return {fresh:true,plasma:b.kind==='plasma',heat,color};
    }, (r,b)=>{
      r.cx=b.x+b.width/2;r.cy=b.y+b.height/2;
      const x=gx(r.cx),y=gy(r.cy);
      if(r.basic){
        if(basicShots.count<basicShots.instanceMatrix.count){
          stamp.makeScale(48,80,1).setPosition(x,gy(r.cy+8),2);
          basicShots.setMatrixAt(basicShots.count++,stamp);
        }else shafts.add(x,y,2,26,62,r.color);
        return;
      }
      const glow=r.plasma||!(saver||scale<.8||(COARSE&&quality==='auto'));
      if(r.fresh){
        r.fresh=false;
        if(glow&&!reduced.matches)burst(x,gy(r.cy+14),r.plasma?70:34,r.color,.12);
      }
      if(r.plasma){
        const size=b.width*1.6*(1+.12*Math.sin(clock*30+r.cx));
        halos.add(x,y,1,size,size,r.heat);
        halos.add(x,y,0,size*2.4,size*2.4,r.color);
        if(!reduced.matches&&random()<.6)spark(x,y,1,(random()-.5)*60,-60,0,.25,b.width*.5,r.color,.5);
      }else{
        const angle=-Math.atan2(b.vx||0,-(b.vy||-1));
        const lv=Math.min(3,b.level||1);
        shafts.add(x,y,1,20+6*lv,56+6*lv,r.heat,angle);
        if(glow)halos.add(x,y,0,26+8*lv,64+8*lv,r.color,angle);
      }
    }, r=>{
      if(!inside(r)||r.cy<=6||!r.plasma&&COARSE&&shots.size>=24)return;
      spray(gx(r.cx),gy(r.cy),r.plasma?16:7,r.plasma?260:190,r.color,r.plasma?9:6,.28);
      if(!reduced.matches)burst(gx(r.cx),gy(r.cy),r.plasma?90:44,0xffffff,.2);
    });
    // Muzzle flash, in the weapon's colour and larger with its level; the laser's is the beam's own glow.
    if(p){
      if(pilot.shots!==null&&state.shots>pilot.shots)pilot.muzzle=1;
      pilot.shots=state.shots;pilot.muzzle=Math.max(0,pilot.muzzle-dt*13);
      const lit=pilot.muzzle>0&&!state.beam;
      muzzleGlow.visible=muzzleCore.visible=lit;
      if(lit){
        const kind=state.weapon?.kind||'blaster',lv=Math.min(3,state.weapon?.level||1),tone=kind==='blaster'?0x62efff:weaponColor(kind,lv)[1];
        const size=(kind==='plasma'?64:kind==='spread'?58:44)+12*lv,k=reduced.matches?.5:pilot.muzzle,x=gx(p.x+p.width/2);
        muzzleGlow.material.color.set(fade(tone,k));
        muzzleGlow.position.set(x,gy(p.y-2),3);muzzleGlow.scale.set(size*(kind==='spread'?1.5:1)*(.6+.4*k),size*(.6+.4*k),1);
        muzzleCore.material.color.set(fade(0xffffff,k*.8));
        muzzleCore.position.set(x,gy(p.y+2),4);muzzleCore.scale.set(size*.4,size*.4,1);
      }
    }else muzzleGlow.visible=muzzleCore.visible=false;
    basicShots.visible=basicShots.count>0;
    if(basicShots.visible)basicShots.instanceMatrix.needsUpdate=true;
    // Homing missiles leave a smoke and flame trail.
    sync(state.missiles, rockets, boltEnter(0xffb02a, 0xfff2c0), (r, m) => {
      const cx = m.x + m.width / 2, cy = m.y + m.height / 2, angle = Math.atan2(m.vx || 0, -(m.vy || -1));
      r.cx = cx; r.cy = cy; r.fresh = false;
      r.mesh.position.set(gx(cx), gy(cy), 2); r.mesh.scale.set(16, 34, 1); r.mesh.rotation.z = -angle;
      r.halo.position.set(gx(cx), gy(cy), 1); r.halo.scale.setScalar(40);
      if (!reduced.matches) { spark(gx(cx) - Math.sin(angle) * 14, gy(cy) - Math.cos(angle) * 14, 1, (random() - .5) * 30, (random() - .5) * 30, 0, .45, 9, random() < .5 ? 0xffa03a : 0x8a8a96, .8); }
    }, (r, silent) => { if (boltLeave(r, silent)) { burst(gx(r.cx), gy(r.cy), 90, 0xffd27a, .3); spray(gx(r.cx), gy(r.cy), 12, 220, 0xffb04a, 7, .4); } });
    // Laser beam
    if (state.beam && p) {
      const [heat, color] = weaponColor('laser', state.beam.level || 1), top = -40, from = p.y + 6, height = from - top;
      beam.visible = beamGlow.visible = true;
      beam.material.uniforms.core.value.set(heat); beam.material.uniforms.tint.value.set(color); beam.material.uniforms.clock.value = clock;
      beam.material.uniforms.power.value = .9 + .1 * Math.sin(clock * 50);
      beam.position.set(gx(state.beam.x), gy(from - height / 2), 2); beam.scale.set(state.beam.width * 2.6, height, 1);
      beamGlow.material.color.set(color); beamGlow.position.set(gx(state.beam.x), gy(from), 3); beamGlow.scale.setScalar(state.beam.width * 4);
      for (const r of enemies.values()) if (Math.abs(r.cx - state.beam.x) < state.beam.width / 2 + r.size / 2 && r.cy < p.y && random() < .5) spark(gx(r.cx) + (random() - .5) * 10, gy(r.cy + r.size * .4), 4, (random() - .5) * 240, -random() * 160, 40, .3, 8, heat, 1);
    } else beam.visible = beamGlow.visible = false;
    if (dress) {
      const fin = dress.beamFin; fin.visible = deep && beam.visible;
      if (fin.visible) { fin.position.copy(beam.position); fin.scale.set(state.beam.width * 1.5, beam.scale.y, 1); }
    }
    // Loot shards
    // Shards glow and glint; a collected shard bursts into a cyan sparkle.
    sync(state.shards,loot,()=>({cx:0,cy:0,tint:0x50faff,spin:random()*6}), (r,c)=>{
      r.cx=c.x+c.width/2;r.cy=c.y+c.height/2;
      const pulse=Math.sin(clock*4+r.spin),size=c.sheet?110+7*pulse:66+2*pulse;
      const halo=c.sheet?180+20*pulse:78+14*pulse;
      gems.add(gx(r.cx),gy(r.cy),6,size,size);
      halos.add(gx(r.cx),gy(r.cy),4,halo,halo,c.sheet?0xffad36:0x3ad8ff);
      if(!saver&&!reduced.matches&&random()<.025)spark(gx(r.cx)+(random()-.5)*30,gy(r.cy)+(random()-.5)*30,8,0,0,0,.35,16,0xe8ffff,0);
    }, (r,silent) => {
      if (!silent && p && Math.hypot(r.cx - (p.x + p.width / 2), r.cy - (p.y + p.height / 2)) < p.width) {
        const x=gx(r.cx),y=gy(r.cy);
        spray(x, y, saver?6:12, 160, r.tint, 6, .35); ring(x, y, 8, 46, 0x9ffcff, .3);
        if(!saver)for(let i=0;i<4;i++)spark(x,y,8,(random()-.5)*90,(random()-.5)*90,40,.45,13,0xffffff,2.5);
      }
    });
    sync(state.enemyBullets,hostile,()=>({cx:0,cy:0,fresh:true}),(r,b)=>{
      const cx=b.x+b.width/2,cy=b.y+b.height/2;
      const angle=Math.atan2(-(b.vy||cy-r.cy),(b.vx??cx-r.cx)*spread)-Math.PI/2;
      r.cx=cx;r.cy=cy;r.fresh=false;
      if(b.kind==='ember'){
        // Stationary fire left by a dash: its hit area is 30 x 54 and it dies at `until`.
        const k=Math.max(0,Math.min(1,(b.until-state.tick)/30));
        halos.add(gx(cx),gy(cy),1,92,124,fade(0xff4a12,.35+.65*k));
        halos.add(gx(cx),gy(cy),2,40,66,fade(0xffe9a0,.3+.7*k));
        return;
      }
      if(b.kind==='molten'){
        halos.add(gx(cx),gy(cy),1,78,78,0xff4a10);
        halos.add(gx(cx),gy(cy),2,34,34,0xfff0b0);
        if(!reduced.matches&&random()<.5)spark(gx(cx),gy(cy),1,(random()-.5)*40,(random()-.5)*40,0,.3,9,0xff8a2a,.6);
        return;
      }
      if(state.boss){
        // Twin ion wakes follow the actual projected path, including widescreen banking.
        const ax=Math.cos(angle),ay=Math.sin(angle)
        const halo=state.boss.major?0xff61dc:0xffac62
        const speed=Math.hypot((b.vx||0)*spread,b.vy||0)
        const extent=Math.min(130,62+speed*3)
        for(const side of [-1,1]){
          lances.add(gx(cx)+ay*25+ax*side*5,gy(cy)-ax*25+ay*side*5,1,12,extent,halo,angle)
        }
      }
      lances.add(gx(cx),gy(cy),2,36,82,0xffffff,angle);
    },r=>{if(inside(r)&&r.cy<PH-4)spray(gx(r.cx),gy(r.cy),8,200,0xff6ad8,6,.3);});
    for(const batch of shotBatches)batch.finish();
    sync(state.powerups, pickups, item => {
      const mesh = ships.take(), halo = glows.take(), color = new THREE.Color(POWERUP_INFO[item.kind]?.color || '#4ab8ff').getHex();
      halo.material.color.set(color);
      return { mesh, halo, cx: 0, cy: 0, color, sprite: sprite((POWERUP_ART[item.kind] || POWERUP_ART.ammo), 128) };
    }, (r, u) => {
      const nx = u.x + u.width / 2, ny = u.y + u.height / 2, pace = r.cx || r.cy ? Math.hypot(nx - r.cx, ny - r.cy) : 0;
      r.cx = nx; r.cy = ny;
      if (pace > 5 && pace < 80 && !reduced.matches && tick % 2 === 0) spark(gx(nx), gy(ny), 0, 0, 0, 0, .32, 12, r.color, 0);
      const size = u.width * 1.25;
      const fit = fitHull(r.sprite, size, size, false);
      r.mesh.position.set(gx(r.cx), gy(r.cy), 0); r.mesh.scale.set(fit.width, fit.height, size * .22);
      // Rock the face toward the pilot. Full rotations hide the glyph edge-on.
      const motion=reduced.matches ? 0 : 1;
      r.mesh.rotation.set(motion*.16*Math.sin(clock*2.2),motion*.32*Math.sin(clock*2.6),0);
      aimShip(r.mesh,r.sprite,rimColor.setHex(r.color),.02);
      r.halo.position.set(gx(r.cx), gy(r.cy), -6); r.halo.scale.setScalar(size * (2.1 + motion * .2 * Math.sin(clock * 3)));
    }, (r, silent) => {
      ships.give(r.mesh); glows.give(r.halo);
      if (!silent && inside(r) && r.cy < PH - 6) { ring(gx(r.cx), gy(r.cy), 14, 130, r.color, .55); spray(gx(r.cx), gy(r.cy), 22, 260, r.color, 8, .7); }
    });

    // Boss
    // After the kill another module (finale.js) hands a shrinking stand-in for the boss: it is not
    // drawn. The death is drawn from the rules' own record of the hit (deathFrame).
    const b = state.boss && state.boss.dying === undefined ? state.boss : null;
    // A v13 boss carries rings and hazards: its parts, lanes, rings and armour are drawn by fx.
    const v13=Array.isArray(b?.rings),calm=calmMotion(settings,reduced);
    const intro=!b&&introOf(state.encounter,state.tick,state.level);
    for(let i=0;i<satellites.length;i++){
      const m=satellites[i],n=v13?null:b?.nodes?.[i],seg=b?.segments?.[i-2];
      const field=!v13&&i===6&&b?.major&&b.kind!=='graviton'&&(b.open||b.guarded||b.warning?.mode==='well');
      m.visible=!!(field||n?.hp||seg);if(!m.visible)continue;
      const r=field?b.width*.66:seg?40-(i-2)*6:25;
      m.position.set(gx(field?b.x+b.width/2:seg?seg.x:n.x+23),gy(field?b.y+b.height/2:seg?seg.y:n.y+23),field?-6:3);
      m.material.color.setHex(field?(b.open?0x44ffdb:b.guarded?0xb989ff:0xff9442):seg&&!b.echo?0x78cdff:0xffbf67);
      m.scale.setScalar(r);
    }
    const pulse=b?.pulse,age=state.tick-pulse?.at
    tide.visible=!v13&&!!pulse&&pulse.mode==='ring'&&age>=0&&age<=92
    if(tide.visible){
      tide.position.set(gx(b.x+b.width/2),gy(b.y+b.height/2),1)
      const r=132+age*10
      tideGap.value=79/r
      tide.scale.set(r*spread,r,1)
    }
    if(state.collapse){playerShip.scale.multiplyScalar(1-state.collapse);playerShip.rotation.z+=state.collapse*9}
    for(let i=0;i<warnings.length;i++){
      const live=pulse?.mode==="well"&&age>=0&&age<48;const x=v13?undefined:(live?pulse:b?.warning)?.lanes[i],m=warnings[i];m.scale.x=spread*(live?90/70:1);m.visible=Number.isFinite(x);
      if(m.visible){
       // Start a well's column at the disk. A beam drawn across the event
       // horizon would hide both the silhouette and the pilot's aim point.
       const top=b.kind==='graviton'?Math.max(0,b.y+b.height*.83-120):0;
       m.scale.y=1-top/1280;m.position.set(gx(x),gy((1280+top)/2),-4);
       m.material.opacity=live?1:reduced.matches?.56:.52+.19*Math.sin(clock*11);}
    }
    if (b) {
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      const drift = bossState ? cx - bossState.cx : 0;
      if (!bossState) { bossState = { cx, cy, hp: b.hp, roll: 0, flash: 0 }; warp = Math.max(warp, .6); }
      if (b.hp < bossState.hp) { bossState.flash = 1; spray(gx(cx) + (random() - .5) * b.width * .6, gy(cy + b.height * .3), 4, 170, 0xffc27a, 6, .3); }
      bossState.flash = Math.max(0, bossState.flash - dt * 7); bossState.hp = b.hp; bossState.cx = cx; bossState.cy = cy;
      bossState.roll += (Math.max(-1, Math.min(1, drift * .4)) - bossState.roll) * .08;
      const art = b.art || 'enemyBlack5.png', ratio = b.hp / (b.maxHP || 300), saucer = b.kind === 'warden';
      const collapsed=b.kind==='graviton';
      // Among its decoys the real hull is one more image: nothing here tells them apart.
      const veiled = !!b.cloaked && !b.decoys;
      bossShip.visible = !collapsed && !veiled;
      bossShip.position.set(gx(cx), gy(cy) + Math.sin(clock * 1.4) * 3, 0);
      // Decoys get the same shadow as the hull: nothing tells the real one apart.
      if (bossShip.visible) { shadow(cx, cy, b.width, b.height, 24); if (b.decoys) for (const d of b.decoys) shadow(d.x + d.width / 2, d.y + d.height / 2, d.width, d.height, 24); }
      if(!collapsed){
        const record=(state.encounter&&encounterHull(b.kind))||sprite('/Sprites/'+art,512);
        const fit = fitHull(record, b.width, b.height, false);
        bossShip.scale.set(fit.width, fit.height, saucer ? 30 : 24);
        bossShip.rotation.set(.12 + .05 * Math.sin(clock * 1.1), bossState.roll * .5, saucer ? clock * (1 + (b.phase || 1) * .6) : 0);
        // Staggered: the hull reels and stays lit for the second it is helpless.
        if(b.staggered&&!calm)bossShip.rotation.z+=Math.sin(clock*19)*.07;
        aimShip(bossShip, record, rimColor, Math.max(b.staggered?.28:0,bossState.flash * .7));
      }
      bossGlow.visible = !collapsed && !b.cloaked; bossGlow.material.color.set(b.enraged ? 0xff1430 : b.phase === 3 ? 0xff3a2a : b.kind === 'warden' ? 0x6ad8ff : b.kind === 'carrier' ? 0xffc04a : 0xff8a3a);
      bossGlow.position.set(gx(cx), gy(cy), -14); bossGlow.scale.set(b.width * 2.2, b.height * 2.4, 1);
      if (b.phase === 3 && random() < .4) spray(gx(cx) + (random() - .5) * b.width * .7, gy(cy) + (random() - .5) * b.height * .5, 2, 90, 0xff7a3a, 7, .4);
      // The event horizon has no hull. Its health already fills the stage meter.
      if(collapsed||b.decoys)bossBar.group.visible=false;
      else {
        const [low,high]=v13?[.34,.67]:[1/3,2/3];
        placeBar(bossBar, b.x, b.y - 15, b.width, 7, ratio, ratio <= low ? 0xff3a2a : ratio <= high ? 0xffa02a : 0x35e06a);
      }
      for(const notch of bossNotches){
        notch.visible=v13&&bossBar.group.visible;
        if(notch.visible){notch.position.set(gx(cx)+(notch.userData.at-.5)*b.width,gy(b.y-11.5),.8);notch.scale.set(3,13,1);}
      }
    } else if (bossState) {
      // Gone: by a kill (deathFrame draws it from here) or by a stage change (nothing to draw).
      bossState = null; bossShip.visible = bossGlow.visible = bossBar.group.visible = false;
      for (const notch of bossNotches) notch.visible = false;
    }
    if(!b){
      // The entrance: the hull overtakes the ship and leaves over the top edge, where the rules bring it down.
      const record=intro&&intro.kind!=='graviton'&&encounterHull(intro.kind);
      if(record){
        const fit=fitHull(record,intro.width,intro.height,false),near=1+intro.lift/520;
        bossShip.visible=bossGlow.visible=true;
        bossShip.position.set(gx(intro.x),gy(intro.y),intro.lift);bossShip.scale.set(fit.width*near,fit.height*near,24);
        shadow(intro.x,intro.y,intro.width*near,intro.height*near,intro.lift);
        bossShip.rotation.set(-.22,calm?0:intro.bank*.55,Math.PI);
        aimShip(bossShip,record,rimColor,intro.flash*.5);
        bossGlow.material.color.set(intro.major?0xff61dc:0xff8a3a);bossGlow.position.set(gx(intro.x),gy(intro.y),intro.lift-14);bossGlow.scale.set(intro.width*2.2*near,intro.height*2.4*near,1);
      }else if(!bossState&&bossShip.visible)bossShip.visible=bossGlow.visible=false;
    }
    const dying=deathFrame(state,calm);
    fx.frame(b===state.boss?state:{...state,boss:null},{clock,now:lastFrame,calm,intro});
    if (dress) dress.shadows.finish();

    // Hazards
    const singular=b?.kind==='graviton';
    // A black hole that has been killed closes over the first part of its death.
    const core=singular?{x:b.x+b.width/2,y:b.y+b.height/2,radius:126}:dying&&dying.implode>0?{x:dying.x,y:dying.y,radius:126*(1-dying.implode**2*.98)}:state.core;
    coreRing.visible=!!core&&!core.warning;
    streaks.visible=!coreRing.visible;
    if(coreRing.visible){
      lens.update(flightPass(core,PW,clock),core.side,clock,reduced.matches);
      // Stay on the simulation plane. The actual photon rim is the capture
      // boundary even with the wide layout or during camera banking.
      coreRing.position.set(gx(core.x),gy(core.y),-.1);
      coreRing.scale.set(core.radius*spread,core.radius,1);
    }
    if (Number.isFinite(state.burnX)) {
      burnWall.visible = true; burnWall.material.uniforms.clock.value = clock;
      burnWall.position.set(gx((state.burnX + PW) / 2), 0, -1); burnWall.scale.set(PW - state.burnX, PH, 1);
    } else burnWall.visible = false;

    if (deep) {
      poseDepth(dt, state.focus, state, calm, !!b || !!intro);
      dress.update(dt, stage, calm, STAGES[Math.max(0, Math.min(6, stage))].speed, saver || reducedLayers || scale < .8, state.quota ? state.quota.done / Math.max(1, state.quota.of) : state.encounter && state.encounter.phase !== 'wave' ? 1 : 0, !!state.approach);
      wingEntry(b, state.tick, calm);
    } else poseCamera(dt,state.focus,state);
    if (staged) poseShot(shot, staged.cam);
    approachGlobe(state.approach,gx,gy,reduced.matches);
    placeBackdrop(core);
    present(stage);
  }
  function idle() {
    basicShots.visible=false;
    if (!running) return;
    if (pilot.seen && pilot.hp !== null && pilot.hp <= 0 && finalStatus !== 'death') {
      // The ship is lost: let it go out properly before the report comes up.
      const x = gx(pilot.x), y = gy(pilot.y);
      for (let i = 0; i < 4; i++) burst(x + (random() - .5) * 50, y + (random() - .5) * 50, 130 + random() * 90, 0xffffff, .5 + random() * .3);
      ring(x, y, 20, 320, 0xffb070, .8); spray(x, y, 60, 380, 0xff9a4a, 9, .9); shards(x, y, 90, 0x55606e, 9);
    }
    running = false;
    wantDeep = false; if (deep) setView(false);
    if (dress) dress.shadows.begin();
    if(!loop && api.active)loop=requestAnimationFrame(idleLoop);
    pilot.seen = false; pilot.hp = null; stage = 0; document.body.classList.remove('stage-3d'); renderer.setClearColor(0x000000,0);
    clear(enemies, enemyLeave); shots.clear();hostile.clear();for(const batch of shotBatches)batch.begin();
    clear(pickups, r => { ships.give(r.mesh); glows.give(r.halo); });
    loot.clear(); clear(rockets, boltLeave);
    beam.visible = beamGlow.visible = tractor.visible = magnetRing.visible = false; finalStatus = null; level = 0; novaSeq = 0;
    wingShip.visible=wingBeam.visible=wingMarker.visible=wingShield.visible=wingMagnet.visible=wingTractor.visible=false;wingAura.hp=null;
    playerShip.visible = shield.visible = bossShip.visible = bossGlow.visible = false;
    engines.forEach(m => { m.visible = false; m.rotation.z = 0; });
    armorBar.group.visible = timeBar.group.visible = bossBar.group.visible = false;
    tide.visible=false;for(const m of warnings)m.visible=false;fx.hide();
    approachGlobe(null);coreRing.visible = burnWall.visible = false; bossState = null;
    // Nothing of a fight outlives it: a chain's later blasts, a death in progress, an arriving wing.
    pending.length = 0; pilot.shots = null; pilot.muzzle = 0; wingEntry(null, 0, true); muzzleGlow.visible = muzzleCore.visible = false;
    if (death) { deathClear(); death = null; fxRate = 1; }
  }
  // Menu: turn the chosen ship in 3D inside its frame.
  function showcase(source, rect, reel = null) {
    if (!api.active || running) return;
    const since = reel ? (showcaseShip?.reel === reel ? showcaseShip.since : performance.now()) : 0;
    showcaseShip = source && rect && rect.width ? { source, rect, reel, since } : null;
    if (showcaseShip && !loop) loop = requestAnimationFrame(idleLoop);
  }
  // Keeps explosions finishing after a run ends, and drives the menu showcase.
  let lastShowcase=0;
  function idleLoop(now) {
    loop = 0;
    if (!api.active || document.hidden || document.body.classList.contains('planet-active')) return;
    // A slow GPU frame is still a flight. Only one loop may draw this canvas.
    if (running && document.body.classList.contains('playing')) return;
    if (running && !document.body.classList.contains('playing')) idle();
    if(showcaseShip&&!launchAt&&saver&&now-lastShowcase<50){
      loop=requestAnimationFrame(idleLoop);return;
    }
    lastShowcase=now;
    if(warmWanted)warm();else if(warmExtra)warmAlone();
    const busy = effects.length > 0 || P.life.some(v => v > 0);
    if (!showcaseShip) { playerShip.visible = false; pad.visible = false; engines.forEach(m => { m.visible = false; }); }
    if (!showcaseShip && !busy) { canvas.style.display = 'none'; return; }
    if (showcaseShip) {
      // Cover the whole viewport while the menu is up; the ship follows its frame as the menu scrolls.
      const full = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      if (cssW !== full.width || cssH !== full.height || cssLeft !== 0 || cssTop !== 0 || PW !== full.width || PH !== full.height) {
        cssLeft = cssTop = 0; cssW = full.width; cssH = full.height; PW = full.width; PH = full.height;
        Object.assign(canvas.style, { left: '0px', top: '0px', width: full.width + 'px', height: full.height + 'px' });
        fitBuffer();
        fitCamera(full.width, full.height);
      }
      canvas.style.zIndex = '30'; canvas.style.backgroundColor = 'transparent'; depth.visible = false;
    } else canvas.style.zIndex = '1';
    show();
    const dt = step(now);
    if (showcaseShip) {
      const {rect:r,reel,since} = showcaseShip, record = sprite(showcaseShip.source, 512);
      const age = reduced.matches ? 1.7 : (now-since)*.001;
      const approach = 1-Math.pow(1-Math.min(1,age/1.36),3);
      const paint = reel?.dataset.paint || document.body.dataset.tier;
      if(reel)reel.firstElementChild.classList.toggle('mesh-ready',record.ready);
      poseCamera(dt);
      const a = toWorld(r.left + r.width / 2, r.top + r.height / 2);
      if (a) {
        const center = a.clone(), edge = toWorld(r.left + r.width, r.top + r.height / 2);
        const span = edge ? Math.abs(edge.x - center.x) * 2 : r.width, fit = fitHull(record, span * .91, span * Math.min(.85,1.01*r.height/r.width), true);
        // Launch: the ship straightens, flares its engines and rockets off the top.
        const k = launchAt ? Math.min(1, (now - launchAt) / 750) : 0, boost = k * k, turn = Math.sin(clock * .7) * .25 * (1 - k);
        // Turntable: a slow spin (none with reduced motion) plus drag and the rotate arrows.
        if (!reduced.matches) padYawTarget += dt * .45 * (1 - k);
        padYaw += (padYawTarget - padYaw) * Math.min(1, dt * 6);
        const yaw = padYaw * (1 - k);
        // A broad delta wing can overhang the chip at quarter turn.
        // Keep its rotating silhouette inside the desktop slot.
        const clearance = reel ? .44+.56*approach : cssW>=900 ? Math.min(1, r.height*.85/Math.max(fit.bodyW,fit.bodyH)) : .64;
        playerShip.visible = record.ready && k < 1;
        playerShip.position.set(center.x, center.y + span * (cssW>=900?0:.035) + Math.sin(clock * 1.7) * span * .02 * (1 - k) + boost * span * 9, boost * 260 + span * .08);
        playerShip.scale.set(fit.width, fit.height, fit.bodyW * .16).multiplyScalar(clearance);
        playerShip.rotation.set((-.32 + .06 * Math.sin(clock * .9)) * (1 - k) - k * .5, turn, yaw);
        if(reel){
          // Turn the existing textured hull in the existing WebGL context.
          // Sweep from a low silhouette to a three-quarter plan view.
          playerShip.position.set(center.x,center.y+span*(1-approach)*.18,0);
          playerShip.rotation.set(-1.05+approach*.84,.62*(1-approach)+.16*Math.sin(age*2),-2.35*(1-approach)-.16+.12*Math.sin(age*1.4));
        }
        padTint.setHex(tints[document.body.dataset.rarity]??0x5fe3f2);
        padRingA.material.color.copy(padTint);padRingB.material.color.copy(padTint).multiplyScalar(1.6);padRingC.material.color.copy(padTint);
        pad.visible = !reel && k < 1; pad.position.set(center.x, center.y - r.height * .31, -span * .14); pad.scale.setScalar(Math.min(span * .38,r.height*.59));
        padCone.scale.set(1, .55, 1); padCone.position.z = .275; padRingB.rotation.z = clock * .8; padRingC.rotation.z = -clock * .5;
        padDisc.material.uniforms.clock.value = padCone.material.uniforms.clock.value = clock;
        padRingA.material.opacity = .65 + .25 * Math.sin(clock * 2.4);
        const tail = enginePoint(playerShip, record, fit, 0).clone();
        if (k > 0 && k < 1 && random() < .9) for (let s = 0; s < 3; s++) spark(tail.x + (random() - .5) * fit.bodyW * .3, tail.y, tail.z, (random() - .5) * 60, -320 - random() * 200, 0, .4 + random() * .3, 10 + random() * 8, 0x74c8ff, .8);
        const flash = reel && !reduced.matches ? .24 * Math.exp(-(((age-1.28)/.12)**2)) : 0;
        aimShip(playerShip, record, rimColor.set(finishes[paint]||0x8fdcff), flash);
        const engineFit = reel ? {...fit,bodyW:fit.bodyW*clearance,bodyH:fit.bodyH*clearance} : fit;
        engines.forEach((glow, i) => {
          const at = enginePoint(playerShip, record, engineFit, i ? 1 : -1), flick = .85 + .15 * Math.sin(clock * 47 + i), length = fit.bodyW * .5 * flick * (1 + k * 4) * (reel ? .57*approach : 1);
          glow.material.color.set(finishes[paint]||0x74c8ff);
          glow.visible = playerShip.visible; glow.position.set(at.x, at.y - length * .2, at.z - 2); glow.scale.set(fit.bodyW * .28 * flick * (1 + k * 1.5), length, 1);
        });
      }
    } else poseCamera(dt);
    present('bay');
    loop = requestAnimationFrame(idleLoop);
  }
  document.addEventListener('visibilitychange', () => { last = paceAt = 0; if (!document.hidden && !loop && (showcaseShip || effects.length)) loop = requestAnimationFrame(idleLoop); });
  // ---------- stage setup: nothing is built, compiled or uploaded once play starts ----------
  // Three compiles a program, uploads a texture and builds a geometry's buffers the first time each
  // is drawn. Left alone that is the first rock, the first pickup, the first stagger of a fight.
  // So before play every pool is filled and every object is drawn once, hidden, in each form a frame
  // uses: straight to the canvas, and (High and Ultra) into the optics pass's linear target with the
  // environment probe lit, which are different programs. The frame gate watches counters() for anything
  // that still slips through.
  const POOL = { ships: 48, rocks: 40, lavas: 10, glows: 64, bolts: 24, rings: 40, waves: 20, blasts: 96, chips: 96 };
  const pools = { ships, rocks, lavas, glows, bolts, rings, waves, blasts, chips };
  const warmMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  let warmed = false, warmWanted = false, warmRun = null, warmTarget = null;
  const warmWaiters = [];
  // Every hostile hull a wave or a boss's drones can bring, from the rules' own stage table.
  const HOSTILES = (() => {
    const names = new Set(['enemyRed1.png', 'enemyRed2.png', 'enemyBlack1.png']);
    try { for (let n = 1; n <= 28; n++) for (const [asset] of stageAt(n).pool || []) if (asset.startsWith('enemy')) names.add(asset); } catch { /* the three above still load */ }
    return [...names];
  })();
  function preload(image) {
    const list = [blast];
    for (const kind of Object.keys(POWERUP_ART)) list.push(sprite(POWERUP_ART[kind], 128));
    for (const asset of HOSTILES) list.push(sprite('/Sprites/' + asset, 256));
    for (const n of [3, 4, 5]) list.push(stageStill(n));
    for (const kind of Object.keys(SENTINELS)) encounterHull(kind);
    if (image) list.push(sprite(image, 512));
    return list;
  }
  function stock() {
    for (const key in POOL) pools[key].fill(POOL[key]);
    // Hostile fire gets a second page on a phone too: the Rift Leviathan's densest volley, at three
    // sprites a shot, passes the 128 of one (measured: a page built 32 s into its fight at 390 x 844).
    for (const batch of allBatches) batch.reserve(COARSE && batch !== lances ? 1 : 2);
  }
  function offscreen() { return warmTarget ??= new THREE.WebGLRenderTarget(64, 64, { type: optics.capable ? THREE.HalfFloatType : THREE.UnsignedByteType }); }
  function everything(run) {
    const hidden = [], culled = [], empty = [];
    scene.traverse(o => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
      if (o.isInstancedMesh && !o.count) { empty.push(o); o.count = 1; }
    });
    try { run(); } finally {
      for (const o of hidden) o.visible = false;
      for (const o of culled) o.frustumCulled = true;
      for (const o of empty) o.count = 0;
    }
  }
  function forms(run) {
    const environment = scene.environment, coated = enabled.value;
    try {
      if (lit()) { scene.environment = probe; enabled.value = 1; renderer.setRenderTarget(offscreen()); run(); }
      // The direct form touches one pixel of the canvas; the frame that follows redraws all of it.
      scene.environment = null; enabled.value = 0; renderer.setRenderTarget(null);
      renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); run();
    } finally {
      renderer.setScissorTest(false); renderer.setRenderTarget(null);
      scene.environment = environment; enabled.value = coated;
    }
  }
  // Pictures that have arrived since the last pass: their textures and sculpted hulls go to the GPU
  // off screen. After setup this runs for a late download only.
  function warmRecords() {
    let group = null;
    for (const record of sprites.values()) {
      if (!record.ready || record.warm) continue;
      record.warm = true;
      try { renderer.initTexture(record.texture); } catch { /* uploaded at first use instead */ }
      if (record.hull) { group ??= new THREE.Group(); const mesh = new THREE.Mesh(record.hull, warmMaterial); mesh.frustumCulled = false; group.add(mesh); }
    }
    if (!group) return;
    try { renderer.setRenderTarget(offscreen()); renderer.render(group, camera); } catch { /* built at first use instead */ }
    finally { renderer.setRenderTarget(null); }
  }
  // Objects built after the full pass (the approach's planet, whose picture arrives behind the
  // launch): they alone are drawn, in both forms, with every other drawable hidden. Measured: a second
  // full pass here was a 250 to 300 ms task on the first frame of play; this one draws two meshes.
  let warmExtra = null;
  function warmAlone() {
    const roots = warmExtra; warmExtra = null;
    if (roots && api.active) {
      const keep = new Set(), off = [], shown = [], culled = [];
      for (const root of roots) root.traverse(o => keep.add(o));
      scene.traverse(o => {
        if (keep.has(o)) { if (!o.visible) { shown.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }
        else if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible) { off.push(o); o.visible = false; }
      });
      try { forms(() => renderer.render(scene, camera)); } catch { /* built at first use instead */ }
      finally {
        for (const o of shown) o.visible = false;
        for (const o of culled) o.frustumCulled = true;
        for (const o of off) o.visible = true;
      }
    }
    // The draw is queued, not done: the GPU builds the programs' machine code at this first use, and
    // the next call that needs an answer from it waits for that (measured: 300 ms, on the first frame
    // of play). So the callers are released when the GPU reports the queue empty, asked without waiting.
    const waiters = warmWaiters.splice(0), release = () => { for (const done of waiters) done(); };
    const gl = renderer.getContext();
    let sync = null;
    try { if (roots && typeof gl.fenceSync === 'function') { sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } } catch { sync = null; }
    if (!sync) { release(); return; }
    const until = performance.now() + 2000;
    const poll = () => {
      let done = true;
      try { done = gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED; } catch { /* a lost context: stop waiting */ }
      if (done || performance.now() > until) { try { gl.deleteSync(sync); } catch { /* gone with the context */ } release(); } else setTimeout(poll, 30);
    };
    setTimeout(poll, 30);
  }
  function warm() {
    warmWanted = false; warmExtra = null;
    if (api.active) try {
      stock();
      // Backdrops a later stage switches to.
      bakeNebula();
      if (!skyMap) { skyMap = new THREE.CanvasTexture(sky(3)); skyMap.colorSpace = THREE.SRGBColorSpace; skyLevel = 3; }
      try { renderer.initTexture(skyMap); } catch { /* uploaded at first use instead */ }
      warmRecords();
      // One mesh for every geometry a pooled object can be handed later.
      const shapes = new THREE.Group();
      for (const geometry of [...rockShapes, lavaGeometry, quad, flatHull, ...pieceShapes]) shapes.add(new THREE.Mesh(geometry, warmMaterial));
      shapes.add(new THREE.Mesh(haze.geometry, haze.material), new THREE.Mesh(reliefPlane, backMaterial));
      world.add(shapes);
      try { everything(() => forms(() => renderer.render(scene, camera))); } finally { world.remove(shapes); }
      warmed = true;
    } catch (error) { warmed = true; console.warn('Stage warm-up incomplete', error); }
    for (const done of warmWaiters.splice(0)) done();
  }
  async function fullWarm() {
    if (!warmed) {
      // Start every program compiling without waiting on any, then draw once they have linked:
      // the draw then costs uploads, not a compile on the main thread while the hub is on screen.
      try { stock(); everything(() => forms(() => renderer.compile(scene, camera))); } catch { /* the draw compiles them */ }
      const until = performance.now() + 1500;
      while (performance.now() < until && renderer.info.programs?.some(p => typeof p.isReady === 'function' && !p.isReady())) await sleep(40);
    }
    if (warmed && !warmWanted) return;
    // The draw runs inside the next frame, so the canvas is never left showing the warm-up.
    await new Promise(resolve => {
      warmWaiters.push(resolve); warmWanted = true;
      if (!running && !loop) loop = requestAnimationFrame(idleLoop);
      setTimeout(resolve, 600);
    });
  }
  // Called in the hub's idle time and again behind the launch, with the pilot's ship. Resolves when the
  // stage can start without building anything (or after a bounded wait on a slow download).
  async function prepare(image, planet) {
    if (!api.active) return;
    // The approach's planet (src/kestrel.js) is built here too, and drawn once by the warm-up below.
    if (planet) { const had = scene.children.length; await Promise.race([approachGlobe.prime(planet), sleep(1500)]); if (scene.children.length !== had && warmed) {
      // Its programs start compiling now, in both forms, and are waited for off the main thread;
      // its picture goes to the GPU here. Measured without this: the planet's first draw was a
      // 250 to 300 ms task (two programs linked in the draw) on the first frame of play.
      const extra = scene.children.slice(had);
      try { forms(() => renderer.compile(scene, camera)); } catch { /* the draw compiles them */ }
      const until = performance.now() + 1500;
      while (performance.now() < until && renderer.info.programs?.some(p => typeof p.isReady === 'function' && !p.isReady())) await sleep(40);
      for (const root of extra) root.traverse(o => { for (const key of ['map', 'emissiveMap']) { const t = o.material?.[key]; if (t) try { renderer.initTexture(t); } catch { /* uploaded at first use instead */ } } });
      if (api.active) warmExtra = extra;
    } }
    const wanted = preload(image);
    await Promise.race([Promise.all(wanted.map(record => record.done)), sleep(2500)]);
    // The draw runs inside the next frame, so the canvas is never left showing it.
    if (api.active && warmed && !warmWanted && warmExtra) await new Promise(resolve => {
      warmWaiters.push(resolve);
      if (!running && !loop) loop = requestAnimationFrame(idleLoop);
      setTimeout(resolve, 2600);
    });
    if (!api.active || (warmed && !warmWanted)) return;
    await (warmRun ??= fullWarm().finally(() => { warmRun = null; }));
  }
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => { if (!running) void prepare(); }, { timeout: 4000 }); else setTimeout(() => { if (!running) void prepare(); }, 1500);
  return api;
}
