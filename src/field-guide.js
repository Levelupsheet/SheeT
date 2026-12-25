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
import {diagram} from './guide-diagrams.js';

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

// The words the planet uses for each kit's five buttons, in button order: strike, dodge, skill one,
// skill two, ultimate. Copied word for word from the planet client's own table (Ondapulse
// orbit/src/ground-kit.js MOVES, the pause sheet there), which carries no numbers; keep in step.
const SLOT_NAMES=['Strike','Dodge','Skill one','Skill two','Ultimate'];
export const GROUND_MOVES=Object.freeze({
 vanguard:[
  ['Carbine, every fifth round a rail shot','Steady shots at range. Keep firing and a rail shot punches straight down the line.'],
  ['Roll','A quick roll. Nothing can hit you while it lasts.'],
  ['Frag grenade','Throw a grenade that bursts in a circle and staggers what it hits.'],
  ['Recon drone','A drone that shoots for you and marks hostiles so they take more damage.'],
  ['Orbital lance','Paint a line ahead. A beam from orbit strikes along it a moment later.']],
 bulwark:[
  ['Slug cannon, shield bash up close','Heavy slugs that splash onto hostiles beside the target. Up close it is a shield bash that staggers.'],
  ['Shoulder charge','Charge forward behind the shield. You take less damage and knock back what you hit.'],
  ['Bastion wall','Raise a wall in front of you that stops bolts.'],
  ['Seismic slam','Wind up, then slam a wide arc ahead that staggers everything in it.'],
  ['Siege mode','Plant your feet. You take less damage, move slowly, and the cannon fires on its own.']],
 wraith:[
  ['Blade chain, knives at range','A chain of cuts that lunges at the target; the last one cleaves and staggers. At range, throwing knives.'],
  ['Shadow step','A fast step through danger. Nothing can hit you while it lasts.'],
  ['Blink strike','Appear beside a hostile and strike. It holds charges that come back over time.'],
  ['Veil','Vanish from sight. Your next hit out of the veil strikes much harder.'],
  ['Thousand cuts','Dash from hostile to hostile, cutting each one.']],
 ember:[
  ['Cinder bolt, flamethrower up close','Bolts of fire at range. Held up close it is a flamethrower that sets hostiles alight until it overheats.'],
  ['Flame dash','Dash through danger and leave a burning trail behind you.'],
  ['Meteor','Call a meteor onto a spot. It lands after a moment and leaves the ground burning.'],
  ['Fire wall','Lay a line of fire ahead that burns and slows what crosses it.'],
  ['Supernova','A ring of fire spreads out from you and hits everything it reaches.']]
});
// The first word of a pilot's summary is the role ("Marksman."); the rest is in the moves below.
const role=p=>p.summary.split('.')[0];
function kit(p){
 const box=el('article','guide-kit'),head=el('div','guide-kit__head'),swatch=el('i'),moves=el('ol','guide-moves');
 swatch.style.setProperty('--a',p.swatch[0]);swatch.style.setProperty('--b',p.swatch[1]);swatch.style.setProperty('--c',p.swatch[2]);
 head.append(swatch,el('b','',p.name),el('span','',role(p)));
 (GROUND_MOVES[p.id]||[]).forEach(([name,use],slot)=>{
  const row=el('li');row.append(el('small','',SLOT_NAMES[slot]),el('b','',name),el('p','',use));moves.append(row);
 });
 box.append(head,moves);
 return box;
}
const tip=(n,text)=>{const row=el('p','guide-tip');row.append(el('b','',String(n)),text);return row;};
// What going down costs, for the pilot reading it.
const lossLine=facts=>facts.mode==='member'?'Going down costs unbanked shards and disables the hull. Repair it at the station or fly a free loaner.':
 'Guests can retry with their last ship. Sign in to keep banked progress.';

