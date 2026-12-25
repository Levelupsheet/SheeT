// Flight rules v13 on the 3D stage: rings with off-centre gaps, hazards, lanes, the dash row,
// parts, decoys, cloak, rifts, the void zone, the eclipse, armour and the entrance.
// Every mesh and material is built once here, on the stage's shared quad, and only shown,
// hidden and posed while a flight runs. Positions and ticks are the state's; nothing is decided here.
import {TONE,LANE,WELL,telegraphs,flashGate,ringRadius,ringAlive,bossMood,partOf,aimOf,spawnsOf,SPAWN_Y,clamp} from './boss-read.js';
import {BOSS_RULES,SENTINEL_SHEETS,WIDTH,HEIGHT} from './abyss-simulation.js';

const VERT='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
// Rectangles: lanes, half fields, pockets, the dash row, the void zone.
const RECT=`uniform vec3 tint;uniform vec2 size;uniform vec4 holeA,holeB;uniform float fill,live,alpha,clock,axis,style;varying vec2 vUv;
 float inside(vec2 p,vec4 r){return step(r.x,p.x)*step(p.x,r.z)*step(r.y,p.y)*step(p.y,r.w);}
 void main(){
  if(inside(vUv,holeA)+inside(vUv,holeB)>.5)discard;
  vec2 px=vUv*size,e=min(px,size-px);float d=min(e.x,e.y);
  float line=1.-smoothstep(4.,6.5,d);
  float along=axis>.5?vUv.x:axis<-.5?1.-vUv.x:1.-vUv.y;
  float filled=step(along,fill);
  float hatch=step(.5,fract((px.x+px.y)/34.-clock));
  float a;vec3 c=tint;
  if(style>1.5){
   float x1=step(.7,fract((px.x+px.y)/20.)),x2=step(.7,fract((px.x-px.y)/20.));
   a=max(line,.34+.4*max(x1,x2));
  }else if(style>.5){
   vec2 k=step(e,vec2(26.));float corner=k.x*k.y;
   a=max(line*(.55+.45*corner),.1);
  }else if(live>.5){a=.66+.2*hatch;c=mix(tint,vec3(1.,.95,.8),.3+.3*line);}
  else a=max(line*.96,filled*(.2+.14*hatch)+.04);
  a*=alpha;gl_FragColor=vec4(c*a,a);
 }`;
// Circles: shock rings and their gap, portals, the armour ring, part health, the reticle.
const RING=`uniform vec3 tint,tint2;uniform float extent,radius,width,gapX,gap,fill,live,alpha,clock,style;varying vec2 vUv;
 const float TAU=6.2831853;
 void main(){
  vec2 p=(vUv-.5)*2.*extent;float d=length(p),ang=atan(p.y,p.x),off=abs(d-radius);
  float band=1.-smoothstep(width-1.5,width+1.5,off);
  float a=0.;vec3 c=tint;
  if(style<.5){
   if(band<=0.)discard;
   float side=abs(p.x-gapX);
   if(gap>0.&&side<gap){a=(1.-smoothstep(3.,7.,gap-side))*.95;c=tint2;}
   else if(live>.5){a=.92;c=mix(tint,vec3(1.,.96,.82),1.-smoothstep(0.,width*.7,off));}
   else{float edge=smoothstep(width-7.,width-3.,off);a=max(edge*.96,step((d-radius+width)/(2.*width),fill)*.34+.06);}
   a*=band;
  }else if(style<1.5){
   float disc=1.-smoothstep(radius-4.,radius,d);
   float swirl=.5+.5*sin(ang*3.+log(d+4.)*5.-clock*2.6);
   float rim=1.-smoothstep(2.,5.,abs(d-radius+4.));
   a=disc*(.2+.4*swirl*smoothstep(0.,radius*.5,d))+rim*.95;c=mix(tint,vec3(1.),rim*.5);
  }else if(style<2.5){
   float plate=step(.14,fract(ang/TAU*12.));
   a=band*plate*.9;c=tint*(.72+.28*step(.5,fract(ang/TAU*6.)));
  }else if(style<3.5){
   float arc=step(.16,fract(ang/TAU*4.+.08));
   float inner=1.-smoothstep(1.,2.5,abs(d-radius+width+7.));
   a=max(band*arc,inner*.7);c=mix(tint,vec3(1.),.25*band);
  }else if(style<4.5){
   float second=1.-smoothstep(1.5,3.,abs(d-radius+width+9.));
   a=max(band,second*.8);
  }else if(style<5.5){
   a=band*step(.5,fract(ang/TAU*22.))*.8;
  }else if(style<6.5){
   vec2 q=abs(p);float tick=step(min(q.x,q.y),2.5)*step(radius-10.,max(q.x,q.y))*step(max(q.x,q.y),radius+14.);
   a=max(band,tick);
  }else if(style<7.5){
   float r2=radius+9.*abs(sin(ang*8.+clock*3.));
   a=(1.-smoothstep(0.,width*2.4,abs(d-r2)))*.75;
  }else{
   float turn=fract(atan(p.x,p.y)/TAU+1.);
   a=band*(turn<=fill?1.:.2);
  }
  a*=alpha;if(a<=.004)discard;gl_FragColor=vec4(c*a,a);
 }`;
