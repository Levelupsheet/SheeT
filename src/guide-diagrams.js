// The field guide's diagrams: small looping drawings made here, in code. No video, no recording,
// no picture file. Each is one SVG of plain shapes; the motion is CSS (hub.css, "Guide diagrams"),
// so with motion reduced every drawing rests on a frame that still reads, and nothing runs while
// the guide is closed (a closed dialog is not rendered).
// Colours are the kit's tokens by class: gd-ink, gd-dim, gd-accent, gd-ok, gd-warn, gd-danger, gd-xp.
const NS='http://www.w3.org/2000/svg';
const ship='M0 -11 L7 8 L0 4 L-7 8Z';

const FLIGHT=`
 <g class="gd-stars"><circle cx="34" cy="22" r="1"/><circle cx="96" cy="64" r="1"/><circle cx="150" cy="18" r="1"/><circle cx="214" cy="52" r="1"/><circle cx="282" cy="30" r="1"/><circle cx="262" cy="96" r="1"/><circle cx="58" cy="104" r="1"/></g>
 <g class="gd-fl-foes">
  <path class="gd-foe" d="M92 26l9 9-9 9-9-9z"/><path class="gd-foe gd-fl-hit" d="M160 22l9 9-9 9-9-9z"/><path class="gd-foe" d="M228 26l9 9-9 9-9-9z"/>
 </g>
 <path class="gd-shard gd-fl-shard" d="M160 34l5 7-5 7-5-7z"/>
 <path class="gd-bolt-red gd-fl-red" d="M228 40v12"/>
 <g class="gd-fl-ship">
  <path class="gd-bolt gd-fl-b1" d="M160 96v-12"/><path class="gd-bolt gd-fl-b2" d="M160 96v-12"/><path class="gd-bolt gd-fl-b3" d="M160 96v-12"/>
  <path class="gd-ship" transform="translate(160 112)" d="${ship}"/>
  <circle class="gd-touch" cx="160" cy="132" r="7"/>
 </g>
 <text class="gd-label" x="12" y="140">Drag to fly</text><text class="gd-label gd-end" x="308" y="140">Hold Fire</text>`;

const GROUND=`
 <circle class="gd-ring" cx="160" cy="62" r="50"/>
 <path class="gd-warnarea gd-gr-warn" d="M232 62 L150 30 A88 88 0 0 0 150 94Z"/>
 <g class="gd-gr-foe"><circle class="gd-foe" cx="232" cy="62" r="9"/><path class="gd-foe-line" d="M223 62h-10"/></g>
 <circle class="gd-foe gd-gr-foe2" cx="98" cy="30" r="6"/>
 <g class="gd-gr-pilot"><path class="gd-bolt gd-gr-shot" d="M178 62h12"/><circle class="gd-pilot" cx="160" cy="62" r="8"/><path class="gd-pilot-face" d="M168 62h8"/></g>
 <g class="gd-bar">
  <rect x="62" y="118" width="30" height="20" rx="3"/><rect class="gd-gr-dodge" x="100" y="118" width="30" height="20" rx="3"/><rect x="138" y="118" width="30" height="20" rx="3"/><rect x="176" y="118" width="30" height="20" rx="3"/>
  <rect class="gd-ult" x="222" y="118" width="36" height="20" rx="3"/><rect class="gd-ult-fill gd-gr-ult" x="222" y="118" width="36" height="20" rx="3"/>
 </g>
 <text class="gd-key" x="77" y="132">1</text><text class="gd-key" x="115" y="132">2</text><text class="gd-key" x="153" y="132">3</text><text class="gd-key" x="191" y="132">4</text><text class="gd-key" x="240" y="132">5</text>`;

