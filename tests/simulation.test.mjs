import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation,stepSimulation,publicState,parseInput,rewardPoints,CLOCK,NEUTRAL_INPUT,TICK_HZ,WIDTH,HEIGHT,EXTRACT_TICKS,EXTRACT_UNLOCK,BOSS_BONUS,DURATIONS,STAGES,BOSSES,SECTOR_SIZE,stageAt} from '../src/abyss-simulation.js';
const tick=(s,input=NEUTRAL_INPUT)=>stepSimulation(s,input);
const at=(s,kind)=>({kind,x:s.player.x,y:s.player.y,width:44,height:44,vy:0,id:9999});
const quiet=s=>{s.nextSpawn=1e9;s.nextDrop=1e9;s.nextTime=1e9;return s;};
test('equal seeds and inputs give identical flights and no RNG leaks',()=>{
 const a=createSimulation(42),b=createSimulation(42);
 for(let i=0;i<5000;i++){const input={dx:i%300<150?1:-1,dy:0,fire:i%3!==0};tick(a,input);tick(b,input);}
 assert.deepEqual(a,b);assert.ok(a.kills>0);
 const view=publicState(a);for(const key of ['rng','nextSpawn','nextDrop','nextTime'])assert.equal(key in view,false);
 view.player.hp=999;assert.notEqual(a.player.hp,999);
});
test('inputs accept only steering, fire and extract',()=>{
 assert.deepEqual(parseInput({dx:0,dy:0,fire:true,extract:true}),{dx:0,dy:0,fire:true,extract:true});
 assert.deepEqual(parseInput({dx:1,dy:0,fire:false,extract:false}),{dx:1,dy:0,fire:false});
 for(const bad of [{dx:0,dy:0,fire:true,score:1},{dx:0,dy:0,fire:true,extract:1},{dx:2,dy:0,fire:true},{dx:0,dy:0,fire:true,loot:5},{dx:0,dy:0,fire:'yes'},{dx:0,dy:0,fire:false,target:{x:WIDTH+1,y:5}}])assert.equal(parseInput(bad),null);
 assert.ok(parseInput({dx:0,dy:0,fire:true,target:{x:10,y:HEIGHT},extract:true}));
});
test('extraction unlocks after five seconds, takes three, and keeps loot',()=>{
 const s=quiet(createSimulation(5));
 tick(s,{dx:0,dy:0,fire:false,extract:true});assert.equal(s.extract,null);
 while(s.tick<EXTRACT_UNLOCK)tick(s);
 s.loot=20;s.score=40;
 tick(s,{dx:0,dy:0,fire:false,extract:true});assert.equal(s.extract,s.tick);
 for(let i=0;i<EXTRACT_TICKS-1;i++)tick(s);assert.equal(s.status,'active');
 tick(s);assert.equal(s.status,'extracted');assert.equal(rewardPoints(s),60);
 const view=publicState(s);assert.equal(view.status,'extracted');
});
test('death loses unextracted shards but keeps score; timeout keeps both',()=>{
 const d=quiet(createSimulation(6));d.loot=30;d.score=50;d.player.hp=1;d.enemyBullets=[{x:d.player.x+5,y:d.player.y+5,width:10,height:18,vx:0,vy:0,id:1}];tick(d);
 assert.equal(d.status,'death');assert.equal(d.lootLost,30);assert.equal(rewardPoints(d),50);
 const t=quiet(createSimulation(7));t.loot=12;t.score=8;t.remaining=1;tick(t);assert.equal(t.status,'timeout');assert.equal(rewardPoints(t),20);
});
test('kills drop shards worth the stage number and pickup collects them',()=>{
 const s=quiet(createSimulation(8));s.stage=3;s.score=200;
 s.enemies=[{asset:'enemyBlack3.png',baseHp:4,hp:1,role:'shooter',x:300,y:300,width:40,height:40,vx:0,vy:0,rogue:false,phase:0,lastShot:0,born:0,id:50}];
 s.bullets=[{x:315,y:320,width:10,height:22,vx:0,vy:0,id:51}];tick(s);
 assert.equal(s.kills,1);assert.equal(s.shards.length,2);assert.ok(s.shards.every(c=>c.value===3));
 for(const c of s.shards){c.x=s.player.x+20;c.y=s.player.y+20;}
 tick(s);assert.equal(s.loot,6);assert.equal(s.shards.length,0);
});
test('weapons level up, spread fans out and laser pierces a column',()=>{
 const s=quiet(createSimulation(9));
 s.powerups=[at(s,'spread')];tick(s);assert.equal(s.weapon.kind,'spread');assert.equal(s.weapon.level,1);
 s.powerups=[at(s,'spread')];tick(s);assert.equal(s.weapon.level,2);
 s.nextFire=0;s.bullets=[];const ammo=s.ammo;tick(s,{dx:0,dy:0,fire:true});assert.equal(s.bullets.length,5);assert.equal(s.ammo,ammo-3);
 assert.ok(s.bullets[0].vx<0&&s.bullets[4].vx>0);
 const l=quiet(createSimulation(10));l.powerups=[at(l,'laser')];tick(l);assert.equal(l.weapon.kind,'laser');
 const cx=l.player.x+l.player.width/2;
 l.enemies=[0,1,2].map(i=>({asset:'meteorBrown_small2.png',baseHp:2,hp:1,x:cx-15,y:200+i*150,width:30,height:30,vx:0,vy:0,role:'rock',rogue:false,phase:0,lastShot:0,born:0,id:100+i}));
 l.nextBeamHit=0;tick(l,{dx:0,dy:0,fire:true});assert.ok(l.beam);assert.equal(l.enemies.length,0);assert.equal(l.kills,3);
 l.weapon.until=l.tick;tick(l);assert.equal(l.weapon.kind,'blaster');
});
test('homing missiles seek targets without ammo, nova clears the screen',()=>{
 const s=quiet(createSimulation(11));s.powerups=[at(s,'missiles')];tick(s);assert.ok(s.buffs.missiles>s.tick);
 s.enemies=[{asset:'meteorBrown_big2.png',baseHp:4,hp:3,x:80,y:300,width:60,height:60,vx:0,vy:0,role:'rock',rogue:false,phase:0,lastShot:0,born:0,id:200}];
 const ammo=s.ammo;tick(s,{dx:0,dy:0,fire:true});assert.equal(s.missiles.length,1);
 s.nextFire=1e9;for(let i=0;i<120&&s.enemies.some(e=>e.id===200);i++)tick(s,{dx:0,dy:0,fire:false});
 assert.equal(s.enemies.some(e=>e.id===200),false);assert.ok(s.ammo>=ammo-1);
 const n=quiet(createSimulation(12));n.enemyBullets=[{x:10,y:10,width:10,height:18,vx:0,vy:0,id:1}];
 n.enemies=[{asset:'meteorGrey_med2.png',baseHp:3,hp:3,x:400,y:300,width:40,height:40,vx:0,vy:0,role:'rock',rogue:false,phase:0,lastShot:0,born:0,id:300}];
 n.powerups=[at(n,'nova')];tick(n);assert.equal(n.enemyBullets.length,0);assert.equal(n.enemies.length,0);assert.equal(n.novaSeq,1);
});
test('shield absorbs two hits, armor patches repair and time adds seconds',()=>{
 const s=quiet(createSimulation(13,'blue'));s.powerups=[at(s,'shield')];tick(s);assert.equal(s.shieldHits,2);
 const hit=()=>{s.enemyBullets=[{x:s.player.x+5,y:s.player.y+5,width:10,height:18,vx:0,vy:0,id:s.tick}];tick(s);};
 const hp=s.player.hp;for(let i=0;i<2;i++){hit();for(let j=0;j<12;j++)tick(s);}
 assert.equal(s.player.hp,hp);assert.equal(s.shieldHits,0);
 hit();assert.equal(s.player.hp,hp-1);hit();assert.equal(s.player.hp,hp-1);
 s.powerups=[at(s,'repair')];tick(s);assert.equal(s.player.hp,s.player.maxHP);
 const remain=s.remaining;s.powerups=[at(s,'time')];tick(s);assert.equal(s.remaining,remain-1+CLOCK.core);assert.equal(CLOCK.core,12*TICK_HZ);
 const m=quiet(createSimulation(14));m.powerups=[at(m,'magnet')];tick(m);assert.equal(m.buffs.magnet,m.tick+DURATIONS.magnet);
 m.shards=[{x:20,y:20,width:24,height:24,vx:0,vy:0,value:1,id:1}];for(let i=0;i<140;i++)tick(m);assert.equal(m.loot,1);
});
test('fourteen stages: quotas clear ordinary stages, five bosses gate the campaign',()=>{
 const s=quiet(createSimulation(15,'blue',1,12,4));
 const killBoss=()=>{for(let i=0;i<200&&!s.boss?.entered;i++)tick(s);s.boss.hp=1;s.bullets=[{x:s.boss.x+20,y:s.boss.y+40,width:10,height:22,vx:0,vy:0,damage:1,pierce:0,id:9}];tick(s);};
 for(let stage=1;stage<4;stage++){s.score=s.stageStart+STAGES[stage].quota;tick(s);assert.equal(s.stage,stage+1);}
 tick(s);assert.equal(s.boss.kind,'warden');assert.equal(publicState(s).boss.phase,1);
 const time=s.remaining;killBoss();assert.equal(s.stage,5);assert.equal(s.boss,null);assert.equal(s.status,'active');assert.ok(s.remaining>time+10*TICK_HZ);assert.ok(s.shards.length>8);assert.equal(s.powerups.length,2);
 for(let stage=5;stage<7;stage++){s.score=s.stageStart+STAGES[stage].quota;tick(s);assert.equal(s.stage,stage+1);}
 tick(s);assert.equal(s.boss.kind,'carrier');for(let i=0;i<260;i++)tick(s);assert.ok(s.enemies.some(e=>e.role==='drone'));
 killBoss();assert.equal(s.stage,8);
 for(let stage=8;stage<10;stage++){s.score=s.stageStart+STAGES[stage].quota;tick(s);assert.equal(s.stage,stage+1);}
 tick(s);assert.equal(s.boss.kind,'dreadnought');assert.equal(s.boss.maxHP,BOSSES.dreadnought.hp);
 s.boss.hp=150;tick(s);assert.equal(publicState(s).boss.phase,2);
 killBoss();
 for(const kind of ['prism','eclipse']){
  s.score=s.stageStart+STAGES[s.stage].quota;tick(s);tick(s);
  assert.equal(s.boss.kind,kind);
  s.shards=[];s.loot=4;killBoss();
 }
 assert.equal(s.stage,SECTOR_SIZE+1);assert.equal(s.status,'active');assert.equal(s.loot,4+BOSS_BONUS);assert.equal(s.bossesDown,5);
 const score=s.score;tick(s);assert.equal(s.score,score);
});
test('plasma orbs pierce and enemy ships behave by role',()=>{
 const s=quiet(createSimulation(18));s.powerups=[at(s,'plasma')];tick(s);s.powerups=[at(s,'plasma')];tick(s);assert.equal(s.weapon.level,2);
 const cx=s.player.x+s.player.width/2;
 s.enemies=[0,1,2].map(i=>({asset:'meteorGrey_med2.png',baseHp:3,hp:3,role:'rock',x:cx-20,y:700-i*120,width:40,height:40,vx:0,vy:0,rogue:false,phase:0,lastShot:0,born:0,id:400+i}));
 s.nextFire=0;tick(s,{dx:0,dy:0,fire:true});for(let i=0;i<60;i++)tick(s);
 assert.equal(s.enemies.length,0,'level 2 plasma pierces two rocks and destroys the third');
 const d=quiet(createSimulation(19));d.stage=5;d.stageStart=d.score;
 d.enemies=[{asset:'enemyRed1.png',baseHp:3,hp:3,role:'diver',x:40,y:200,width:60,height:60,vx:0,vy:2.4,rogue:false,phase:0,lastShot:0,born:0,id:500}];
 for(let i=0;i<20;i++)tick(d);assert.ok(d.enemies[0].vy<1,'dive has a warning');for(let i=0;i<25;i++)tick(d);assert.ok(d.enemies[0].vx>0&&d.enemies[0].vy>2.4,'divers swoop at the pilot');
 const g=quiet(createSimulation(20));g.stage=6;g.stageStart=g.score;
 g.enemies=[{asset:'enemyBlue4.png',baseHp:9,hp:9,role:'gunship',x:300,y:240,width:100,height:100,vx:0,vy:1.6,holdY:250,hold:0,rogue:false,phase:0,lastShot:0,born:0,id:600}];
 for(let i=0;i<110;i++)tick(g);assert.equal(g.enemies[0].vy,0);assert.ok(g.enemyBullets.length>=3,'gunships hover and fire a spread');
});
test('ammo empties to the blaster, rarity sets loadout, gravity burns at the core',()=>{
 const s=quiet(createSimulation(16,'red'));assert.deepEqual([s.player.hp,s.ammo],[12,300]);
 s.weapon={kind:'spread',level:3,until:1e9};s.ammo=2;tick(s,{dx:0,dy:0,fire:true});assert.equal(s.ammo,1);
 const g=quiet(createSimulation(17));g.stage=3;g.score=200;g.stageStart=200;g.player.x=WIDTH/2-42;g.player.y=HEIGHT/2-42;g.player.hp=1;g.player.burnSince=0;g.tick=60;tick(g);assert.equal(g.status,'death');
 assert.throws(()=>createSimulation(1,'gold'));
});
test('low ammo calls in a reachable cell, empty magazines recover while moving',()=>{
 const s=quiet(createSimulation(80));
 s.ammo=0;tick(s);
 assert.equal(s.powerups[0].kind,'ammo');
 for(let i=0;i<60;i++)tick(s);
 assert.ok(s.ammo>=275);
 const t=quiet(createSimulation(81));t.ammo=0;
 for(let i=0;i<60;i++){tick(t);t.powerups=[];}
 assert.equal(t.ammo,12);
});

