// Local stand-in for the Onda flight and profile APIs, for browser checks only.
// Serves dist-guest and runs flights with the shared rules file in this process.
// Not a security model: no sessions, no limits, one pilot.
//   node tools/mock-api.mjs [port]
// Knobs (GET, any time): /mock/config?stage=4&coop=1&peer=0&shards=45&warps=1&level=3
//   &holds=3 (pauses per flight, as the server gives them) &holdMs=4000 &outage=4000
//   /mock/kill (current flight dies), /mock/buff (wingmate gets shield, aegis and magnet)
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {join,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createSimulation,stepSimulation,stepWing,continueAlone,publicState,parseInput,NEUTRAL_INPUT,TICK_HZ,RULES_VERSION,DURATIONS} from '../src/abyss-simulation.js';

const root=join(dirname(fileURLToPath(import.meta.url)),'..','dist-guest');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp4':'video/mp4','.gif':'image/gif','.webmanifest':'application/manifest+json'};
const config={stage:1,coop:false,peer:true,shards:45,warps:1,level:3,peerAccepts:true};
// Faction stand-in (?factions=1&faction=concord&vault=4&damage=3). Mirrors the Onda answers closely
// enough to draw the hangar; the real rules are in Ondapulse- server/abyss-faction.js.
const cost=l=>100+50*(l-1)+10*(l-1)**2;
function standing(id,name,total){
 let level=1,floor=0;while(floor+cost(level)<=total){floor+=cost(level);level++;}
 const type=Math.floor(level/5);
 return {id,name,rules:1,total,level,levelInto:total-floor,levelNeed:cost(level),type,nextType:type+1,nextTypeLevel:(type+1)*5};
}
const sides=[{id:'concord',name:'The Concord',creed:'Survival through shared stewardship. What the Abyss yields belongs to everyone who crosses it.'},
 {id:'dominion',name:'The Dominion',creed:'Survival through strength and command. The Abyss answers to those who can hold it.'}];
const war={concord:1340,dominion:915};
function board(){
 const standings=sides.map(f=>standing(f.id,f.name,war[f.id])).sort((a,b)=>b.total-a.total).map((r,i,all)=>({...r,rank:i&&all[i-1].total===r.total?all[i-1].rank??1:i+1}));
 return {rules:1,factions:sides,standings,pilots:[{rank:1,pilot:'Tyrone Rose',faction:'concord',value:610,crystals:31},{rank:2,pilot:'Test Pilot',faction:'dominion',value:480,crystals:22},{rank:3,pilot:'Digital Mike',faction:'concord',value:320,crystals:14}]};
}
const ship={shipNum:2,color:'blue'},peerShip={shipNum:3,color:'orange'};
let run=null,peer=null,match=null,profile=null;
const seed=()=>1+Math.floor(Math.random()*0xfffffff0);
function resetProfile(){
 const side=sides.find(f=>f.id===config.faction);
 profile={shards:config.shards,warps:config.warps,damage:Number(config.damage)||0,repairs:0,
  faction:side?{...side,joinedAt:1,contributed:Number(config.gave)||0}:null,
  vault:{lines:config.vault?2:0,crystals:Number(config.vault)||0,fxp:(Number(config.vault)||0)*8}};
}
resetProfile();

function view(r){return {runId:r.runId,sequence:r.sequence,...publicState(r.sim),ship:r.ship,loaner:false};}
function wingView(r,p){
 const state=view(r);state.coop=true;
 if(p?.sim.status==='active'){
  const v=publicState(p.sim);
  // Today's server sends only these fields for the wingmate.
  state.wing={ship:p.ship,player:v.player,bullets:v.bullets,missiles:v.missiles,beam:v.beam,extract:v.extract};
  // With ?fullwing=1 also send what a buffed ally needs (proposed server change).
  if(config.fullwing)Object.assign(state.wing,{buffs:v.buffs,shieldHits:v.shieldHits,immuneSeconds:v.immuneSeconds,weapon:v.weapon});
 }
 return state;
}
function begin(stage,s=ship){
 return {runId:randomUUID(),ship:s,startedAt:Date.now(),lastAt:Date.now(),sequence:0,input:{...NEUTRAL_INPUT},sim:createSimulation(seed(),s.color,stage,config.level,0)};
}
function advance(r,input,sequence){
 let goal=Math.floor((Date.now()-r.startedAt)*TICK_HZ/1000);
 // A long gap (intro, a paused tab) resumes instead of fast-forwarding.
 if(goal-r.sim.tick>30){r.startedAt+=(goal-r.sim.tick-6)*1000/TICK_HZ;if(r.coop&&peer)peer.startedAt=r.startedAt;goal=r.sim.tick+6;}
 if(r.coop&&peer){
  peer.input={dx:Math.round(Math.sin(Date.now()/700)),dy:0,fire:true};
  while(r.sim.status==='active'&&r.sim.tick<goal){
   if(peer.sim.status==='active')stepWing(r.sim,peer.sim,r.input,peer.input);
   else{continueAlone(r.sim);stepSimulation(r.sim,r.input);}
  }
 }else while(r.sim.status==='active'&&r.sim.tick<goal)stepSimulation(r.sim,r.input);
 r.input=parseInput(input)||{...NEUTRAL_INPUT};r.sequence=sequence;r.lastAt=Date.now();
}
const json=(res,code,body)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
async function body(req){let t='';for await(const c of req)t+=c;try{return JSON.parse(t||'{}');}catch{return {};}}

