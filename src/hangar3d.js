// Menu presentation: the chosen ship turns in 3D inside its frame. The original
// image stays in the page for assistive technology and as the fallback.
import { stage3d } from './render3d.js';
import { bindStage } from './ship-reveal.js';

bindStage(stage3d);

if (stage3d.active) {
  const follow = () => {
    queued=false;
    if (!stage3d.active || document.body.matches('.playing,.planet-active')) { document.body.classList.remove('hangar-3d'); return; }
    resume();
    const reel = document.querySelector('.hull-reel');
    if (reel) {
      // While the reel is still turning there is no hull to show yet.
      if (!reel.dataset.source) { stage3d.showcase(null); return; }
      const rect = reel.querySelector('.reveal-slot').getBoundingClientRect();
      stage3d.showcase(reel.dataset.source, rect, reel);
      return;
    }
    const slot = document.getElementById('slot'), image = slot?.querySelector('img');
    const rect = image && slot.getClientRects().length ? slot.getBoundingClientRect() : null;
    const shown = Boolean(rect && rect.bottom > 0 && rect.top < window.innerHeight && !document.querySelector('dialog[open]'));
    // The flat image stays visible until the 3D hull has actually loaded, so a slow or
    // failed model never leaves an empty pad.
    const meshed = shown && stage3d.shown(image.currentSrc || image.src);
    document.body.classList.toggle('hangar-3d', meshed);
    if (shown && !meshed) setTimeout(resume, 250);
    // A confirmed ship makes Start the one primary action; Respin steps back.
    document.body.classList.toggle('ship-confirmed', document.getElementById('startButton').style.display !== 'none');
    stage3d.showcase(shown && !stage3d.failed(image.currentSrc || image.src) ? image.currentSrc || image.src : null, rect);
  };
  let queued=false;
  function resume(){if(!queued){queued=true;requestAnimationFrame(follow);}}
  new MutationObserver(()=>{if(!document.body.matches('.playing,.planet-active'))resume();})
   .observe(document.body,{attributes:true,attributeFilter:['class']});
  resume();
  // Drag the ship (or use the arrows) to turn it on its pad. A drag never opens the
  // ship manager; a plain tap still does.
  const slot = document.getElementById('slot');
  let drag = null, dragged = false;
  slot?.addEventListener('pointerdown', e => { drag = { x: e.clientX, id: e.pointerId }; dragged = false; });
  slot?.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) dragged = true;
    if (dragged) { stage3d.spin(dx * .012); drag.x = e.clientX; }
  });
  const end = () => { drag = null; };
  slot?.addEventListener('pointerup', end); slot?.addEventListener('pointercancel', end);
  slot?.addEventListener('click', e => { if (dragged) { e.stopImmediatePropagation(); e.preventDefault(); dragged = false; } }, true);
  for (const button of document.querySelectorAll('.holo-rot')) button.addEventListener('click', () => stage3d.spin(Number(button.dataset.rot) * .9));
}

// Ship readout: rarity badge and stat bars built from the confirmed ship line.
const result = document.getElementById('result');
if (result) {
  const panel = document.createElement('div');
  panel.className = 'ship-readout'; panel.setAttribute('aria-hidden', 'true'); panel.hidden = true;
  result.after(panel);
  const RARITY = { Common: 'common', Uncommon: 'uncommon', Rare: 'rare', Epic: 'epic', SHEET: 'sheet' };
  const render = () => {
    const m = /#(\d+)\s*·\s*(\w+)\s*·\s*Armor\s*(\d+)\s*·\s*Ammo\s*(\d+)/.exec(result.textContent || '');
    document.body.classList.toggle('has-readout', Boolean(m));
    if (!m) { panel.hidden = true; return; }
    const [, num, rarity, armor, ammo] = m;
    panel.hidden = false;
    panel.dataset.rarity = RARITY[rarity] || 'common';
    document.body.dataset.rarity=panel.dataset.rarity;
    panel.innerHTML = '<div class="readout-head"><span class="readout-badge"></span><span class="readout-hull"></span></div>' +
      '<div class="readout-stat"><span>Armor</span><i><b style="width:' + Math.min(100, armor / 32 * 100) + '%"></b></i><strong></strong></div>' +
      '<div class="readout-stat"><span>Ammo</span><i><b style="width:' + Math.min(100, ammo / 800 * 100) + '%"></b></i><strong></strong></div>';
    panel.querySelector('.readout-badge').textContent = rarity;
    panel.querySelector('.readout-hull').textContent = 'Hull #' + num;
    const values = panel.querySelectorAll('.readout-stat strong');
    values[0].textContent = armor; values[1].textContent = ammo;
  };
  new MutationObserver(render).observe(result, { childList: true, characterData: true, subtree: true });
  render();
}
