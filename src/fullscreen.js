// Fullscreen from a button (directive J-6). F11 is the browser's own and needs nothing from the
// page: either way the window only changes size, and the flight refits without a restart.
export function fullscreenButtons(root=document){
 const doc=document,page=doc.documentElement,buttons=[...root.querySelectorAll('[data-fullscreen]')];
 if(!buttons.length||!doc.fullscreenEnabled||typeof page.requestFullscreen!=='function')return;
 const paint=()=>{
  const on=!!doc.fullscreenElement;
  for(const button of buttons){
   button.setAttribute('aria-pressed',String(on));
   const label=button.querySelector('[data-fullscreen-label]');
   if(label)label.textContent=on?'Exit fullscreen':'Fullscreen';
  }
 };
 for(const button of buttons){
  (button.closest('[data-fullscreen-host]')||button).hidden=false;
  button.addEventListener('click',()=>{
   // A refusal (an embed without permission, a gesture that expired) leaves the window as it was.
   try{(doc.fullscreenElement?doc.exitFullscreen():page.requestFullscreen({navigationUI:'hide'}))?.catch?.(()=>{});}catch{}
  });
 }
 doc.addEventListener('fullscreenchange',paint);paint();
}