// Parts: one silhouette for each kind, so a door never reads as a mirror.
const GLYPH=`uniform vec3 tint;uniform float kind,broken,flash;varying vec2 vUv;
 float box(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
 void main(){
  vec2 p=(vUv-.5)*2.;float d=1.,mark=0.;
  if(kind<.5){d=box(p,vec2(.6,.5))-.1;mark=step(.55,fract(p.y*3.2+.5))*step(abs(p.x),.5);}
  else if(kind<1.5){d=abs(p.x)*.9+abs(p.y)*.9-.68;mark=step(length(p),.2)+step(abs(p.x),.045)+step(abs(p.y),.045);}
  else if(kind<2.5){float a=atan(p.y,p.x);d=length(p)-(.56+.1*sin(a*3.+1.)+.07*sin(a*7.));mark=step(.82,fract(p.x*2.3+p.y*1.7));}
  else if(kind<3.5){d=max(length(p)-.72,.5-length(p-vec2(0.,.42)));mark=step(length(p+vec2(0.,.42)),.13);}
  else if(kind<4.5){d=length(p)-.68;mark=step(length(p),.3)+step(abs(length(p)-.5),.035);}
  else if(kind<5.5){vec2 q=vec2(p.x*.92+p.y*.39,p.y*.92-p.x*.39);d=abs(q.x)*2.7+abs(q.y)-.86;mark=step(abs(q.x+.04),.035);}
  else{d=max(box(p,vec2(.66,.66)),-box(p-vec2(0.,-.34),vec2(.3,.5)));mark=step(length(p-vec2(0.,.36)),.14);}
  float body=1.-smoothstep(-.04,.03,d),rim=1.-smoothstep(.0,.09,abs(d));
  if(body+rim<=.01)discard;
  vec3 c=mix(tint*.42,tint,clamp(.5-p.y*.6,0.,1.));
  c=mix(c,vec3(.02,.03,.08),clamp(mark,0.,1.)*.75);
  c=mix(c,vec3(1.),rim*.75)+flash;
  float a=max(body,rim);
  if(broken>.5){float cross=step(abs(abs(p.x)-abs(p.y)),.09)*step(max(abs(p.x),abs(p.y)),.6);a=max(rim*.5,cross*.6);c=vec3(.62,.66,.74);}
  gl_FragColor=vec4(c*a,a);
 }`;
const DARK=`uniform vec2 centre,reach;uniform float strength;varying vec2 vUv;
 void main(){float d=length((vUv-centre)/reach);float a=strength*smoothstep(.8,1.3,d);gl_FragColor=vec4(0.,0.,0.,a);}`;
const GHOST=`uniform sampler2D map;uniform vec3 tint;uniform float alpha,clock;varying vec2 vUv;
 void main(){vec4 t=texture2D(map,vUv);float lines=.6+.4*step(.5,fract(vUv.y*46.-clock));
  float a=t.a*alpha*lines;gl_FragColor=vec4(tint*(.55+dot(t.rgb,vec3(.5)))*a,a*.85);}`;

