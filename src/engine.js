// Abyss entry point: the Start button launches a flight. Rules live in
// abyss-simulation.js, the flight loop in flight.js.
import {authorityPreviewAllowed} from './authority-client.js';
import {getSelectedShip} from './shipSelector.js';
import {loadShipImage} from './ship-image.js';
import {startFlight,flightActive} from './flight.js';
import * as audio from './audio.js';
import {updateBackground} from './levels.js';

const startButton=document.getElementById('startButton');
const status=()=>document.getElementById('ship-account-status');
let starting=false;
startButton.addEventListener('click',async()=>{
 if(startButton.disabled||starting||flightActive())return;
 audio.prepareSoundEffects();
 starting=true;startButton.disabled=true;const label=startButton.textContent;startButton.textContent='Launching…';
 try{
  let practice=null;
  if(authorityPreviewAllowed()){
   try{await startFlight({verified:true});return;}
   catch(error){
    if(error?.code!=='rules'){status().textContent='Verified flight unavailable. Retry.';return;}
    // Server and game are on different rules for a moment: fly unrewarded rather than not at all.
    practice='The flight server is updating. This is a practice flight: no SP.';
   }
  }
  const ship=getSelectedShip();
  if(!ship){document.getElementById('result').textContent='Confirm a ship first.';return;}
  // Decode the hull first so a missing image never strands a flight.
  await loadShipImage(new Image(),ship.image);
  if(document.hidden)return;
  await startFlight({verified:false,ship,practice});
 }catch(error){
  console.error('Abyss startup failed',error);
  document.body.classList.remove('playing');
  document.getElementById('startScreen').style.display='flex';
  status().textContent='Could not start. Tap Start Game to retry.';
 }finally{starting=false;startButton.disabled=false;startButton.textContent=label==='Launching…'?'Start Game':label;}
});
updateBackground(1);
