// Menu input is independent of flight commands. Poll only a connected pad
// while a menu is visible. A held trigger cannot cross a dialog boundary.
export function controllerMenus(){
 let timer=0,scope=null,held=new Set(),highlight=null;
 const clear=()=>{highlight?.classList.remove('pad-focus');highlight=null;};
 const suspend=()=>{clearTimeout(timer);timer=0;scope=null;clear();};
 const focus=el=>{
  clear();highlight=el;el.classList.add('pad-focus');
  el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest'});
 };
 function menu(){
  if(document.hidden||document.body.classList.contains('planet-active'))return null;
  const panel=document.activeElement?.closest('dialog[open]')||document.querySelector('dialog[open]');
  if(panel)return panel;
  if(document.body.classList.contains('playing'))return null;
  // The flight report is a menu too: its buttons take the pad.
  const report=document.getElementById('flightReport');
  if(report&&!report.hidden&&report.getClientRects().length)return report;
  const hangar=document.getElementById('startScreen');
  return hangar?.getClientRects().length?hangar:null;
 }
 function pad(){
  try{return Array.from(navigator.getGamepads?.()||[]).find(g=>g?.connected&&g.mapping==='standard');}
  catch{return null;}
 }
 function act(key){
  if(key===1){
   if(scope.tagName==='DIALOG'){
    if(scope.requestClose)scope.requestClose();
    else if(scope.dispatchEvent(new Event('cancel',{cancelable:true})))scope.close();
   }
   return;
  }
  const candidates=Array.from(scope.querySelectorAll('button,select,input,a[href],[role="button"]'))
   .filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible');
  const i=candidates.indexOf(document.activeElement),current=candidates[i];
  if(!candidates.length)return;
  if(!current){focus(candidates[0]);return;}
  if(key===0){
   // Focus first, then accept. This matters for confirmations after combat.
   if(current!==highlight)focus(current);
   else if(current.tagName!=='SELECT')current.click();
   return;
  }
  const step=key===12||key===14?-1:1;
  if(key>=14&&(current.tagName==='SELECT'||current.type==='range')){
   focus(current);
   if(current.type==='range'){
    if(step<0)current.stepDown();else current.stepUp();
    current.dispatchEvent(new Event('input',{bubbles:true}));
   }else{
    let n=current.selectedIndex+step;
    while(current.options[n]?.disabled)n+=step;
    if(!current.options[n])return;
    current.selectedIndex=n;
    current.dispatchEvent(new Event('change',{bubbles:true}));
   }
   return;
  }
  focus(candidates[(i+step+candidates.length)%candidates.length]);
 }
 function sample(){
  timer=0;
  const next=menu(),g=next&&pad();
  if(!g){suspend();return;}
  const down=new Set([1,12,13,14,15,0].filter(i=>g.buttons[i]?.pressed));
  const [x,y]=g.axes;
  if(Math.abs(y)>.65)down.add(y>0?13:12);
  else if(Math.abs(x)>.65)down.add(x>0?15:14);
  if(next!==scope){clear();scope=next;}
  else for(const key of down)if(!held.has(key)){act(key);break;}
  held=down;
  timer=setTimeout(sample,40);
 }
 function sync(){
  if(!menu()){suspend();return;}
  if(!timer)sample();
 }
 // Do not add an idle frame loop, evaluate layout or poll controllers in flight.
 const dialogs=new MutationObserver(sync);
 dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
 const hangar=document.getElementById('startScreen');
 if(hangar)dialogs.observe(hangar,{attributes:true,attributeFilter:['style','hidden']});
 {const report=document.getElementById('flightReport');if(report)dialogs.observe(report,{attributes:true,attributeFilter:['hidden']});}
 window.addEventListener('gamepadconnected',sync);
 window.addEventListener('gamepaddisconnected',suspend);
 window.addEventListener('pageshow',sync);
 window.addEventListener('pagehide',suspend);
 document.addEventListener('pointerdown',clear,true);
 document.addEventListener('keydown',clear,true);
 document.addEventListener('visibilitychange',sync);
 sync();
}
