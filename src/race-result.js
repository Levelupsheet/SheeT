// What the wormhole race reports at the line, in words. No DOM here so it can be tested.
// What a finishing place is worth: that share of the wave's quota is skipped.
export const SKIP=[0,90,75,60,45,30,15];
export const placed=rank=>['','1st','2nd','3rd','4th','5th','6th'][rank]||'';
const lapTime=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
// What the race said about the finish. It only decorates the card: the place and the reward
// are the server's, and anything out of range is dropped.
export function finishFacts(rank,data={}){
 const num=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:null;
 const time=num(data.time,600),behind=num(data.behind,600),lead=num(data.lead,20000);
 const gap=rank===1?(lead?Math.round(lead)+' m clear of 2nd':''):behind!==null?(behind<.005?'A photo finish with ':behind.toFixed(2)+' s behind ')+placed(rank-1):'';
 return {time:time?lapTime(time):'',gap};
}
