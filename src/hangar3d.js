// Menu presentation: the chosen ship turns in 3D inside its frame. The original
// image stays in the page for assistive technology and as the fallback.
import { stage3d } from './render3d.js';

if (stage3d.active) {
  const follow = () => {
    requestAnimationFrame(follow);
    if (!stage3d.active || document.body.classList.contains('playing')) { document.body.classList.remove('hangar-3d'); return; }
    const slot = document.getElementById('slot'), image = slot?.querySelector('img');
    const rect = image && slot.getClientRects().length ? slot.getBoundingClientRect() : null;
    const shown = Boolean(rect && rect.bottom > 0 && rect.top < window.innerHeight && !document.querySelector('dialog[open]'));
    document.body.classList.toggle('hangar-3d', shown);
    stage3d.showcase(shown ? image.currentSrc || image.src : null, rect);
  };
  requestAnimationFrame(follow);
}
