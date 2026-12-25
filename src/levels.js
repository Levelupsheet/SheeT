import {useSky} from './starfield.js';
let procedural=false;
const backdrop = document.getElementById('levelBackdrop');
const video = document.getElementById('levelVideo');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let stage = 1;

function stopVideo() {
  video.pause();
  video.classList.remove('active');
}
function syncPlayback() {
  if ((document.body.classList.contains('planet-active') || document.body.classList.contains('abyss-strained') ||
       document.body.classList.contains('flight-paused') || (stage===2&&document.body.classList.contains('stage-3d'))) ||
      document.body.classList.contains('hub-3d') || procedural || document.hidden || reducedMotion.matches || navigator.connection?.saveData) {
    stopVideo();
    return;
  }
  const source = '/Levels/stage' + stage + '.mp4';
  if (video.getAttribute('src') !== source) video.src = source;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  // A return to the menu can reuse the paused video. 'playing'
  // need not fire again, so reveal its decoded frame explicitly.
  const reveal=()=>{if(!procedural&&!video.paused&&video.readyState>=2&&!document.hidden&&!reducedMotion.matches&&!navigator.connection?.saveData)video.classList.add('active');};
  reveal();
  if(!video.paused&&!video.ended)return;
  video.play().then(reveal).catch(() => video.classList.remove('active'));
}
video.addEventListener('playing', () => {
  if (!procedural && !document.hidden && !reducedMotion.matches && !navigator.connection?.saveData) video.classList.add('active');
  else stopVideo();
});
for(const event of ['loadeddata','canplay','timeupdate'])video.addEventListener(event,()=>{if(!procedural&&!video.paused&&video.readyState>=2&&!document.hidden&&!reducedMotion.matches&&!navigator.connection?.saveData)video.classList.add('active');});
document.addEventListener('pointerdown',syncPlayback,{passive:true});
for (const event of ['error','emptied']) video.addEventListener(event, () => video.classList.remove('active'));
document.addEventListener('visibilitychange', syncPlayback);
window.addEventListener('pagehide', stopVideo);
window.addEventListener('pageshow', syncPlayback);
reducedMotion.addEventListener?.('change',syncPlayback);
new MutationObserver(syncPlayback).observe(document.body,{attributes:true,attributeFilter:['class']});
// Start the muted menu background as well as the gameplay backdrop.
syncPlayback();

// theme: 1-5 are the five stage films; 6 is the boss core, which reuses film 3.
export function updateBackground(theme = 1, level=0) {
  // Level zero is the hangar. Flight levels one and two generate their sky.
  procedural=level===1||level===2||useSky(level);
  stage = theme >= 6 ? 3 : Math.max(1,Math.min(5,theme));
  if(video.getAttribute('src')!=='/Levels/stage'+stage+'.mp4')video.classList.remove('active');
  backdrop.style.backgroundImage = "url('/Levels/stage" + stage + ".jpg')";
  syncPlayback();
}
