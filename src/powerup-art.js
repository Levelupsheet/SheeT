// Sprite, name and colour for each pickup. Shared by the HUD, codex and renderers.
export const POWERUP_ART=Object.freeze({
 spread:'powerupBlue_bolt.png',laser:'powerupRed_bolt.png',plasma:'powerupRed_star.png',missiles:'powerupYellow_bolt.png',overdrive:'powerupGreen_bolt.png',
 shield:'powerupBlue_shield.png',magnet:'things_gold.png',nova:'powerupYellow_star.png',time:'powerupGreen_star.png',ammo:'pill_blue.png',repair:'pill_green.png'
});
export const POWERUP_INFO=Object.freeze({
 spread:{name:'Spread Shot',color:'#58d8ff',text:'Fans your shots wide. Stack it for five barrels and faster fire. Adds 100 ammo.'},
 laser:{name:'Pulse Laser',color:'#ff4a8a',text:'Hold fire for a piercing beam that cuts through every rock in its path. Stacks to level 3.'},
 plasma:{name:'Plasma Cannon',color:'#a6ff4a',text:'Heavy orbs that hit three times as hard and punch through enemies. Higher levels fire faster and pierce more.'},
 missiles:{name:'Seeker Missiles',color:'#ffd34a',text:'Homing rockets launch alongside your gun while you fire. Free of ammo. Stacks to level 3.'},
 overdrive:{name:'Overdrive',color:'#7dff9a',text:'Doubles your fire rate for 8 seconds.'},
 shield:{name:'Deflector',color:'#6ec8ff',text:'Absorbs the next two hits for 12 seconds.'},
 magnet:{name:'Tractor Magnet',color:'#ffc94a',text:'Pulls shards and pickups to your ship for 14 seconds.'},
 nova:{name:'Nova Charge',color:'#ffe27a',text:'Detonates on pickup: clears enemy fire and blasts everything on screen.'},
 time:{name:'Chrono Core',color:'#5dff8a',text:'+25 seconds. Up to three per stage.'},
 ammo:{name:'Ammo Cell',color:'#58b0ff',text:'Restores 55% of capacity, minimum 200 rounds.'},
 repair:{name:'Armor Patch',color:'#6fffae',text:'Repairs 10% armor, or 15% for SHEET. Minimum 2 armor. Cooldown 20 seconds.'}
});
// Shot colours per weapon and level: [hot core, glow].
export const WEAPON_COLORS=Object.freeze({
 blaster:[[0xffe9d6,0xff3b2e]],
 spread:[[0xe6fbff,0x3ad8ff],[0xdff0ff,0x3a8cff],[0xf2e6ff,0xa14aff]],
 laser:[[0xffe6f2,0xff3a9a],[0xffe0e0,0xff2a3a],[0xfff6d8,0xffb02a]],
 plasma:[[0xf0ffe0,0x8aff3a],[0xe0fff0,0x2aff9a],[0xe0fffd,0x2ae8d8]]
});
export function weaponColor(kind,level=1){const set=WEAPON_COLORS[kind]||WEAPON_COLORS.blaster;return set[Math.max(0,Math.min(set.length-1,level-1))];}
export const hex=n=>'#'+n.toString(16).padStart(6,'0');
