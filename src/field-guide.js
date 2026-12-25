// The field guide: one place for how the game works, opened from the hub's status row and from
// the pause menu. It replaces the hangar's "Mission briefing" and the "Flight manual".
// Numbers are read from the tables the rules use, so the guide cannot drift from the game.
import {icon} from './ui-kit/icons.js';
import {bindTabs} from './ui-kit/kit.js';
import {TICK_HZ,SHARD_GATE,EXTRACT_TICKS,DURATIONS,CLOCK,SHIELD_COOLDOWN,MODULES,STAGES,SECTOR_SIZE,GATE_DURATION,stageAt} from './abyss-simulation.js';
import {SKIP,placed} from './race-result.js';
import {AUTO_EXTRACT_SECONDS} from './wing.js';
import {POWERUP_ART,POWERUP_INFO} from './powerup-art.js';
import {PILOTS} from './pilots.js';
import {SHIP_LOADOUTS} from './abyss-loadout.js';
import {hubFacts,rollWeights} from './shipSelector.js';
import {touchPrimary} from './settings.js';

const seconds=ticks=>Math.round(ticks/TICK_HZ);
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
function card(title,text,{art='',tone='',quiet=false}={}){
 const box=el('article','guide-card'+(art?'':' guide-card--plain')+(quiet?' guide-card--quiet':''));
 if(art)box.insertAdjacentHTML('afterbegin',icon(art,{size:36}));
 if(tone)box.style.setProperty('--guide-tone',tone);
 box.append(el('b','',title),el('p','',text));
 return box;
}
const grid=(...cards)=>{const box=el('div','guide-grid');box.append(...cards);return box;};
// Where the bosses stand in a sector, from the stage table itself.
const bossStages=()=>STAGES.map((s,n)=>s?.boss?n:0).filter(Boolean);
const list=items=>items.length>1?items.slice(0,-1).join(', ')+' and '+items.at(-1):items.join('');

// Timed effects say the rules' own durations; the rest keep the catalogue's line.
function powerLine(kind){
 if(kind==='overdrive')return 'Doubles your fire rate for '+seconds(DURATIONS.overdrive)+' seconds.';
 if(kind==='shield')return 'Absorbs the next two hits for '+seconds(DURATIONS.shield)+' seconds. A stored one fires itself at half hull, then cools for '+seconds(SHIELD_COOLDOWN)+' seconds.';
 if(kind==='magnet')return 'Pulls shards and pickups to your ship for '+seconds(DURATIONS.magnet)+' seconds.';
 if(kind==='time')return 'Adds '+seconds(CLOCK.core)+' seconds to the stage clock. Up to '+CLOCK.cores+' a stage.';
 return POWERUP_INFO[kind].text;
}