export function bossFx3d(THREE,world,quad,env){
 const {gx,gy}=env;
 const hex=(v,color)=>v.set((color>>16&255)/255,(color>>8&255)/255,(color&255)/255);
 const mixHex=(v,a,b,k)=>v.set(((a>>16&255)+((b>>16&255)-(a>>16&255))*k)/255,((a>>8&255)+((b>>8&255)-(a>>8&255))*k)/255,((a&255)+((b&255)-(a&255))*k)/255);
 function material(fragmentShader,uniforms){
  const m=new THREE.ShaderMaterial({uniforms,vertexShader:VERT,fragmentShader,side:THREE.DoubleSide});
  m.blending=THREE.CustomBlending;m.blendSrc=THREE.OneFactor;m.blendDst=THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha=THREE.OneFactor;m.blendDstAlpha=THREE.OneMinusSrcAlphaFactor;
  m.premultipliedAlpha=true;m.transparent=true;m.depthWrite=false;
  return m;
 }
 function bank(count,make){
  const items=Array.from({length:count},()=>{const mesh=new THREE.Mesh(quad,make());mesh.visible=false;mesh.frustumCulled=false;world.add(mesh);return mesh;});
  let used=0;
  return {first:items[0],begin(){used=0;},next(){return used<count?items[used++]:null;},
   end(){for(let i=used;i<count;i++)if(items[i].visible)items[i].visible=false;},
   hide(){used=0;for(const m of items)m.visible=false;}};
 }
 const V3=()=>new THREE.Vector3(1,1,1);
 const rects=bank(16,()=>material(RECT,{tint:{value:V3()},size:{value:new THREE.Vector2(1,1)},holeA:{value:new THREE.Vector4(2,2,2,2)},holeB:{value:new THREE.Vector4(2,2,2,2)},
  fill:{value:0},live:{value:0},alpha:{value:1},clock:{value:0},axis:{value:0},style:{value:0}}));
 const rings=bank(20,()=>material(RING,{tint:{value:V3()},tint2:{value:V3()},extent:{value:1},radius:{value:1},width:{value:1},gapX:{value:0},gap:{value:0},
  fill:{value:0},live:{value:0},alpha:{value:1},clock:{value:0},style:{value:0}}));
 const glyphs=bank(8,()=>material(GLYPH,{tint:{value:V3()},kind:{value:0},broken:{value:0},flash:{value:0}}));
 const dark=new THREE.Mesh(quad,material(DARK,{centre:{value:new THREE.Vector2(.5,.5)},reach:{value:new THREE.Vector2(.2,.2)},strength:{value:0}}));
 dark.visible=false;dark.frustumCulled=false;dark.renderOrder=8;dark.material.depthTest=false;world.add(dark);
 const ghost=new THREE.Mesh(quad,material(GHOST,{map:{value:null},tint:{value:V3()},alpha:{value:.5},clock:{value:0}}));
 ghost.visible=false;ghost.frustumCulled=false;ghost.renderOrder=2;world.add(ghost);
 const decoys=[env.ships.take(),env.ships.take()];
 for(const m of decoys)m.visible=false;
 const spot=env.glows.take();spot.visible=false;spot.renderOrder=7;

 // The five programs are built with the stage, in both forms the stage draws them: straight to the
 // canvas, and into the optics pass's linear target (high and ultra quality). The stage's own warm-up
 // covers neither reliably, and a first warning must not be the moment a shader links.
 try{
  const one=[rects.first,rings.first,glyphs.first,dark,ghost],target=new THREE.WebGLRenderTarget(1,1);
  for(const m of one)env.renderer.compile(m,env.camera,env.scene);
  env.renderer.setRenderTarget(target);
  for(const m of one)env.renderer.compile(m,env.camera,env.scene);
  env.renderer.setRenderTarget(null);target.dispose();
 }catch{try{env.renderer.setRenderTarget(null);}catch{}/* then they compile at first use */}
 const marks=telegraphs(),flash=flashGate();
 const NONE=[2,2,2,2],aims=[],spawns=[];
 let over=false,clock=0,calm=false,lastRect=null;
 function rect(x,y,w,h,color,{fill=0,live=0,alpha=1,axis=0,style=0,holes=null,z=-3}={}){
  const m=rects.next();if(!m)return null;
  const u=m.material.uniforms,s=env.spread();
  lastRect=m;m.rotation.z=0;
  m.visible=true;m.position.set(gx(x+w/2),gy(y+h/2),z);m.scale.set(w*s,h,1);
  m.renderOrder=over?9:1;m.material.depthTest=!over;
  u.size.value.set(w,h);u.fill.value=fill;u.live.value=live;u.alpha.value=alpha;u.axis.value=axis;u.style.value=style;u.clock.value=calm?0:clock*.7;
  if(typeof color==='number')hex(u.tint.value,color);
  for(const [k,key] of [[0,'holeA'],[1,'holeB']]){
   const r=holes?.[k];
   // uv.y runs up the field: a pocket's top edge is the larger v.
   if(r)u[key].value.set((r.x-x)/w,1-(r.y+r.height-y)/h,(r.x+r.width-x)/w,1-(r.y-y)/h);else u[key].value.set(...NONE);
  }
  return u;
 }
 function circle(x,y,radius,width,color,style,{fill=0,live=0,alpha=1,gapX=0,gap=0,z=-2,second=TONE.safe}={}){
  const m=rings.next();if(!m)return null;
  const u=m.material.uniforms,s=env.spread(),extent=radius+width+26;
  m.visible=true;m.position.set(gx(x),gy(y),z);m.scale.set(extent*2*s,extent*2,1);
  m.renderOrder=over?9:1;m.material.depthTest=!over;
  u.extent.value=extent;u.radius.value=radius;u.width.value=width;u.gapX.value=gapX-x;u.gap.value=gap;
  u.fill.value=fill;u.live.value=live;u.alpha.value=alpha;u.style.value=style;u.clock.value=calm?0:clock;
  hex(u.tint.value,color);hex(u.tint2.value,second);
  return u;
 }
 const danger=(u,k)=>{if(u)mixHex(u.tint.value,TONE.warn,TONE.near,k*k);};
 const column=(x,half,alpha=.9)=>rect(x-half,0,half*2,HEIGHT,TONE.safe,{style:1,alpha});
 // Aimed fire: a bar from the muzzle to the locked point that fills towards it, and a reticle on the point.
 function aim(x0,y0,x1,y1,k,mark,line=true){
  const ax=gx(x0),ay=gy(y0),bx=gx(x1),by=gy(y1),length=Math.hypot(ax-bx,ay-by);
  if(length<8)return;
  const u=line?rect(0,0,14,length,null,{fill:k,alpha:.85,z:-2}):null;
  if(u){lastRect.position.set((ax+bx)/2,(ay+by)/2,-2);lastRect.scale.set(14,length,1);lastRect.rotation.z=Math.atan2(ay-by,ax-bx)-Math.PI/2;danger(u,k);}
  if(mark)danger(circle(x1,y1,44-14*k,3.5,TONE.warn,6,{alpha:.95,z:5}),k);
 }

 // Lanes that have just fired stay solid for a moment while their bolts leave the muzzle.
 const glow=Array.from({length:6},()=>({x:0,until:0})),held=[];
 let heldAt=0,flare=null,flareGlow=0,seen={stagger:0,rage:false,mood:'',shield:null};
 function hide(){
  rects.hide();rings.hide();glyphs.hide();dark.visible=ghost.visible=spot.visible=false;
  for(const m of decoys)m.visible=false;
  marks.clear();held.length=0;heldAt=0;flare=null;flareGlow=0;for(const g of glow)g.until=0;
  seen={stagger:0,rage:false,mood:'',shield:null};
 }
 function shieldBurst(state,ctx){
  const seq=state.shieldUp?.seq||0;
  if(seen.shield!==null&&seq>seen.shield&&state.player&&flash(ctx.now)){
   const p=state.player,x=gx(p.x+p.width/2),y=gy(p.y+p.height/2);
   env.ring(x,y,34,250,0x8fefff,.7);env.wave(x,y,430,0x6fd8ff,.8);env.spray(x,y,26,300,0x9ff4ff,8,.6);
  }
  seen.shield=seq;
 }
 function entrance(intro){
  if(!intro)return;
  if(intro.kind==='graviton'){
   // No hull to fly past: the well closes in on the point it will fall from.
   for(let i=0;i<3;i++){const k=(intro.u*1.6+i/3)%1;circle(WIDTH/2,40,60+300*(1-k),3,TONE.portal,6,{alpha:.75*Math.sin(k*Math.PI)});}
   return;
  }
  if(intro.flash>.03){
   circle(intro.x,intro.y,46+90*(1-intro.flash),3,TONE.hot,6,{alpha:intro.flash,z:intro.lift+4});
   spot.visible=true;spot.material.color.set(0xfff1c4);spot.material.opacity=intro.flash;
   spot.position.set(gx(intro.x),gy(intro.y),intro.lift+6);spot.scale.setScalar(240*(calm?.6:.4+.6*intro.flash));
  }
 }
 function frame(state,ctx){
  const b=state.boss,tick=state.tick||0;
  clock=ctx.clock;calm=ctx.calm;
  rects.begin();rings.begin();glyphs.begin();marks.begin();
  spot.visible=false;
  shieldBurst(state,ctx);
  const v13=b&&Array.isArray(b.rings)&&Array.isArray(b.hazards);
  const night=v13&&b.dark&&tick<b.dark.until?b.dark:null;
  over=!!night;
  if(!v13){
   over=false;entrance(ctx.intro);
   dark.visible=ghost.visible=false;for(const m of decoys)m.visible=false;
   if(!b){seen.stagger=0;seen.rage=false;seen.mood='';held.length=0;flare=null;}
   rects.end();rings.end();glyphs.end();marks.end();
   return;
  }
  const cx=b.x+b.width/2,cy=b.y+b.height/2,w=b.warning,act=b.act,s=env.spread();
  // --- the eclipse: the field dims, a lit circle stays on the ship, and marks draw over it
  if(night&&state.player){
   const p=state.player,k=clamp(Math.min((tick-night.from)/16,(night.until-tick)/16),0,1);
   // The desktop depth view shows more than the field: the dimming covers all of it.
   const seen=env.cover?.(),fw=Math.max(WIDTH*s*3,seen?.[0]||0),fh=Math.max(HEIGHT*2.4,seen?.[1]||0);
   dark.visible=true;dark.position.set(0,0,12);dark.scale.set(fw,fh,1);
   const u=dark.material.uniforms;
   u.centre.value.set(.5+gx(p.x+p.width/2)/fw,.5+gy(p.y+p.height/2)/fh);
   u.reach.value.set(night.radius*s/fw,night.radius/fh);
   // Never darker than a field the pilot can still read.
   u.strength.value=k*(calm?.42:.58);
  }else dark.visible=false;
  // --- rifts and the void zone sit under everything else
  if(b.rifts)for(const r of b.rifts)circle(r.x,r.y,r.radius,5,TONE.portal,1,{z:-4});
  if(b.zone)rect(b.zone.x,b.zone.y,b.zone.width,b.zone.height,TONE.block,{style:2,z:-1});
  // --- hazards: the half field, the flare with its pockets, the burning pockets
  const pending=b.hazards.find(h=>h.kind==='flare'&&tick<h.from);
  if(pending)flare={from:pending.from,holes:pending.safe};
  for(const [i,h] of b.hazards.entries()){
   if(h.kind==='flare'){
    if(tick>=h.from)continue;
    danger(rect(h.x,h.y,h.width,h.height,null,{fill:marks.fill(2e8+h.from*16+i,h.from,tick),holes:h.safe,alpha:.8}),marks.fill(2e8+h.from*16+i,h.from,tick));
    for(const r of h.safe)rect(r.x,r.y,r.width,r.height,TONE.safe,{style:1,z:-2});
   }else if(h.kind==='burn'){
    // A pocket is shelter until the flare has fired; then it is the next thing to leave.
    if(pending)continue;
    const live=tick>=h.from,k=clamp(1-(h.from-tick)/SENTINEL_SHEETS.solar.flare.burnAfter,0,1);
    if(live)rect(h.x,h.y,h.width,h.height,TONE.live,{live:1});
    else danger(rect(h.x,h.y,h.width,h.height,null,{fill:k}),k);
   }else{
    const live=tick>=h.from,k=marks.fill(2e8+h.from*16+i,h.from,tick);
    if(live)rect(h.x,h.y,h.width,h.height,TONE.live,{live:1,alpha:.9});
    else danger(rect(h.x,h.y,h.width,h.height,null,{fill:k}),k);
   }
  }
  // The flare itself lasts one tick: hold its picture for a quarter of a second, once.
  if(flare&&tick>=flare.from){if(flash(ctx.now))flareGlow=ctx.now+260;flare.fired=true;}
  if(flare?.fired){
   const k=(flareGlow-ctx.now)/260;
   if(k>0)rect(0,0,WIDTH,HEIGHT,TONE.hot,{live:1,alpha:(calm?.45:.8)*k,holes:flare.holes});
   else flare=null;
  }
  // --- the dash row
  if(w?.mode==='dash'&&w.band){
   const k=clamp((tick-w.start)/Math.max(1,w.at-w.start),0,1);
   danger(rect(0,w.band.y,WIDTH,w.band.height,null,{fill:k,axis:w.dir||1}),k);
  }else if(act?.mode==='dash')rect(0,b.y-8,WIDTH,b.height+16,TONE.live,{live:1,alpha:.85});
  // --- lanes: every one the state marks
  const pulse=b.pulse,age=tick-pulse?.at,well=pulse?.mode==='well'&&age>=0&&age<48;
  const top=b.kind==='graviton'?Math.max(0,b.y+b.height*.83-120):0;
  if(w?.at!==heldAt){
   if(held.length&&tick>=heldAt&&!well)for(const [i,x] of held.entries())if(i<glow.length){glow[i].x=x;glow[i].until=tick+10;}
   held.length=0;heldAt=w?.at||0;
  }
  if(w&&w.mode!=='sweep'&&w.mode!=='well'){held.length=0;for(const x of w.lanes)held.push(x);}
  if(well)for(const x of pulse.lanes)rect(x-WELL/2,top,WELL,HEIGHT-top,TONE.live,{live:1});
  if(w&&w.mode!=='sweep')for(const [i,x] of w.lanes.entries()){
   const k=marks.fill(1e8+w.at*16+i,w.at,tick);
   danger(rect(x-LANE/2,top,LANE,HEIGHT-top,null,{fill:k}),k);
  }
  for(const g of glow)if(g.until>tick)rect(g.x-LANE/2,top,LANE,HEIGHT-top,TONE.live,{live:1,alpha:(g.until-tick)/10});
  // --- aimed fire and drone wings: no lane, so the lock and the entry points are marked
  if(w){
   const k=marks.fill(4e8+w.at*16,w.at,tick);
   aimOf(b,state.player,aims);
   // Among decoys only the lock is marked: a line would point at the real one.
   for(let i=0;i<aims.length;i+=4)aim(aims[i],aims[i+1],aims[i+2],aims[i+3],k,w.mode!=='molten',!b.decoys);
   spawnsOf(b,spawns);
   for(const x of spawns)danger(circle(x,SPAWN_Y,22-6*k,3.5,TONE.warn,6,{alpha:.95,z:5}),k);
  }
  // --- rings: live ones, and the next one while it is still a warning
  const rule=BOSS_RULES.ring;
  for(const r of b.rings){
   if(!ringAlive(r,tick))continue;
   circle(r.x,r.y,ringRadius(r,tick),rule.width,TONE.live,0,{live:1,gapX:r.gapX,gap:r.gap,z:1});
   column(r.gapX,r.gap,.55);
  }
  let next=null;
  if(w&&!w.tailed&&w.mode==='rings')next={gap:w.gaps[w.pulse],k:marks.fill(3e8+w.at*16,w.at,tick)};
  else if(w&&w.mode==='ring'&&(w.pulse===0||b.kind==='graviton'))next={gap:cx,k:marks.fill(3e8+w.at*16,w.at,tick)};
  else if(act?.mode==='collapse')next={gap:cx,k:clamp((tick-act.start)/Math.max(1,act.end-act.start),0,1)};
  if(next){
   danger(circle(cx,cy,rule.start,rule.width,TONE.warn,0,{fill:next.k,gapX:next.gap,gap:rule.gap,z:1}),next.k);
   column(next.gap,rule.gap);
  }
  // --- decoys look like the boss; only the real one gets the armour ring
  for(const [i,m] of decoys.entries()){
   const d=b.decoys?.[i],record=d&&env.hull(b.kind);
   m.visible=!!record;if(!record)continue;
   const fit=env.fitHull(record,d.width,d.height,false);
   // Posed exactly as the stage poses the real hull.
   m.position.set(gx(d.x+d.width/2),gy(d.y+d.height/2)+Math.sin(clock*1.4)*3,0);m.scale.set(fit.width,fit.height,24);
   m.rotation.set(.12+.05*Math.sin(clock*1.1),0,0);
   env.aimShip(m,record,env.rim(),0);
  }
  // --- cloak: a scanline ghost where the hull is; shots pass through it
  const record=b.cloaked&&!b.decoys&&env.hull(b.kind);
  ghost.visible=!!record;
  if(record){
   const fit=env.fitHull(record,b.width,b.height,false),u=ghost.material.uniforms;
   u.map.value=record.texture;hex(u.tint.value,TONE.cloak);u.alpha.value=calm?.7:.62+.12*Math.sin(clock*5);u.clock.value=calm?0:clock*2;
   ghost.position.set(gx(cx),gy(cy),0);ghost.scale.set(fit.width,fit.height,1);
  }
  // --- parts, each with its own silhouette and a health arc
  for(const [i,n] of b.nodes.entries()){
   if(n.y<-60)continue;
   const m=glyphs.next();if(!m)break;
   const part=partOf(n),u=m.material.uniforms,x=n.x+n.width/2,y=n.y+n.height/2,mending=b.repair?.part===i;
   m.visible=true;m.position.set(gx(x),gy(y),4);m.scale.set(64*Math.min(s,1.25),64,1);m.renderOrder=over?9:3;m.material.depthTest=false;
   hex(u.tint.value,part.tint);u.kind.value=part.index;u.broken.value=n.hp>0?0:1;u.flash.value=mending&&!calm?.25+.25*Math.sin(clock*8):0;
   if(mending)circle(x,y,31,3.5,0x6fffae,8,{fill:clamp((tick-b.repair.from)/Math.max(1,b.repair.at-b.repair.from),0,1),z:4});
   else if(n.hp>0)circle(x,y,31,3,part.tint,8,{fill:n.hp/(n.max||n.hp),z:4});
  }
  // --- what a shot does now: armour, an open window, a guard, a cloak
  const mood=bossMood(b,tick),reach=Math.max(b.width,b.height)*.6+(b.kind==='graviton'?40:6);
  if(mood&&b.dying===undefined){
   const beat=calm?1:1+.045*Math.sin(clock*7);
   if(mood.mood==='armoured')circle(cx,cy,reach,6,TONE.armour,2,{alpha:.85,z:-1});
   else if(mood.mood==='open'||mood.mood==='stagger')circle(cx,cy,reach*beat,7,mood.mood==='stagger'?TONE.stagger:TONE.open,3,{z:-1});
   else if(mood.mood==='guarded')circle(cx,cy,reach,5,TONE.guard,4,{z:-1});
   else if(mood.mood==='cloaked'){
    circle(cx,cy,reach,3,TONE.cloak,5,{z:-1});
    if(b.decoys)for(const d of b.decoys)circle(d.x+d.width/2,d.y+d.height/2,reach,3,TONE.cloak,5,{z:-1});
   }
   if(b.enraged)circle(cx,cy,reach+24,5,TONE.rage,7,{alpha:calm?.7:.6+.25*Math.sin(clock*4),z:-5});
   const x=gx(cx),y=gy(cy);
   if(b.stagger&&b.stagger.id!==seen.stagger){
    if(seen.stagger!==null&&b.staggered&&flash(ctx.now)){env.wave(x,y,b.width*2.4,0xffe98a,.8);env.ring(x,y,reach*.5,reach*1.9,0xfff3c4,.55);env.spray(x,y,30,320,0xffe98a,9,.7);}
    seen.stagger=b.stagger.id;
   }
   if(b.enraged&&!seen.rage&&flash(ctx.now))env.wave(x,y,b.width*2.6,0xff2d46,.9);
   seen.rage=!!b.enraged;
   if(mood.mood==='open'&&seen.mood&&seen.mood!=='open'&&seen.mood!=='stagger')env.ring(x,y,reach*.7,reach*1.5,0x44ffdb,.4);
   seen.mood=mood.mood;
  }
  rects.end();rings.end();glyphs.end();marks.end();
 }
 return {frame,hide};
}
