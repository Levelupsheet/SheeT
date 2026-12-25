// Launch sequence: the hangar ship rockets off, the SheeTy Abyss title ignites on
// black, then a burning edge eats the black away and the flight begins beneath it.
// Presentation only: the original Start Game handler still starts the run.
import {pendingOfferStage} from './landing.js';
import {askPilot} from './pilot-dialog.js';
import {stageAt} from './abyss-simulation.js';
import { hubStage } from './hub-scene.js';
import { prepareSoundEffects } from './audio.js';
import {getSelectedShip,getGuestShip} from './shipSelector.js';
import { authorityPreviewAllowed } from './authority-client.js';

const button = document.getElementById('startButton');
const overlay = document.getElementById('abyss-intro');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let releasing = false, playing = false;

if (button && overlay) {
  const word = overlay.querySelector('.intro-word');
  for (const part of word.querySelectorAll('span')) {
    const text = part.textContent; part.textContent = '';
    for (const ch of text) { const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; part.append(s); }
  }
  const letters = [...word.querySelectorAll('.ch')];

  button.addEventListener('click', event => {
    if (releasing) return;
    if (playing) { event.stopImmediatePropagation(); return; }
    if (button.disabled) return;
    if (!getSelectedShip() || (!getGuestShip()&&!authorityPreviewAllowed())) return;   // let the original handler explain
    event.stopImmediatePropagation(); event.preventDefault();
    playing = true;
    prepareSoundEffects();   // inside the tap, for Safari's audio unlock
    // A pending landing decision is a recovery handle, not a banked level.
    const offer=!getGuestShip()&&pendingOfferStage();
    const checkpoint=Number(button.dataset.checkpoint);
    const saved=offer||checkpoint;
    const begin=fresh=>{
      const n=fresh?1:saved;
      button.dataset.fresh=String(fresh);
      overlay.querySelector('.intro-stage').textContent='Stage '+n+' · '+stageAt(n).name;
      document.getElementById('startScreen').inert=true;
      if(reduced.matches){
        overlay.hidden=false;overlay.classList.add('ready','lit');
        setTimeout(()=>{overlay.hidden=true;overlay.classList.remove('ready','lit');release();playing=false;},850);
      }else run();
    };
    if(!saved){begin(true);return;}
    const choice=document.getElementById('launchChoice');
    choice.returnValue='cancel';
    document.getElementById('resumeStage').textContent=offer?
      'Return to landing decision — Stage '+offer:'Continue expedition — Stage '+checkpoint;
    document.getElementById('saveState').textContent=checkpoint?
      'Saved at Stage '+checkpoint+' · '+stageAt(checkpoint).name:'Landing decision pending';
    document.getElementById('launchDetail').textContent=offer?
      'Reconnect to check your pending landing. Starting over abandons this flight and replaces any saved checkpoint.':
      'Starting over replaces this ship’s checkpoint after confirmation. Your gear, ship condition and banked shards carry over.';
    choice.addEventListener('close',async()=>{
      if(!['resume','fresh'].includes(choice.returnValue)){playing=false;return;}
      const effect=(offer?'This abandons the pending landing. ':'')+
        (checkpoint?'This replaces your Stage '+checkpoint+' checkpoint. ':'')+
        'You keep your ships, damage, gear, pilot progress and banked shards.';
      if(choice.returnValue==='fresh'&&!await askPilot('Start over at Stage 1?',effect,'Start at Stage 1')){
        playing=false;
        return;
      }
      begin(choice.returnValue==='fresh');
    },{once:true});
    choice.showModal();
  }, true);

  function release() {
    document.getElementById('startScreen').inert=false;
    releasing = true;
    try { button.click(); } finally { releasing = false; }
  }

  function run() {
    hubStage.launch();
    letters.forEach(el => el.classList.remove('on'));
    overlay.classList.remove('ready', 'lit', 'burning');
    const timers = [], later = (fn, ms) => timers.push(setTimeout(fn, ms));
    later(() => { overlay.hidden = false; requestAnimationFrame(() => overlay.classList.add('ready')); }, 520);
    letters.forEach((el, i) => later(() => { el.classList.add('on'); if (i === 3) overlay.classList.add('lit'); }, 820 + i * 80));
    const burnAt = 820 + letters.length * 80 + 650;
    later(() => { release(); burn(() => { overlay.hidden = true; overlay.classList.remove('ready', 'lit', 'burning'); playing = false; }); }, burnAt);
    // Never strand the player behind the overlay.
    later(() => { if (playing) { overlay.hidden = true; playing = false; if (!document.body.classList.contains('playing')) release(); } }, burnAt + 4000);
  }

  function burn(done) {
    const canvas = overlay.querySelector('canvas');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true });
    if (!gl) { overlay.classList.add('burning'); setTimeout(done, 700); return; }
    const program = gl.createProgram();
    const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); };
    add(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
    add(gl.FRAGMENT_SHADER, `precision mediump float;uniform vec2 res;uniform float t;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*8.7)*.08;}
      void main(){
        vec2 uv=(gl_FragCoord.xy-res*.5)/max(res.x,res.y);
        float d=length(uv)*1.7+fbm(uv*5.+3.)*.55-(t*1.75-.12);
        if(d<0.){gl_FragColor=vec4(0.);return;}
        float glow=exp(-d*30.),ember=exp(-d*9.)*.55;
        vec3 c=vec3(1.,.86,.58)*glow+vec3(1.,.48,.12)*ember*(.6+.4*fbm(uv*30.+t*4.));
        gl_FragColor=vec4(mix(vec3(0.),c,clamp(glow+ember,0.,1.)),clamp(smoothstep(0.,.012,d)+glow,0.,1.));
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { overlay.classList.add('burning'); setTimeout(done, 700); return; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(innerWidth * scale); canvas.height = Math.round(innerHeight * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(program, 'res'), canvas.width, canvas.height);
    const tLoc = gl.getUniformLocation(program, 't');
    gl.clearColor(0, 0, 0, 1);
    overlay.classList.add('burning');
    const start = performance.now(), duration = 1700;
    (function frame(now) {
      const k = Math.min(1, (now - start) / duration);
      gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(tLoc, k * k * (3 - 2 * k) * .92 + k * .08); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (k < 1) requestAnimationFrame(frame); else done();
    })(start);
  }
}
