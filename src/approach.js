import {TICK_HZ} from './abyss-simulation.js';
// The route window comes from the flight authority. Count four visible seconds
// separately, since guest simulation can run slowly on constrained hardware.
export const LANDING_SECONDS=4, LANDING_MS=LANDING_SECONDS*1000;
export function approach(returnedStage=0){
 let stage=0,closed=returnedStage,deadline=0,pausedAt=null;
 const cancel=()=>{closed=stage;deadline=0;pausedAt=null;};
 function update(now,s,eligible,paused,visible=true){
  const e=s.encounter;
  if(!e||e.phase!=='choice'||s.extract||s.status!=='active'){
   if(stage)cancel();
   return null;
  }
  if(stage!==e.cleared){stage=e.cleared;deadline=0;pausedAt=null;}
  if(!eligible||s.coop||s.wing){cancel();return null;}
  if(closed===stage)return null;
  if(paused){
   if(deadline&&pausedAt===null)pausedAt=now;
   return null;
  }
  if(pausedAt!==null){deadline+=now-pausedAt;pausedAt=null;}
  // Never shorten a countdown after joining late or opening a live-flight menu.
  // Leave 750 ms to send the landing request before the next wave.
  const remaining=(e.until-s.tick)*1000/TICK_HZ;
  const required=deadline?Math.max(0,deadline-now):LANDING_MS;
  if(remaining<required+750){cancel();return null;}
  // Present T−04 first. A slow first draw must not consume the pilot's
  // cancellation time before the button is visible.
  if(!deadline&&!visible)return {stage,seconds:LANDING_SECONDS};
  if(!deadline)deadline=now+LANDING_MS;
  const seconds=Math.ceil((deadline-now)/1000);
  if(seconds<=0){cancel();return {stage,seconds:0};}
  return {stage,seconds};
 }
 return {cancel,update};
}
