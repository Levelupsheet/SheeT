// === js/audio.js ===

export function createSound(src) {
    const audio = new Audio(src);
    return () => {
      const sound = audio.cloneNode();
      sound.play().catch(e => console.warn("Sound error:", e));
    };
  }

  export const playLaser = createSound('/Sounds/sfx_laser1.wav');
  export const playExplosion = createSound('/Sounds/sfx_lose.wav');
  export const playShieldDown = createSound('/Sounds/sfx_shieldDown.wav');
  export const playShieldUp = createSound('/Sounds/sfx_shieldUp.wav');

  let music;
  export function stopMusic() {
    if (music) { music.pause(); music.currentTime = 0; }
  }
  export function playBackgroundMusic() {
  stopMusic();
  music = new Audio('/Sounds/abyss-theme.wav');
  music.loop = true;
  music.volume = 0.8; // 80% volume
  music.play().catch(e => console.warn("Music playback error:", e));
  return music; // Return so you can pause/stop later
}
