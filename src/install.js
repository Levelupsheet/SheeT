// Optional home-screen installation. Existing users can finish a flight or
// settle a transaction before choosing to load a newly installed release.
export function homeScreen(){
 if(!isSecureContext||!('serviceWorker' in navigator))return;
 const root=document.getElementById('home-screen');
 const info=document.getElementById('install-note');
 const install=document.getElementById('install-app');
 const update=document.getElementById('update-app');
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 const safe=()=>!document.body.matches('.playing,.planet-active,.spectating')&&
  document.getElementById('startScreen').style.display!=='none'&&!document.querySelector('dialog[open]:not(#settingsSheet)');
 let prompt=null,registration,updating=false;
 function paint(){
  root.hidden=!safe();
  install.hidden=!prompt||installed();
  update.hidden=!registration?.waiting;
  info.textContent=installed()?'Installed · Play requires a connection.':
   prompt?'Install SheeTy Abyss for quick access. Play requires a connection.':
   'Use Share or your browser menu to add Abyss to your Home Screen if supported. Play requires a connection.';
 }
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();prompt=event;paint();});
 window.addEventListener('appinstalled',()=>{prompt=null;paint();});
 install.onclick=async()=>{
  if(!prompt||!safe())return;
  const choice=prompt;prompt=null;paint();
  try{await choice.prompt();await choice.userChoice;}
  catch{info.textContent='Use your browser menu to install Abyss.';}
 };
 update.onclick=()=>{
  if(!registration?.waiting||!safe()||updating)return;
  updating=true;update.disabled=true;
  registration.waiting.postMessage('update-from-hangar');
 };
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(updating&&safe()&&document.getElementById('settingsSheet').open)location.reload();
  else{updating=false;update.disabled=false;paint();}
 });
 new MutationObserver(paint).observe(document.getElementById('settingsSheet'),{attributes:true,attributeFilter:['open']});
 navigator.serviceWorker.register('/abyss-worker.js',{scope:'/',updateViaCache:'none'}).then(reg=>{
  registration=reg;paint();
  function watch(){
   const worker=reg.installing;
   worker?.addEventListener('statechange',()=>{
    if(worker.state==='installed')setTimeout(paint,0);
   });
  }
  watch();reg.addEventListener('updatefound',watch);
 }).catch(()=>{root.hidden=true;});
}
