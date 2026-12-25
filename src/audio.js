// Decode short effects once; never seek or create HTML media elements on fire.
// Extra cues (pickups, shards, nova, extraction, boss alarms) are synthesized with
// Web Audio, so they cost no downloads.
import {settings,onSettings} from './settings.js';
const effects = new Map();
const loading = new Map();
const active = new Set();
const lastPlayed = new Map();
const MAX_VOICES = 8;
const sources = ['laser1','lose','shieldDown','shieldUp'];
let context, master, hum;

function output() {
  if (!master && context && typeof context.createGain === 'function') {
    master = context.createGain(); master.connect(context.destination); applyVolume();
  }
  return master || context.destination;
}
// Everything the flight plays today is an effect: the Effects level sits under the master volume.
function applyVolume() { if (master) master.gain.value = settings.sound ? settings.volume * (settings.effects ?? 1) : 0; }
onSettings(() => { applyVolume(); if (!settings.sound) stopHum(); });

export function prepareSoundEffects() {
  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContext) return;
  try {
    context ||= new AudioContext();
    // Called directly inside the Start Game gesture for Safari autoplay policy.
    if (context.state !== 'running') context.resume().catch(() => {});
    for (const name of sources) {
      if (loading.has(name)) continue;
      const job = fetch('/Sounds/sfx_'+name+'.mp4')
        .then(response => { if (!response.ok) throw Error('Sound unavailable'); return response.arrayBuffer(); })
        .then(bytes => context.decodeAudioData(bytes))
        .then(buffer => effects.set(name, buffer))
        .catch(() => { loading.delete(name); });
      loading.set(name,job);
    }
  } catch { /* Gameplay does not depend on audio. */ }
}
const ready = () => context && context.state === 'running' && settings.sound;
function throttled(name, gap) {
  const now = context.currentTime;
  if (now - (lastPlayed.get(name) ?? -Infinity) < gap) return true;
  lastPlayed.set(name, now); return false;
}

export function createSound(name, rate = 1) {
  return () => {
    const buffer = effects.get(name);
    if (!ready() || !buffer || active.size >= MAX_VOICES) return;
    // Avoid piling up overlapping identical effects.
    if (throttled(name+rate, 0.09)) return;
    try {
      const voice = context.createBufferSource();
      voice.buffer = buffer;
      if (voice.playbackRate) voice.playbackRate.value = rate;
      voice.connect(output());
      active.add(voice);
      voice.onended = () => { active.delete(voice); voice.disconnect(); };
      voice.start();
    } catch { /* A failed sound must never stop the render loop. */ }
  };
}
export const playLaser = createSound('laser1');
export const playSpread = createSound('laser1', 1.25);
export const playPlasma = createSound('laser1', .7);
export const playExplosion = createSound('lose');
export const playShieldDown = createSound('shieldDown');
export const playShieldUp = createSound('shieldUp');

