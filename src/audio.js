// === js/audio.js ===

export function createSound(src) {
    const voices = [];
    let next = 0;
    return () => {
      // Bound concurrent audio decoders. Reuse ended voices first.
      let sound = voices.find(voice => voice.paused || voice.ended);
      if (!sound && voices.length < 4) {
        sound = new Audio(src);
        voices.push(sound);
      }
      if (!sound) { sound = voices[next++ % voices.length]; sound.pause(); }
      sound.currentTime = 0;
      sound.play().catch(() => {});
    };
  }

  export const playLaser = createSound('/Sounds/sfx_laser1.ogg');
  export const playExplosion = createSound('/Sounds/sfx_lose.ogg');
  export const playShieldDown = createSound('/Sounds/sfx_shieldDown.ogg');
  export const playShieldUp = createSound('/Sounds/sfx_shieldUp.ogg');

  let music;
  export function stopMusic() {
    if (music) { music.pause(); music.currentTime = 0; }
  }
  export function playBackgroundMusic() {
  stopMusic();
  music = new Audio('/Sounds/Sonic-audio.mp4');
  music.loop = true;
  music.volume = 0.8; // 80% volume
  music.play().catch(e => console.warn("Music playback error:", e));
  return music; // Return so you can pause/stop later
}
