// Attach handlers before assigning src; handle cached images and bounded failure.
export function loadShipImage(image,src,timeoutMs=5000){
 return new Promise((resolve,reject)=>{
  let settled=false,timer;
  const finish=(ok)=>{
   if(settled)return;settled=true;clearTimeout(timer);image.onload=null;image.onerror=null;
   if(ok)resolve(image);else reject(Error('Ship image unavailable'));
  };
  image.onload=()=>finish(image.naturalWidth>0);
  image.onerror=()=>finish(false);
  timer=setTimeout(()=>finish(false),timeoutMs);
  try{image.src=src;if(image.complete&&image.naturalWidth>0)finish(true);}catch{finish(false);}
 });
}
