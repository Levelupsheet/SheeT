// Limit the 3D drawing buffer, never the flight coordinates or the HTML instruments.
// Scale from the capped resolution, so a high-DPI screen can also shed load.
export function flightRatio(width,height,dpr,quality,coarse,scale=1){
 if(quality==='ultra'){
  const budget=coarse?3400000:8294400;
  return Math.min(Math.max(dpr,1.4),coarse?3:2.5,Math.sqrt(budget/Math.max(1,width*height)));
 }
 if(quality==='balanced')return Math.min(dpr,1.35,Math.sqrt(1900000/Math.max(1,width*height)));
 const saver=quality==='saver';
 if(coarse){
  // Preserve one sample per CSS pixel for small phone playfields. On large
  // touch screens bound this floor independently from the normal Auto cap.
  const floor=quality==='auto'?Math.min(1,dpr,Math.sqrt(380000/Math.max(1,width*height))):.6;
  return Math.max(floor,Math.min(dpr,saver?1:quality==='auto'?1.25:1.5)*scale);
 }
 const pixels=saver?800000:quality==='high'?4147200:1296000;
 return Math.min(dpr,saver?1:2,Math.sqrt(pixels/Math.max(1,width*height)))*scale;
}
