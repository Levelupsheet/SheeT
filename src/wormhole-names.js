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
// Each wormhole has its own colours: a turn of the hue wheel applied to the portal on the field, to
// the tunnel and to the finish card, so the three read as one place. Degrees; cosmetic.
export const WORMHOLE_HUES=Object.freeze({
 'Asteroid Run':0,'Ice Field':-38,'Gravity Well':52,'The Warden':96,'Solar Flare':148,'Rogue Storm':-72,'Hive Carrier':118,
 'Nebula Abyss':28,'Inferno':160,'The Dreadnought':-104,'Aurora Drift':-128,'The Prism':74,'Cinder Rift':136,'Eclipse Engine':-18
});
export const wormholeHue=stage=>WORMHOLE_HUES[stageAt(stage).name.split(' · ').pop()]||0;
