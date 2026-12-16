// The run owns its ship until it ends. Ignore any later changes to the hangar.
// Only public art keys cross the iframe boundary. Never trust them as stats.
const rarity={red:'Common',green:'Uncommon',blue:'Rare',orange:'Epic',purple:'SHEET'};
export function missionHull(ship,state={}){
 const {shipNum,color}=ship||{};
 if(!Number.isInteger(shipNum)||shipNum<1||shipNum>3||!Object.hasOwn(rarity,color))throw Error('Invalid mission ship');
 return Object.freeze({id:shipNum+'-'+color,shipNum,color,rarity:rarity[color],
  level:state.level||1,gear:state.gear||0,damage:Math.max(0,(state.player?.maxHP||0)-(state.player?.hp||0))});
}