test('normal extraction requires 20 shards but a warp bypasses the time and cargo gates',()=>{
 const s=quiet(createSimulation(1));s.tick=EXTRACT_UNLOCK;s.loot=19;s.warp=1;
 tick(s,{...NEUTRAL_INPUT,extract:true});
 assert.equal(publicState(s).extractReady,false);
 assert.equal(s.extract,null);assert.equal(s.warp,1);
 s.tick=1;assert.equal(publicState(s).extractReady,false);
 tick(s,{...NEUTRAL_INPUT,use:'warp'});
 assert.equal(s.warp,0);assert.equal(s.status,'extracted');
});
test('a stored immunity charge absorbs hits for eight seconds only',()=>{
 const s=quiet(createSimulation(1));s.immune=1;
 const hit=()=>s.enemyBullets.push({x:s.player.x,y:s.player.y,width:10,height:10,vx:0,vy:0});
 hit();tick(s,{...NEUTRAL_INPUT,use:'immune'});
 assert.equal(s.immune,0);assert.equal(s.player.hp,20);
 assert.equal(publicState(s).immuneSeconds,8);
 s.tick=s.invincible;hit();tick(s);assert.equal(s.player.hp,19);
 assert.equal(parseInput({...NEUTRAL_INPUT,use:'bonus'}),null);
});
test('boss randomness grants exactly one reward, all three are reachable',()=>{
 const outcomes=new Set();
 for(let i=1;i<=80;i++){
  const s=quiet(createSimulation(i*77777,'blue',4,3));tick(s);
  s.boss.hp=1;s.boss.y=145;s.boss.entered=true;
  s.bullets=[{x:s.boss.x+50,y:160,width:10,height:10,vx:0,vy:0,damage:1}];tick(s);
  outcomes.add(s.clear.prize);
  assert.equal(s.immune+s.warp+s.bonus/75,1);
  assert.equal(rewardPoints({...s,status:'death'}),s.score+s.bonus);
 }
 assert.deepEqual(outcomes,new Set(['immune','warp','bonus']));
});
test('later sectors scale without a stage or ship ceiling',()=>{
 let quota=0;
 for(let n=1;n<=140;n++){
  const st=stageAt(n);
  if(!st.boss){assert.ok(st.quota>quota);quota=st.quota;}
  const s=createSimulation(86,'orange',n,55);tick(s);
  assert.equal(publicState(s).stage,n);
 }
 const s=quiet(createSimulation(18,'purple',1,35));s.ammo=70;s.tick=59;tick(s);assert.equal(s.ammo,73);
});
test('Eclipse rewards equipment under identical steering and seeds',()=>{
 function clears(color,level,gear){
  let wins=0;
  for(let seed=1;seed<=6;seed++){
   const s=createSimulation(seed,color,14,level,gear);
   let input;
   while(s.status==='active'&&s.stage===14&&s.tick<11000){
    if(s.tick%6===0){
     const e=s.boss||s.enemies.filter(e=>e.y<s.player.y).sort((a,b)=>b.y-a.y)[0];
     input={dx:0,dy:0,fire:true};
     if(e)input.target={x:Math.max(0,Math.min(WIDTH,e.x+e.width/2+(e.dx||0)*25)),y:1120};
    }
    tick(s,input);
   }
   assert.ok(Number.isInteger(rewardPoints(s)));
   if(s.stage>14)wins++;
  }
  return wins;
 }
 assert.equal(clears('red',1,0),0);
 assert.ok(clears('blue',10,4)>clears('blue',10,0));
 assert.ok(clears('red',18,4)>0);
});
test('meteor durability scales and stage three pulls harder with a 48 tick burn',async()=>{
 const {meteorHP}=await import('../src/abyss-simulation.js');
 assert.deepEqual([1,3,7,14].map(n=>meteorHP(n,4)),[4,6,8,11]);
 const s=quiet(createSimulation(12,'blue',3));
 s.player.x=WIDTH/2-42+100;s.player.y=HEIGHT/2-42;
 tick(s);
 assert.ok(s.player.vx<-.04);
 for(let i=0;i<47;i++)tick(s);
 assert.equal(s.player.hp,s.player.maxHP);
 tick(s);
 assert.equal(s.player.hp,s.player.maxHP-1);
});
test('moving gravity passes through the arena, exits and lasts longer on later stages',async()=>{
 const {gravityCore}=await import('../src/abyss-simulation.js');
 const s=quiet(createSimulation(42,'blue',8));
 function atTime(t){s.tick=t*TICK_HZ;return gravityCore(s);}
 // The cycle opens with six quiet seconds, then the core enters from off screen.
 assert.equal(atTime(0),null);assert.equal(atTime(5.9),null);
 assert.ok(atTime(6).x<0);assert.ok(atTime(8).x>0);
 assert.notEqual(atTime(7).y,atTime(9).y);
 assert.equal(atTime(12),null);s.stage=14;assert.ok(atTime(12));assert.equal(atTime(14),null);
 const pilot=quiet(createSimulation(43,'red',3)),before=pilot.player.y;
 const target={x:pilot.player.x+42,y:pilot.player.y+42};
 for(let i=0;i<60;i++)tick(pilot,{...NEUTRAL_INPUT,target});
 assert.ok(pilot.player.y<before-70,'stationary touch cannot pin the ship against gravity');
});
test('time gives no healing and two patches cannot be chained for rapid healing',()=>{
 const s=quiet(createSimulation(43,'blue'));s.player.hp=5;
 for(const kind of ['time','repair','repair']){s.powerups=[at(s,kind)];tick(s);}
 assert.equal(s.player.hp,7);
});
