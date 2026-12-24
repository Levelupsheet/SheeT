// Each stage's wormhole has a name of its own. Keyed by the stage's setting, beside the stage
// names in the rules; cosmetic, so the owner may rename any of them here.
import {stageAt} from './abyss-simulation.js';
export const WORMHOLES=Object.freeze({
 'Asteroid Run':'The Shatter Run','Ice Field':'Glacier Vein','Gravity Well':'The Event Line','The Warden':"Warden's Gate",
 'Solar Flare':'Corona Slipstream','Rogue Storm':'Stormglass Circuit','Hive Carrier':'Hive Artery','Nebula Abyss':'Veilwater Run',
 'Inferno':'Ember Throat','The Dreadnought':'Ironwake Passage','Aurora Drift':'Aurora Ribbon','The Prism':'Prism Halo',
 'Cinder Rift':'Cinder Flume','Eclipse Engine':'Umbral Loop'
});
// Later sectors prefix the setting ("Ghost Veil · Asteroid Run"): the wormhole keeps the setting's name.
export const wormholeName=stage=>WORMHOLES[stageAt(stage).name.split(' · ').pop()]||'The Wormhole';