const TABS=[
 ['basics','Basics',()=>{
  const facts=hubFacts(),bosses=bossStages();
  const fly=touchPrimary?'Drag anywhere: your ship rides just above your finger. Hold Fire to shoot.':
   'Steer with the arrow keys, WASD or a drag. Hold Space, Fire or the mouse to shoot.';
  const cadence=facts.encounters?'A guardian holds every stage and a major boss every fourth stage.':
   'Bosses guard stages '+list(bosses)+' of each '+SECTOR_SIZE+'-stage sector.';
  const loss=facts.mode==='member'?'Going down costs unbanked shards and disables the hull. Repair it at the station or fly a free loaner.':
   'Guests can retry with their last ship. Sign in to keep banked progress.';
  const intel=document.getElementById('mission-intel');
  const briefed=!!intel?.textContent.trim();
  if(briefed)intel.className='guide-card guide-card--plain guide-intel';
  const rates=rollWeights().boosted,total=Object.values(rates).reduce((n,w)=>n+w,0)||1;
  const drop=card('Drop rates','Boosted roll, with every rarity still open to you. A rarity you already hold three hulls of leaves the draw.',{quiet:true});
  const table=el('ul','guide-rates');
  for(const [color,weight] of Object.entries(rates)){
   const row=el('li');row.append(el('span','',SHIP_LOADOUTS[color].rarity),el('span','',(100*weight/total).toFixed(1)+'%'));table.append(row);
  }
  drop.append(table);
  return [
   ...(briefed?[intel]:[]),
   grid(
    card('Fly and fire',fly,{art:'blaster'}),
    card('Loot',"Collect the blue shards enemies drop. Dodge red bolts.",{art:'shards'}),
    card('Extract','With '+SHARD_GATE+' shards, hold Extract during a wave or after a boss. Survive the '+seconds(EXTRACT_TICKS)+'-second warp to bank the haul.',{art:'warp'}),
    card('Stage clock','You start with '+seconds(CLOCK.start)+' seconds. Clearing a stage adds '+seconds(CLOCK.quota)+' and tops the clock up to '+seconds(CLOCK.stage)+'. It never holds more than '+seconds(CLOCK.cap)+'.',{art:'clock'}),
    card('Bosses',cadence,{art:'objective'}),
    card('If you go down',loss,{art:'hull'}),
    card('Pause','A solo flight freezes when you pause or switch apps, a limited number of times. The pause menu shows how many are left. Co-op flights keep running.',{art:'pause'}),
    card('Ship power','Level, rarity and gear make power. Each boss you extract from installs one module: '+list([...MODULES])+'.',{art:'part'})
   ),
   drop
  ];
 }],
 ['pilots','Pilots',()=>[
  el('p','','Your pilot fights on the planet surface after each boss. Change pilot from the hub at any time.'),
  grid(...PILOTS.map(p=>{
   const box=card(p.name,p.summary);box.classList.remove('guide-card--plain');
   const swatch=el('i');swatch.style.setProperty('--a',p.swatch[0]);swatch.style.setProperty('--b',p.swatch[1]);swatch.style.setProperty('--c',p.swatch[2]);
   box.prepend(swatch);return box;
  }))
 ]],
 ['planets','Planets',()=>[grid(
  card('Landing','Beat a boss and a landing is offered. Your pilot drops to the surface with their own kit.',{art:'pad'}),
  card('Dodge','Tap Dodge without steering to slip a marked boss attack, or steer to choose the direction.',{art:'dodge'}),
  card('Recharge','Your suit recharges when you clear the last wave before the planet boss.',{art:'heal'}),
  card('Caches','Look beyond the main route for a sealed cache.',{art:'cache'}),
  card('Board to bank','Collect the boss shard and board your ship to secure your parts.',{art:'cargo'}),
  card('Upgrades','At the station, parts and shards upgrade your suit, strike rifle, pulse and ship blaster.',{art:'part'})
 )]],
 ['wormholes','Wormholes',()=>{
  const best=SKIP[1],step=SKIP[1]-SKIP[2],last=SKIP.length-1;
  return [grid(
   card('Enter or pass','A wormhole falls down the screen over '+seconds(GATE_DURATION)+' seconds. Fly through its bright centre to race, or past it to keep fighting.',{art:'warp'}),
   card('Race','Hold Gas and steer. Double tap Gas to boost. Dodge meteors, pulsar beams and gravity wells.',{art:'boost'}),
   card('Why race',placed(1)+' place clears '+best+'% of the wave. Each place lower clears '+step+' points less, down to '+SKIP[last]+'% for '+placed(last)+'.',{art:'trophy'}),
   card('Charges','Collect one charge and tap Fire. Amber is Hyperdrive, cyan shields and repairs, pink is an EMP that slows nearby rivals.',{art:'emp'}),
   card('Black holes','Steer away from the centre: the closer you are, the faster time runs out. The event horizon destroys even a shielded ship.',{art:'well'})
  )];
 }],
 ['factions','Factions',()=>[grid(
  card('Two sides','The Concord and The Dominion fight over the Abyss. Your side sets your colours and emblem.',{art:'concord',tone:'var(--ak-concord)'}),
  card('The pledge','A signed-in pilot with a ship pledges once. The choice is permanent.',{art:'dominion',tone:'var(--ak-dominion)'}),
  card('Boss crystals','The shards bosses drop wait in your vault when you extract or board with them.',{art:'shards'}),
  card('Deposit','Deposit from the hub to raise your faction. Deeper stages are worth more, and it never spends your Sheet Shards.',{art:'cargo'}),
  card('Guests','Guests fly without a pledge. Faction XP needs an account.',{art:'sign-in'})
 )]],
 ['coop','Co-op',()=>[grid(
  card('Queue','Sign in and join the queue before launch or from Pause.',{art:'co-op'}),
  card('Extract together','Collect '+SHARD_GATE+' shards each. When both are ready, extraction starts in '+AUTO_EXTRACT_SECONDS+' seconds unless you choose Stay solo.',{art:'warp'}),
  card('Shared','Stage progress and boss fights are shared. Your hull, loot and score stay yours.',{art:'objective'}),
  card('Landing and racing','Land together with two owned ships. Enter a wormhole at the same time to race as a team: the better finish counts.',{art:'pad'}),
  card('If your wingmate leaves','Extract alone or keep flying. If you are destroyed, spectate or return to the hub.',{art:'hull'})
 )]],
 ['powerups','Power-ups',()=>{
  const kinds=Object.keys(POWERUP_INFO);
  const tray=el('div','guide-icons'),detail=card(POWERUP_INFO[kinds[0]].name,powerLine(kinds[0]));
  detail.setAttribute('aria-live','polite');
  const show=kind=>{
   detail.querySelector('b').textContent=POWERUP_INFO[kind].name;detail.querySelector('p').textContent=powerLine(kind);
   for(const b of tray.children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
  };
  for(const kind of kinds){
   const button=el('button','guide-icon');button.type='button';button.dataset.kind=kind;button.setAttribute('aria-label',POWERUP_INFO[kind].name);
   const img=el('img');img.src=POWERUP_ART[kind];img.alt='';img.width=40;img.height=40;button.append(img);
   button.onclick=()=>show(kind);tray.append(button);
  }
  show(kinds[0]);
  return [tray,detail,grid(
   card('Weapons','Spread, laser and plasma replace the blaster. Missiles, overdrive, shield and magnet stack on top.',{art:'spread'}),
   card('Boss caches','Each boss victory grants one reward: Aegis for a spell of immunity, or Warp to extract at once, even below '+SHARD_GATE+' shards.',{art:'cache'}),
   card('Threats','Scouts flank, shooters hold range, divers aim then commit. Interceptors fire twin shots; gunships park and fire spreads.',{art:'warning'})
  )];
 }]
];

const sheet=document.getElementById('codexSheet'),tabs=document.getElementById('guide-tabs'),panels=document.getElementById('guide-panels');
function fill(){
 // The live stage note belongs to the page; park it while the cards are redrawn.
 const intel=document.getElementById('mission-intel');
 if(intel){intel.className='ak-sr';sheet.append(intel);}
 for(const [id,,content] of TABS)document.getElementById('guide-'+id)?.replaceChildren(...content());
}
if(sheet&&tabs&&panels){
 TABS.forEach(([id,label],i)=>{
  const tab=el('button','ak-tab',label);tab.type='button';tab.id='guide-tab-'+id;
  tab.setAttribute('role','tab');tab.setAttribute('aria-controls','guide-'+id);tab.setAttribute('aria-selected',String(!i));
  const panel=el('section','ak-tabpanel guide-panel');panel.id='guide-'+id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);
  tabs.append(tab);panels.append(panel);
 });
 bindTabs(tabs);
 fill();
 // Redrawn when opened, so the stage note, the account and the rules in force are current.
 let wasOpen=false;
 new MutationObserver(()=>{
  if(sheet.open&&!wasOpen){fill();panels.scrollTop=0;}
  wasOpen=sheet.open;
 }).observe(sheet,{attributes:true,attributeFilter:['open']});
 tabs.addEventListener('click',()=>{panels.scrollTop=0;});
 // Swipe the header down to close.
 const head=sheet.querySelector('.hub-sheet__head');
 let from=null;
 head?.addEventListener('pointerdown',e=>{from=e.clientY;});
 head?.addEventListener('pointerup',e=>{if(from!==null&&e.clientY-from>60)sheet.close();from=null;});
 head?.addEventListener('pointercancel',()=>{from=null;});
}