const TABS=[
 ['basics','Basics',()=>{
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
   el('h3','','Your first flight'),
   tip(1,'Fly, shoot, and pick up the blue shards enemies drop.'),
   tip(2,'With '+SHARD_GATE+' shards, hold Extract. Only what you extract with is banked.'),
   tip(3,'Beat a boss and a landing is offered: your pilot fights on the surface.'),
   tip(4,'A wormhole is a race. The better you finish, the more of the wave it clears.'),
   el('h3','','Good to know'),
   grid(
    card('The pages here','Flight, Ground, Race and Extract each show how that part plays. Factions, Co-op and Power-ups are the reference.',{art:'guide'}),
    card('Pause','A solo flight freezes when you pause or switch apps, a limited number of times. The pause menu shows how many are left. Co-op flights keep running.',{art:'pause'}),
    card('Ship power','Level, rarity and gear make power. Each boss you extract from installs one module: '+list([...MODULES])+'.',{art:'part'}),
    card('Your pilot','Four pilots, four kits. Change pilot from the hub at any time; the Ground page lists every move.',{art:'pad'})
   ),
   drop
  ];
 }],
 ['flight','Flight',()=>{
  const facts=hubFacts(),bosses=bossStages();
  const fly=touchPrimary?'Drag anywhere: your ship rides just above your finger. Hold Fire to shoot.':
   'Steer with the arrow keys, WASD or a drag. Hold Space, Fire or the mouse to shoot.';
  const cadence=facts.encounters?'A guardian holds every stage and a major boss every fourth stage.':
   'Bosses guard stages '+list(bosses)+' of each '+SECTOR_SIZE+'-stage sector.';
  return [
   diagram('flight','Your ship stays low on the screen. Move under an enemy to hit it, move away from red bolts, and fly over the blue shards.'),
   grid(
    card('Fly and fire',fly,{art:'blaster'}),
    card('Loot',"Collect the blue shards enemies drop. Dodge red bolts.",{art:'shards'}),
    card('Stage clock','You start with '+seconds(CLOCK.start)+' seconds. Clearing a stage adds '+seconds(CLOCK.quota)+' and tops the clock up to '+seconds(CLOCK.stage)+'. It never holds more than '+seconds(CLOCK.cap)+'.',{art:'clock'}),
    card('Bosses',cadence,{art:'objective'}),
    card('Threats','Scouts flank, shooters hold range, divers aim then commit. Interceptors fire twin shots; gunships park and fire spreads.',{art:'warning'}),
    card('Power-ups','Fly over a pickup to take it. Weapons replace the blaster; the rest stack on top. The Power-ups page names each one.',{art:'spread'})
   )
  ];
 }],
 ['ground','Ground',()=>[
  diagram('ground','A hostile marks the ground before it strikes. Dodge out of the mark, then answer. The fifth button is the ultimate: it fills as you deal and take damage.'),
  grid(
   card('Landing','Beat a boss and a landing is offered. Your pilot drops to the surface with their own kit.',{art:'pad'}),
   card('Dodge','Tap Dodge without steering to slip a marked boss attack, or steer to choose the direction.',{art:'dodge'}),
   card('Recharge','Your suit recharges when you clear the last wave before the planet boss.',{art:'heal'}),
   card('Caches','Look beyond the main route for a sealed cache.',{art:'cache'}),
   card('Board to bank','Collect the boss shard and board your ship to secure your parts.',{art:'cargo'}),
   card('Upgrades','At the station, parts and shards upgrade your suit, strike rifle, pulse and ship blaster.',{art:'part'})
  ),
  el('h3','','The four pilots'),
  el('p','','Every pilot has the same five buttons and their own five moves. Change pilot from the hub at any time.'),
  (()=>{const box=el('div','guide-kits');box.append(...PILOTS.map(kit));return box;})()
 ]],
 ['race','Race',()=>{
  const best=SKIP[1],step=SKIP[1]-SKIP[2],last=SKIP.length-1;
  return [
   diagram('race','Follow a rival closely to ride its slipstream, keep a clean line to build flow, and be boosting when you reach a jump-well.'),
   grid(
    card('Enter or pass','A wormhole falls down the screen over '+seconds(GATE_DURATION)+' seconds. Fly through its bright centre to race, or past it to keep fighting.',{art:'warp'}),
    card('Drive','Hold Gas and steer. Double tap Gas to boost. Dodge meteors, pulsar beams and gravity wells.',{art:'boost'}),
    card('Jump-wells','A gap across the whole track. The deck before it is a charging strip that refills your boost: be boosting at the lip and you fly over. Anything slower falls in and is set down past the gap, at rest.',{art:'well'}),
    card('Slipstream','Sit close behind a rival, on its line, and your boost fills while you stay there.',{art:'co-op'}),
    card('Flow','Drive without a hit or a wall scrape and your top speed climbs. One touch and it starts again.',{art:'trophy'}),
    card('Why race',placed(1)+' place clears '+best+'% of the wave. Each place lower clears '+step+' points less, down to '+SKIP[last]+'% for '+placed(last)+'.',{art:'objective'}),
    card('Black holes','Steer away from the centre: the closer you are, the faster time runs out. The event horizon destroys even a shielded ship.',{art:'warning'})
   ),
   el('h3','','The five items'),
   el('p','','Fly through a pod to take the item it shows, then tap Fire to use it.'),
   grid(
    card('Hyperdrive','Amber. A burst of speed.',{art:'boost',tone:'#ffbd56'}),
    card('Aegis','Cyan. Shields and repairs your ship; a fall into a jump-well costs less while it runs.',{art:'shield',tone:'#60fff4'}),
    card('EMP','Pink. Slows nearby rivals.',{art:'emp',tone:'#ff68cf'}),
    card('Seeker','Orange. A shot that chases the rival ahead of you and spins it.',{art:'missiles',tone:'#ff8a5c'}),
    card('Mine','Green. Left on the track behind you. It arms, then spins the racer that touches it.',{art:'warning',tone:'#c8ff62'}),
    card('The final stretch','No seeker, mine or EMP strikes a racer just before the finish.',{art:'trophy'})
   )
  ];
 }],
 ['extract','Extract',()=>{
  const facts=hubFacts();
  return [
   diagram('extract','Left: with enough shards, hold Extract and leave with everything you carry. Right: go down first and the shards you had not banked are lost.'),
   grid(
    card('Extract','With '+SHARD_GATE+' shards, hold Extract during a wave or after a boss. Survive the '+seconds(EXTRACT_TICKS)+'-second warp to bank the haul.',{art:'warp'}),
    card('What banking keeps','Shards, parts and the boss crystals you carry are yours once you extract or board with them.',{art:'cargo'}),
    card('Stay or go','Extracting ends the flight with what you carry. Staying on risks every shard you have not banked.',{art:'clock'}),
    card('If you go down',lossLine(facts),{art:'hull'}),
    card('Out of time','When the stage clock runs out the flight ends as a loss. Clear stages to add time.',{art:'warning'}),
    card('Boss caches','Each boss victory grants one reward: Aegis for a spell of immunity, or Warp to extract at once, even below '+SHARD_GATE+' shards.',{art:'cache'}),
    card('With a wingmate','When both pilots are ready, extraction starts in '+AUTO_EXTRACT_SECONDS+' seconds unless you choose Stay solo.',{art:'co-op'})
   )
  ];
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
   card('Boss caches','Each boss victory grants one reward: Aegis for a spell of immunity, or Warp to extract at once, even below '+SHARD_GATE+' shards.',{art:'cache'})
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
