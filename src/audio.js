// Decode short effects once; never seek or create HTML media elements on fire.
const effects = new Map();
const loading = new Map();
const active = new Set();
const lastPlayed = new Map();
const MAX_VOICES = 8;
const sources = ['laser1','lose','shieldDown','shieldUp'];
let context;
let music;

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

export function createSound(name) {
  return () => {
    const buffer = effects.get(name);
    if (!context || context.state !== 'running' || !buffer || active.size >= MAX_VOICES) return;
    const now = context.currentTime;
    // Avoid piling up overlapping identical effects. Weapon mechanics are unchanged.
    if (now - (lastPlayed.get(name) ?? -Infinity) < 0.09) return;
    try {
      const voice = context.createBufferSource();
      voice.buffer = buffer;
      voice.connect(context.destination);
      active.add(voice);
      voice.onended = () => { active.delete(voice); voice.disconnect(); };
      voice.start();
      lastPlayed.set(name,now);
    } catch { /* A failed sound must never stop the render loop. */ }
  };
}
export const playLaser = createSound('laser1');
export const playExplosion = createSound('lose');
export const playShieldDown = createSound('shieldDown');
export const playShieldUp = createSound('shieldUp');

export function stopMusic() {
  if (music) { music.pause(); music.currentTime = 0; }
}
export function playBackgroundMusic() {
  stopMusic();
  music = new Audio('/Sounds/Sonic-audio.mp4');
  music.loop = true;
  music.volume = 0.8;
  music.play().catch(() => {});
  return music;
}