const RACE=`
 <path class="gd-track" d="M136 8 L184 8 L224 142 L96 142Z"/>
 <path class="gd-lane" d="M160 8V142"/>
 <path class="gd-strip gd-rc-strip" d="M109.7 96 L210.3 96 L216.2 116 L103.8 116Z"/>
 <path class="gd-gap" d="M117.5 70 L202.5 70 L207.3 86 L112.7 86Z"/>
 <g class="gd-rc-rival"><path class="gd-draft" d="M0 10 L-12 44 L12 44Z"/><path class="gd-rival" d="${ship}"/></g>
 <g class="gd-rc-ship"><path class="gd-flame gd-rc-flame" d="M-4 8 L0 24 L4 8Z"/><path class="gd-ship" d="${ship}"/></g>
 <g class="gd-meter gd-meter--flow"><rect x="14" y="14" width="8" height="70" rx="2"/><rect class="gd-meter-fill gd-rc-flow" x="14" y="14" width="8" height="70" rx="2"/></g>
 <text class="gd-label" x="28" y="22">Flow</text><text class="gd-label gd-end" x="312" y="81">Jump-well</text><text class="gd-label gd-end" x="312" y="109">Charging strip</text>`;

const EXTRACT=`
 <path class="gd-split" d="M160 10V130"/>
 <text class="gd-label gd-mid" x="80" y="16">Extract</text><text class="gd-label gd-mid" x="240" y="16">Go down</text>
 <g class="gd-meter"><rect x="22" y="126" width="116" height="7" rx="2"/><rect class="gd-meter-fill gd-ex-gate" x="22" y="126" width="116" height="7" rx="2"/></g>
 <path class="gd-beam gd-ex-beam" d="M68 30h24v84h-24z"/>
 <circle class="gd-hold gd-ex-hold" cx="80" cy="98" r="15"/>
 <path class="gd-ship gd-ex-ship" transform="translate(80 98)" d="${ship}"/>
 <path class="gd-shard gd-ex-s1" d="M40 60l4 6-4 6-4-6z"/><path class="gd-shard gd-ex-s2" d="M122 72l4 6-4 6-4-6z"/>
 <path class="gd-tick gd-ex-tick" d="M70 44l7 8 13-15"/>
 <g class="gd-ex-wreck"><path class="gd-ship gd-ex-half1" transform="translate(240 92)" d="M0 -11 L0 4 L-7 8Z"/><path class="gd-ship gd-ex-half2" transform="translate(240 92)" d="M0 -11 L7 8 L0 4Z"/></g>
 <path class="gd-bolt-red gd-ex-red" d="M240 40v12"/>
 <path class="gd-shard gd-ex-l1" d="M240 86l4 6-4 6-4-6z"/><path class="gd-shard gd-ex-l2" d="M240 86l4 6-4 6-4-6z"/><path class="gd-shard gd-ex-l3" d="M240 86l4 6-4 6-4-6z"/>
 <g class="gd-meter gd-meter--hull"><rect x="182" y="126" width="116" height="7" rx="2"/><rect class="gd-meter-fill gd-ex-hull" x="182" y="126" width="116" height="7" rx="2"/></g>`;

const DRAWINGS={
 flight:[FLIGHT,'A ship at the bottom of the screen slides from side to side and fires upward; a struck enemy drops a blue shard and a red bolt passes the ship.'],
 ground:[GROUND,'A pilot seen from above fires at a hostile; the hostile marks an area, the pilot dodges out of it, and the fifth button fills as the fight goes on.'],
 race:[RACE,'A ship follows a rival along a track, fills a meter by driving clean, boosts over a gap in the track and passes.'],
 extract:[EXTRACT,'On the left a ship fills its shard bar, holds Extract and leaves in a beam with its shards. On the right a ship is hit, breaks up and its shards scatter.']
};
/** A figure with the drawing for a page of the guide. @param {'flight'|'ground'|'race'|'extract'} kind @param {string} caption */
export function diagram(kind,caption){
 const [body,alt]=DRAWINGS[kind],figure=document.createElement('figure');
 figure.className='guide-figure';
 const svg=document.createElementNS(NS,'svg');
 svg.setAttribute('viewBox','0 0 320 146');svg.setAttribute('class','guide-diagram gd-'+kind);svg.setAttribute('role','img');svg.setAttribute('aria-label',alt);
 svg.innerHTML=body;
 figure.append(svg);
 if(caption){const line=document.createElement('figcaption');line.textContent=caption;figure.append(line);}
 return figure;
}
export const DIAGRAMS=Object.freeze(Object.keys(DRAWINGS));