// Pauses, as the server gives them (?holds=3): a hold freezes the run for holdMs, a stall
// may come back inside 20 s, and a late input is refused until the page resumes.
// ?outage=4000 answers 503 to everything for that long, once, from the next input.
const HOLD_MS=()=>Number(config.holdMs)||90000;
function anchor(r,now){r.startedAt=now-Math.ceil(r.sim.tick*1000/TICK_HZ);r.lastAt=now;r.input={...NEUTRAL_INPUT};}
function authority(a){
 const now=Date.now();
 if(config.outage&&a.action==='input'&&!config.downUntil){config.downUntil=now+Number(config.outage);config.outage=0;}
 if(config.downUntil){if(now<config.downUntil)return [503,{error:'Flight server unavailable'}];config.downUntil=0;}
 if(a.action==='start'){run=begin(config.stage);if(Number.isInteger(config.holds))run.holds=config.holds;match=null;peer=null;return [200,{...view(run),...(run.holds!==undefined?{holds:run.holds}:{})}];}
 if(!run||a.runId!==run.runId)return [404,{error:'No run'}];
 if(a.action==='abandon'){if(run.sim.status==='active')run.sim.status='abandoned';return [200,view(run)];}
 if(a.action==='hold'||a.action==='resume'){
  if(run.holds===undefined||run.coop)return [400,{error:'Invalid input'}];
  if(run.sim.status!=='active')return [200,view(run)];
  if(a.action==='hold'){
   if(!run.hold){if(run.holds<1)return [409,{error:'No pauses left'}];run.holds--;run.hold={at:now};}
   return [200,{...view(run),hold:{left:run.holds,ms:Math.max(0,HOLD_MS()-(now-run.hold.at))}}];
  }
  if(run.hold){if(now-run.hold.at>HOLD_MS()){run.sim.status='abandoned';return [200,view(run)];}delete run.hold;}
  else if(now-run.lastAt>2000){if(run.holds<1||now-run.lastAt>20000){run.sim.status='abandoned';return [200,view(run)];}run.holds--;}
  else return [200,{...view(run),holds:run.holds}];
  anchor(run,now);
  return [200,{...view(run),holds:run.holds}];
 }
 if(a.action==='input'&&run.holds!==undefined&&!run.coop&&run.sim.status==='active'&&a.sequence===run.sequence+1&&now-run.lastAt>2000){
  if(run.hold?now-run.hold.at<=HOLD_MS():run.holds>0&&now-run.lastAt<=20000)return [409,{error:'Flight paused; resume first'}];
  run.sim.status='abandoned';return [200,view(run)];
 }
 if(a.action==='input'||a.action==='wing'){
  if(run.sim.status==='active'&&a.sequence===run.sequence+1)advance(run,a.input,a.sequence);
  return [200,run.coop?wingView(run,peer):view(run)];
 }
 if(a.action==='watch'){
  if(run.sim.status!=='death'||!peer||peer.sim.status!=='active')return [200,{phase:'closed'}];
  const goal=Math.floor((Date.now()-peer.startedAt)*TICK_HZ/1000);
  while(peer.sim.status==='active'&&peer.sim.tick<goal){continueAlone(peer.sim);stepSimulation(peer.sim,{dx:Math.round(Math.sin(Date.now()/700)),dy:0,fire:true});}
  const state=wingView(peer,null);delete state.runId;delete state.sequence;
  return [200,{phase:'watch',state}];
 }
 // Matchmaking
 if(!config.coop)return [200,{phase:'search'}];
 if(a.action==='leave'){match=null;return [200,{phase:'closed'}];}
 const peerCard=config.peer?{peer:{name:'Nova',level:7,shipLevel:3,ship:peerShip}}:{};
 if(a.action==='queue'){
  if(!match){match={polls:0,ticket:randomUUID(),accepted:false};return [200,{phase:'search'}];}
  if(++match.polls<2&&!match.accepted)return [200,{phase:'search'}];
  return [200,{phase:match.accepted?(config.peerAccepts?'extract':'accepted'):'offer',ticket:match.ticket,stage:run.sim.stage,...peerCard}];
 }
 if(a.action==='accept'){if(match)match.accepted=true;return [200,{phase:config.peerAccepts?'extract':'accepted',ticket:match?.ticket,stage:run.sim.stage,...peerCard}];}
 if(a.action==='ready'){
  if(run.sim.status!=='extracted')return [200,{phase:'closed'}];
  const stage=run.sim.stage;run=begin(stage);run.coop=true;peer=begin(stage,peerShip);peer.startedAt=run.startedAt;
  run.sim.player.x-=110;peer.sim.player.x+=110;
  return [200,{phase:'joined',state:wingView(run,peer)}];
 }
 return [400,{error:'Unknown action'}];
}
function profileView(){
 return {signedIn:true,rewardsEnabled:true,rerollsEnabled:false,rulesVersion:RULES_VERSION,displayName:'Test Pilot',pointsBalance:1200,
  shards:profile.shards,...(config.nowarps?{}:{warps:profile.warps,warpPrice:30}),ship,
  ...(config.factions?{faction:profile.faction,factions:board(),vault:profile.vault}:{}),
ownedShips:[{...ship,progress:{level:config.level,xp:2000,next:3000,gear:0,stage:config.stage,saved:false,disabled:false,damage:profile.damage,repairs:profile.repairs,cost:profile.damage?Math.ceil((3+profile.damage*1.4)*2.42*(1+.12*profile.repairs)):0}}]};
}
createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x'),path=url.pathname;
 if(path==='/mock/config'){
  for(const [k,v] of url.searchParams)config[k]=/^\d+$/.test(v)?Number(v):v==='true'?true:v==='false'?false:v;
  for(const k of ['coop','peer','peerAccepts','fullwing','nowarps','signedOut','factions'])if(url.searchParams.has(k))config[k]=['1','true'].includes(url.searchParams.get(k));
  resetProfile();return json(res,200,config);
 }
 if(path==='/mock/tick')return json(res,200,run?run.sim.tick:-1);
 if(path==='/mock/kill'){if(run)run.sim.status='death';return json(res,200,{ok:true});}
 if(path==='/mock/buff'){
  const target=peer?.sim;if(target){target.buffs.shield=target.tick+DURATIONS.shield;target.shieldHits=3;target.invincible=target.tick+8*60;target.buffs.magnet=target.tick+DURATIONS.magnet;target.buffs.overdrive=target.tick+DURATIONS.overdrive;}
  if(run?.sim){run.sim.loot=Math.max(run.sim.loot,25);}
  return json(res,200,{ok:Boolean(target)});
 }
 if(path==='/mock/loot'){if(run){run.sim.loot=Math.max(run.sim.loot,25);}return json(res,200,{ok:true});}
 if(path==='/api/sheet/profile'){
  if(config.signedOut)return json(res,200,{signedIn:false});
  if(req.method==='POST'){
   const a=await body(req);
   if(a.action==='warp'){
    if(profile.warps>=3)return json(res,409,{error:'Warp bay full · 3/3'});
    if(profile.shards<30)return json(res,409,{error:'Not enough shards'});
    profile.shards-=30;profile.warps++;return json(res,200,{shards:profile.shards,warps:profile.warps});
    }
    if(a.action==='repair'){
     const price=Math.ceil((3+profile.damage*1.4)*2.42*(1+.12*profile.repairs));
     if(!profile.damage||profile.shards<price)return json(res,409,{error:'Check the selected hull and shard balance.'});
     profile.shards-=price;profile.damage=0;profile.repairs++;return json(res,200,{repaired:true});
    }
    if(a.action==='joinFaction'){
     const side=sides.find(f=>f.id===a.faction);
     if(!side)return json(res,400,{error:'Choose The Concord or The Dominion.'});
     if(profile.faction&&profile.faction.id!==side.id)return json(res,409,{error:'You already fly for '+profile.faction.name+'.'});
     profile.faction??={...side,joinedAt:Date.now(),contributed:0};
     return json(res,200,{faction:profile.faction,vault:profile.vault});
    }
    if(a.action==='depositLoot'){
     if(!profile.faction)return json(res,409,{error:'Choose a faction before depositing boss loot.'});
     const {crystals,fxp}=profile.vault,before=standing(profile.faction.id,profile.faction.name,war[profile.faction.id]).level;
     war[profile.faction.id]+=fxp;profile.faction.contributed+=fxp;profile.vault={lines:0,crystals:0,fxp:0};
     const now=standing(profile.faction.id,profile.faction.name,war[profile.faction.id]);
     return json(res,200,{deposited:{crystals,fxp,levels:now.level-before,types:[]},faction:profile.faction,vault:profile.vault,standing:now,shards:profile.shards});
    }
   return json(res,400,{error:'Unsupported in mock'});
  }
  return json(res,200,profileView());
 }
 if(path==='/api/sheet/authority'&&req.method==='POST'){const [code,out]=authority(await body(req));return json(res,code,out);}
 if(path.startsWith('/api/'))return json(res,410,{});
 const file=join(root,path==='/'?'SheeTyGame.html':decodeURIComponent(path));
 try{
  if(!file.startsWith(root))throw Error();
  const info=await stat(file);if(!info.isFile())throw Error();
  res.writeHead(200,{'Content-Type':types[extname(file).toLowerCase()]||'application/octet-stream','Content-Length':info.size});
  res.end(await readFile(file));
 }catch{res.writeHead(404).end();}
}).listen(Number(process.argv[2]||4180),'127.0.0.1',function(){console.log('mock on http://127.0.0.1:'+this.address().port);});
