import {recoverRace} from './wormhole.js';
import {homeScreen} from './install.js';
// Abyss entry point: the Start button launches a flight. Rules live in
// abyss-simulation.js, the flight loop in flight.js.
import {recoverVisit,approachMap} from './landing.js';
import {authorityPreviewAllowed} from './authority-client.js';
import {cloudGuest,getSelectedShip,getGuestShip} from './shipSelector.js';
import {loadShipImage} from './ship-image.js';
import {startFlight,flightActive} from './flight.js';
import * as audio from './audio.js';
import {updateBackground} from './levels.js';
import {stage3d} from './render3d.js';
import {primeFlight} from './flight-prime.js';

const startButton=document.getElementById('startButton');
const status=()=>document.getElementById('ship-account-status');
let starting=false;
startButton.addEventListener('click',async()=>{
 if(startButton.disabled||starting||flightActive())return;
 audio.prepareSoundEffects();
 starting=true;startButton.disabled=true;const label=startButton.textContent;startButton.textContent='Launching…';
 try{
  if(!getGuestShip()&&!authorityPreviewAllowed()){status().textContent='Live flights unavailable. Refresh and sign in again.';return;}
  const ship=getSelectedShip();
  if(!ship){status().textContent='Confirm a ship first.';return;}
  // Behind the hub, before the cut: the stage finishes loading and drawing what the flight will
  // use (pools, hulls, pickups, shaders), so none of it is first built during play.
  const staged=approachMap().then(planet=>stage3d.prepare(ship.image,planet)).catch(()=>{});
  // The instruments' states and the wormhole's pictures get their first paint here too (flight-prime.js).
  const painted=primeFlight().catch(()=>{});
  await loadShipImage(new Image(),ship.image);
  await staged;await painted;
  const recovered=(!getGuestShip()||cloudGuest())?(await recoverRace()??await recoverVisit(startButton.dataset.fresh==='true')):null;
  if(!document.hidden)await startFlight(startButton.dataset.fresh==='true',recovered);
 }catch(error){
  console.error('Abyss startup failed',error);
  document.body.classList.remove('playing');
  document.getElementById('startScreen').style.display='flex';
  status().textContent=error.code==='rules'?'Flight update required. Reload to reconnect.':error.status===429?'Daily flight limit reached.':'Could not connect. Try again.';
 }finally{starting=false;startButton.disabled=false;startButton.textContent=label==='Launching…'?'Start Game':label;}
});
updateBackground(1);

if(import.meta.env?.VITE_ABYSS_PWA==='1')homeScreen();
