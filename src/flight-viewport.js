// Safari's visual viewport can be smaller than the layout viewport after a
// two-finger gesture, a toolbar resize or returning from another document.
// Keep touch coordinates, drawing surface and controls in the same CSS pixels.
export function fitCockpit(view) {
 const width=Math.floor(view.width),height=Math.floor(view.height);
 if(!(width>0&&height>0))return null;
 return {
  '--flight-x':view.offsetLeft+'px','--flight-y':view.offsetTop+'px',
  '--flight-width':width+'px','--flight-height':height+'px',
  '--flight-fit':String(Math.min(1,width/320))
 };
}

export function followViewport(onFit) {
 const view=window.visualViewport;
 if(!view||!window.matchMedia?.('(any-pointer: coarse)').matches)return ()=>{};
 const root=document.body;
 let frame=0,previous;
 const sync=()=>{
  frame=0;
  const box=fitCockpit(view);
  if(!box)return;
  for(const [key,value] of Object.entries(box)){
   if(previous?.[key]!==value)root.style.setProperty(key,value);
  }
  previous=box;
  root.classList.add('fit-cockpit');
  // A pan only changes position, so ResizeObserver may never fire.
  onFit?.();
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(sync);};
 sync();
 const events=[[view,'resize'],[view,'scroll'],[window,'resize'],[window,'pageshow']];
 for(const [target,name] of events)target.addEventListener(name,schedule);
 return ()=>{
  for(const [target,name] of events)target.removeEventListener(name,schedule);
  cancelAnimationFrame(frame);
  root.classList.remove('fit-cockpit');
  for(const key of Object.keys(previous||{}))root.style.removeProperty(key);
 };
}
