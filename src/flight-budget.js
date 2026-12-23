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
 // A desktop on Auto starts at the full-HD class budget. The renderer still sheds
 // resolution within a second when measured frame time says the adapter cannot hold it.
 const pixels=saver?800000:quality==='high'?4147200:2600000;
 return Math.min(dpr,saver?1:2,Math.sqrt(pixels/Math.max(1,width*height)))*scale;
}
// Upper bound on the flight buffer whatever the setting. Touch screens and Auto keep the
// long-standing 2.6 megapixel ceiling; High and Ultra on a desktop may fill a 3440 x 1440 panel.
export function flightCeiling(quality,coarse){
 return !coarse&&(quality==='high'||quality==='ultra')?5000000:2600000;
}
