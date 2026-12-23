// A single shader/upload stall used to count both as a long sample and as
// most of the moving average. At 120 Hz that could trigger a buffer refit
// hundreds of good frames later. Weight each presentation equally and bound
// its contribution. The renderer still sees raw time for emergency fallback.
export function autoPressure(coarse){
 const limit=1/(coarse?28:42);
 let mean,seconds;
 function reset(){mean=1/60;seconds=0;}
 reset();
 return {
  reset,
  sample(dt,reduced){
   const interval=Math.min(dt,1/15);
   mean+=(interval-mean)*.1;
   seconds=mean>limit?seconds+interval:Math.max(0,seconds-2*interval);
   const severe=mean>.055;
   const layerDelay=coarse ? .6 : .28;
   const scaleDelay=!coarse&&severe ? .4 : 1;
   const threshold=reduced ? scaleDelay : layerDelay;
   if(seconds<=threshold)return 1;
   reset();
   // Drop transparent layers before lowering ship and projectile detail.
   if(!reduced)return 0;
   return severe ? .65 : .78;
  }
 };
}
