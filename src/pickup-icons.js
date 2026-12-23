// Original flight insignia. Drawn on a 64-unit grid for the 20–32 px
// in-flight footprint. Keep the negative space open at phone scale.
// Each entry is a foreground silhouette and an optional illuminated inset.
const insignia={
 spread:['M27 37V18L32 11 37 18V37ZM19 44 10 28 11 20 19 24 26 40ZM45 44 38 40 45 24 53 20 54 28Z','M27 42H37L32 51Z'],
 laser:['M30 51 29 25 14 34 20 23 32 11 44 23 50 34 35 25 34 51Z','M14 38 24 32V39L19 44ZM50 38 40 32V39L45 44Z'],
 plasma:['M12 35Q12 17 32 12L26 21Q15 30 24 42ZM52 29Q52 47 32 52L38 43Q49 34 40 22Z','M32 20 41 32 32 44 23 32Z'],
 missiles:['M17 38 25 26 26 19 32 11 38 19 39 26 47 38V45L37 39H27L17 45ZM29 22V30H35V22Z','M27 43H37L32 53Z'],
 overdrive:['M12 32 32 12 52 32H40L32 24 24 32Z','M15 48 32 31 49 48H37L32 43 27 48Z'],
 shield:['M13 20 32 12 51 20 48 36Q44 46 32 53 20 46 16 36ZM21 25 23 35Q26 41 32 45 38 41 41 35L43 25 32 21Z','M32 24 39 27 37 35 32 40Z'],
 magnet:['M14 26H24V34A8 8 0 0 0 40 34V26H50V34A18 18 0 0 1 14 34Z','M14 16H24V23H14ZM40 16H50V23H40Z'],
 nova:['M32 9 37 25 51 20 42 32 52 44 37 39 32 55 27 39 12 44 22 32 13 20 27 25Z','M32 25 38 32 32 39 26 32Z'],
 time:['M16 14H48V21H45V26L38 32 45 38V43H48V50H16V43H19V38L26 32 19 26V21H16ZM26 21V24L32 29 38 24V21Z','M23 43 32 35 41 43Z'],
 ammo:['M15 43V26L19 19 24 26V43ZM27 43V20L32 12 37 20V43ZM40 43V26L45 19 49 26V43Z','M15 46H49V51H15Z'],
 repair:['M26 14H38V26H50V38H38V50H26V38H14V26H26Z','M26 38H38V50H26Z']
};

// Share a faceted titanium rim and a recessed enamel field between the
// briefing, active effects, Canvas and WebGL. No network fetch on first drop.
export function pickupArt(palette){
 const art={};
 for(const [kind,[mark,inset]] of Object.entries(insignia)){
  const tint=palette[kind].color;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">
   <defs>
    <linearGradient id="alloy" x2=".32" y2="1">
     <stop stop-color="white"/><stop offset=".21" stop-color="${tint}"/><stop offset=".5" stop-color="#293754"/>
     <stop offset=".76" stop-color="#a4bcd9"/><stop offset="1" stop-color="#43516b"/>
    </linearGradient>
    <radialGradient id="well" cy="0" r="1">
     <stop stop-color="${tint}"/><stop offset=".56" stop-color="#14233d"/><stop offset="1" stop-color="#02071c"/>
    </radialGradient>
   </defs>
   <path fill="url(#alloy)" stroke="#07122b" stroke-width="2" d="M17 2H47L62 17V47L47 62H17L2 47V17Z"/>
   <path fill="url(#well)" stroke="${tint}" stroke-width="2" d="M19 7H45L57 19V45L45 57H19L7 45V19Z"/>
   <path fill="#030e23" d="M18 2H46L41 8H23ZM18 62H46L41 56H23Z"/>
   <path fill="${tint}" d="M24 3H40V6H24ZM24 58H40V61H24ZM2 23H6V41H2ZM58 23H62V41H58Z"/>
   <path fill="white" fill-rule="evenodd" stroke="#031229" stroke-width="2" paint-order="stroke" d="${mark}"/>
   <path fill="${tint}" d="${inset}"/>
  </svg>`;
  art[kind]='data:image/svg+xml,'+encodeURIComponent(svg);
 }
 return Object.freeze(art);
}
