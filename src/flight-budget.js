// Limit the 3D drawing buffer, never the flight coordinates or the HTML instruments.
// Scale from the capped resolution, so a high-DPI screen can also shed load.
export function flightRatio(width,height,dpr,quality,coarse,scale=1){
 const saver=quality==='saver';
 if(coarse)return Math.max(.6,Math.min(dpr,saver?1:quality==='auto'?1.25:1.5)*scale);
 const pixels=saver?800000:quality==='high'?4147200:1296000;
 return Math.min(dpr,saver?1:2,Math.sqrt(pixels/Math.max(1,width*height)))*scale;
}