// ---- synthesized cues ----
function tone(freq, duration, { type = 'sine', volume = .18, slide = 0, delay = 0 } = {}) {
  if (!ready() || typeof context.createOscillator !== 'function') return;
  try {
    const t = context.currentTime + delay, osc = context.createOscillator(), gain = context.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + duration);
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain); gain.connect(output()); osc.start(t); osc.stop(t + duration + .02);
  } catch {}
}
let noiseBuffer;
function noise(duration, { volume = .25, from = 1800, to = 200, delay = 0 } = {}) {
  if (!ready() || typeof context.createBiquadFilter !== 'function') return;
  try {
    if (!noiseBuffer) { noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate); const d = noiseBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = context.currentTime + delay, src = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    src.buffer = noiseBuffer; filter.type = 'lowpass'; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter); filter.connect(gain); gain.connect(output()); src.start(t); src.stop(t + duration);
  } catch {}
}
export function playPickup(kind) {
  if (!ready() || throttled('pickup', .05)) return;
  const base = { nova: 220, time: 520, repair: 440, ammo: 392, shield: 330 }[kind] || 494;
  [1, 1.26, 1.5, 2].forEach((m, i) => tone(base * m, .16, { type: 'triangle', volume: .14, delay: i * .055 }));
}
export function playShard() { if (ready() && !throttled('shard', .045)) tone(1480 + Math.random() * 260, .09, { type: 'sine', volume: .07 }); }
export function playKill(big) { if (ready() && !throttled('kill', .05)) { noise(big ? .5 : .22, { volume: big ? .32 : .16, from: big ? 2400 : 3000, to: 120 }); if (big) tone(90, .4, { type: 'sine', volume: .25, slide: .5 }); } }
export function playNova() { noise(1.1, { volume: .45, from: 4000, to: 60 }); tone(70, 1, { type: 'sine', volume: .35, slide: .4 }); tone(880, .6, { type: 'sawtooth', volume: .05, slide: .25 }); }
export function playMissile() { if (ready() && !throttled('missile', .12)) noise(.28, { volume: .09, from: 900, to: 3000 }); }
export function playStage() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .28, { type: 'triangle', volume: .12, delay: i * .09 })); }
export function playBossWarning() { for (let i = 0; i < 3; i++) { tone(440, .32, { type: 'square', volume: .07, delay: i * .7 }); tone(330, .32, { type: 'square', volume: .07, delay: i * .7 + .35 }); } }
export function playExtractCharge() { tone(180, 3, { type: 'sawtooth', volume: .06, slide: 5 }); tone(360, 3, { type: 'sine', volume: .06, slide: 4 }); }
export function playExtractDone() { noise(.9, { volume: .3, from: 300, to: 6000 }); tone(300, .9, { type: 'sine', volume: .2, slide: 6 }); }
// A pilot was found: a bright rising call that cuts through combat.
export function playMatch() { [660, 880, 1320].forEach((f, i) => tone(f, .22, { type: 'triangle', volume: .16, delay: i * .11 })); tone(1760, .5, { type: 'sine', volume: .08, delay: .33 }); }
export function playDenied() { tone(160, .14, { type: 'square', volume: .06 }); }
export function playClick() { tone(900, .04, { type: 'square', volume: .04 }); }
// A soft hum while the laser beam is held.
export function startHum(pitch = 1) {
  if (!ready() || typeof context.createOscillator !== 'function') return;
  if (hum) { hum.osc.frequency.value = 110 * pitch; return; }
  try {
    const osc = context.createOscillator(), lfo = context.createOscillator(), lfoGain = context.createGain(), gain = context.createGain();
    osc.type = 'sawtooth'; osc.frequency.value = 110 * pitch; lfo.frequency.value = 17; lfoGain.gain.value = 12;
    lfo.connect(lfoGain); lfoGain.connect(osc.frequency); gain.gain.value = .045;
    osc.connect(gain); gain.connect(output()); osc.start(); lfo.start();
    hum = { osc, lfo, gain };
  } catch {}
}
export function stopHum() {
  if (!hum) return;
  try { hum.gain.gain.setTargetAtTime(0, context.currentTime, .03); hum.osc.stop(context.currentTime + .15); hum.lfo.stop(context.currentTime + .15); } catch {}
  hum = null;
}

// Background music is disabled until distribution rights are established.
export function stopMusic() {}
export function playBackgroundMusic() { return null; }

// Short mechanical lock and a resolving chord, routed through game volume.
export function playHullScan(){
 noise(.85,{from:240,to:3700,volume:.11});
 tone(70,1.2,{volume:.13,slide:3.2});
 for(const t of [0,.16,.36,.6,.91])tone(820+t*230,.085,{volume:.044,delay:t,slide:.76});
}
export function playHullArrival(tier){
 noise(.8,{from:1250,to:125,volume:.16});
 tone(135,.88,{volume:.24,slide:.31});
 [220,330,440,554,660,880,1108].slice(0,tier+2).forEach((f,i)=>
  tone(f,1.42,{volume:.105/(i+1),delay:.046*i}));
}
