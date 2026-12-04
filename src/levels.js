import { getLevel } from './state.js';

const backdrop = document.getElementById('levelBackdrop');
const video = document.getElementById('levelVideo');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let stage = 1;

function stopVideo() {
  video.pause();
  video.classList.remove('active');
}
function syncPlayback() {
  if (!document.body.classList.contains('playing') || document.hidden || reducedMotion.matches || navigator.connection?.saveData) {
    stopVideo();
    return;
  }
  const source = '/Levels/stage' + stage + '.mp4';
  if (video.getAttribute('src') !== source) video.src = source;
  video.muted = true;
  video.play().catch(() => video.classList.remove('active'));
}
video.addEventListener('playing', () => {
  if (document.body.classList.contains('playing') && !document.hidden && !reducedMotion.matches && !navigator.connection?.saveData) video.classList.add('active');
  else stopVideo();
});
for (const event of ['error','emptied']) video.addEventListener(event, () => video.classList.remove('active'));
document.addEventListener('visibilitychange', syncPlayback);
window.addEventListener('pagehide', stopVideo);
window.addEventListener('pageshow', syncPlayback);
reducedMotion.addEventListener?.('change',syncPlayback);
new MutationObserver(syncPlayback).observe(document.body,{attributes:true,attributeFilter:['class']});

export function updateBackground() {
  const level = getLevel();
  stage = level >= 6 ? 3 : Math.max(1,Math.min(5,level));
  video.classList.remove('active');
  backdrop.style.backgroundImage = "url('/Levels/stage" + stage + ".jpg')";
  syncPlayback();
}
