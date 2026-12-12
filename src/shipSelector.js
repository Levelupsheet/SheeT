import {shipLoadout} from './abyss-loadout.js';
export let selectedShip = null;
export let claimedShip = null;

const spinButton = document.getElementById('spin-button');
const claimButton = document.getElementById('claim-button');
const startButton = document.getElementById('startButton');
const slot = document.getElementById('slot');
const result = document.getElementById('result');
const accountStatus=document.getElementById('ship-account-status');
const login=document.getElementById('ship-login');
const logout=document.getElementById('ship-logout');
let signedIn=false;
let rewardFlights=false;
export function rewardFlightsEnabled(){return rewardFlights;}
let displayName="Player";
let saving=false,pointsBalance=null,rerollsEnabled=false,ownedCount=0,respinRequest=null,pendingRespin=null,ownedShips=[],removeShip=null;
function lockConfirmed(){
 if(pendingRespin){spinButton.disabled=true;spinButton.textContent='Respin · 500 SP';claimButton.textContent='Claim Ship';claimButton.classList.add('respin-claim');claimButton.style.display='inline-block';startButton.style.display='none';return;}
 spinButton.disabled=!signedIn||!rerollsEnabled||(!respinRequest&&(pointsBalance===null||pointsBalance<500||ownedCount>3))||saving;
 spinButton.textContent=signedIn?(respinRequest?'Recover respin':'Respin · 500 SP'):'Ship confirmed';
 spinButton.title=!signedIn?'':ownedCount>3?'Legacy hangar exceeds limit':!rerollsEnabled?'Respins unavailable':pointsBalance===null?'Balance unavailable':pointsBalance<500?'Earn more SP to respin':'Unlock another ship for 500 SP';
 if(!signedIn)spinButton.hidden=true;
 claimButton.style.display='none';claimButton.classList.remove('respin-claim');startButton.style.display='inline-block';
}
const findShip=ship=>ships.find(s=>s.shipNum===ship?.shipNum&&s.color===ship?.color);
async function shipAction(action,ship,requestId){
 const response=await fetch('/api/sheet/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(requestId?{action,requestId,...(removeShip?{removeShip}:{})}:ship?{action,ship}:{action})});
 const data=await response.json();if(!response.ok){const error=Error(data.error||'Ship action unavailable');error.status=response.status;error.data=data;throw error;}return data;
}
const rarities = [
  { color: 'red', rarity: 'Common', weight: 10 },
  { color: 'green', rarity: 'Uncommon', weight: 6 },
  { color: 'blue', rarity: 'Rare', weight: 3 },
  { color: 'orange', rarity: 'Epic', weight: 1 },
  { color: 'purple', rarity: 'SHEET', weight: 1 }
];

const ships = [];
for (let shipNum = 1; shipNum <= 3; shipNum++) {
  rarities.forEach(r => {
    for (let i = 0; i < r.weight; i++) {
      ships.push({
        image: `./Sprites/playerShip${shipNum}_${r.color}.${shipNum === 1 && r.color === "green" ? "jpg" : "png"}`,
        rarity: r.rarity,
        color: r.color,
        shipNum: shipNum
      });
    }
  });
}

function getRandomShip() {
  return ships[Math.floor(Math.random() * ships.length)];
}

function resetSlotBorder() {
  slot.style.borderColor = 'rgba(139, 69, 19, 1)';
  slot.style.boxShadow = 'none';
  slot.style.animation = 'none';
}

function determineResult(finalShip) {
  const stats=shipLoadout(finalShip.color);
  result.textContent='#'+finalShip.shipNum+' · '+finalShip.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
  slot.style.borderColor = 'gold';
  claimButton.style.display = 'inline-block';
  selectedShip = finalShip;
  slot.innerHTML = `<img src="${finalShip.image}" style="width:80px;height:auto;">`;
}

async function spinSlotMachine() {
  await profileReady;
  if (spinButton.disabled||saving)return;
  if(claimedShip){await respinShip();return;}
  if(selectedShip)return;

  startButton.style.display = 'none';
  spinButton.disabled = true;
  spinButton.style.opacity = 0.5;
  claimButton.style.display = 'none';
  result.textContent = '';
  resetSlotBorder();

  let rolled;
  try{rolled=signedIn?findShip((await shipAction('roll')).pendingShip):getRandomShip();if(!rolled)throw Error('Roll unavailable');}catch(e){accountStatus.textContent=e.message;spinButton.disabled=false;spinButton.style.opacity=1;return;}
  let spinCount = 0;
  const maxSpins = 50;
  const interval = setInterval(() => {
    const randomShip = getRandomShip();
    slot.innerHTML = `<img src="${randomShip.image}" style="width:80px;height:auto;">`;
    spinCount++;

    if (spinCount >= maxSpins) {
      clearInterval(interval);
      determineResult(rolled);
      spinButton.disabled = true;
      spinButton.style.opacity = 1;
    }
  }, 50);
}

function setBalance(balance){
 if(!Number.isSafeInteger(balance)||balance<0)return;
 pointsBalance=balance;document.getElementById('sheet-points-value').textContent=balance.toLocaleString()+' SP';
}
async function respinShip(){
 if(!rerollsEnabled||(!respinRequest&&(pointsBalance===null||pointsBalance<500||ownedCount>3))||saving||pendingRespin)return;
 if(!respinRequest){
  if(ownedCount===3){removeShip=await chooseRemoval();if(!removeShip)return;}
  else {removeShip=null;if(!window.confirm('Spend 500 SP to unlock another ship?'))return;}
 }
 respinRequest??=crypto.randomUUID();
 saving=true;spinButton.disabled=true;startButton.disabled=true;
 spinButton.textContent='Unlocking…';
 try{
  const data=await shipAction('respin',null,respinRequest);
  const saved=findShip(data.ship);if(!saved)throw Error('Ship unavailable');
  pendingRespin=saved;selectedShip=saved;
  const preview=document.createElement('img');preview.src=saved.image;preview.alt='Newly unlocked ship';slot.replaceChildren(preview);
  const stats=shipLoadout(saved.color);result.textContent='#'+saved.shipNum+' · '+saved.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
  slot.style.borderColor='gold';displayUserClaims(data.ownedShips||[saved]);setBalance(data.pointsBalance);
  if(!Number.isSafeInteger(data.pointsBalance)){
   const profile=await fetch('/api/sheet/profile',{cache:'no-store'}).then(r=>r.json());setBalance(profile.pointsBalance);if(Array.isArray(profile.ownedShips))displayUserClaims(profile.ownedShips);
  }
  accountStatus.textContent='Ship unlocked — tap Claim Ship';respinRequest=null;
 }catch(e){
  setBalance(e.data?.pointsBalance);
  if(e.status&&e.status<500)respinRequest=null;
  accountStatus.textContent=e.message||'Respin pending. Retry to recover.';
 }finally{saving=false;startButton.disabled=false;lockConfirmed();}
}
function chooseRemoval(){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='ship-replace-dialog';
  const heading=document.createElement('h2');heading.textContent='Hangar full · 3 / 3';
  const desc=document.createElement('p');desc.textContent='Choose a ship to permanently replace. 500 SP will be charged only if the roll succeeds.';
  const select=document.createElement('select');select.append(new Option('Select ship to remove',''));
  ownedShips.forEach((s,i)=>select.append(new Option('#'+s.shipNum+' · '+s.rarity,String(i))));
  const confirm=document.createElement('button');confirm.textContent='Remove and respin · 500 SP';confirm.disabled=true;
  const cancel=document.createElement('button');cancel.textContent='Cancel';
  let picked=null;select.onchange=()=>{confirm.disabled=select.value==='';};
  confirm.onclick=()=>{const s=ownedShips[Number(select.value)];picked={shipNum:s.shipNum,color:s.color};dialog.close();};
  cancel.onclick=()=>dialog.close();dialog.onclose=()=>{dialog.remove();resolve(picked);};
  dialog.append(heading,desc,select,confirm,cancel);document.body.append(dialog);dialog.showModal();
 });
}
function setStartingImage() {
  slot.style.backgroundColor = 'transparent';
  slot.innerHTML = '';
  resetSlotBorder();
}

// ✅ CLAIM BUTTON: Adds to database


claimButton.addEventListener('click', async () => {
  if(!selectedShip||saving)return;
  const candidate=selectedShip;
  saving=true;claimButton.disabled=true;spinButton.disabled=true;
  try{
    await profileReady;
    if(signedIn){
      const saved=findShip((await (pendingRespin?shipAction('select',{shipNum:candidate.shipNum,color:candidate.color}):shipAction('confirm'))).ship);
      if(!saved||saved.shipNum!==candidate.shipNum||saved.color!==candidate.color)throw Error('Save failed');
      accountStatus.textContent=displayName;
    }
    claimedShip=candidate;pendingRespin=null;
    if(signedIn)await loadProfile();
    lockConfirmed();
    claimButton.style.display='none';
    startButton.style.display='inline-block';
  }catch{
    accountStatus.textContent='Ship could not be saved. Retry or sign out to play as a guest.';
  }finally{saving=false;claimButton.disabled=false;if(claimedShip)lockConfirmed();else spinButton.disabled=Boolean(selectedShip);}
});

async function loadProfile(){
  try{
    const response=await fetch('/api/sheet/profile',{cache:'no-store'});
    if(!response.ok)throw Error('Unavailable');
    const data=await response.json();
    signedIn=data.signedIn===true;
    rewardFlights=signedIn&&data.rewardsEnabled===true;
    rerollsEnabled=signedIn&&data.rerollsEnabled===true;
    displayName=typeof data.displayName==='string'&&data.displayName.trim()?data.displayName.trim().slice(0,100):'Player';
    login.hidden=signedIn;logout.hidden=!signedIn;
    if(!signedIn){
      if(new URLSearchParams(location.search).get('signin')==='failed')accountStatus.textContent='Sign-in did not finish. Retry or play as a guest.';
      return;
    }
    accountStatus.textContent=displayName;
    document.getElementById('play-mode').hidden=true;
    document.getElementById('sheet-points').hidden=false;
    // Only a verified server-provided balance may be displayed; null is unavailable.
    if(Number.isSafeInteger(data.pointsBalance)&&data.pointsBalance>=0){
      setBalance(data.pointsBalance);
    }
    const saved=ships.find(s=>s.shipNum===data.ship?.shipNum&&s.color===data.ship?.color);
    if(saved){
      selectedShip=claimedShip=saved;
      const image=document.createElement('img');image.src=saved.image;image.alt='Saved ship';image.style.width='80px';slot.replaceChildren(image);
      const stats=shipLoadout(saved.color);result.textContent='#'+saved.shipNum+' · '+saved.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
      displayUserClaims(Array.isArray(data.ownedShips)?data.ownedShips:[saved]);
      lockConfirmed();
    }else if(!saved&&data.pendingShip){const pending=findShip(data.pendingShip);if(pending){determineResult(pending);spinButton.disabled=true;}}
  }catch{accountStatus.textContent='Account service unavailable. Guest play is still available.';}
}
logout.addEventListener('click',async()=>{
  try{
    const response=await fetch('/api/sheet/logout',{method:'POST',redirect:'manual'});
    if(!response.ok&&response.type!=='opaqueredirect'&&response.status!==303)throw Error();
    location.replace('/');
  }catch{accountStatus.textContent='Sign-out failed. Please retry.';}
});

spinButton.addEventListener('click', spinSlotMachine);

setStartingImage();
const profileReady=loadProfile();

export function isShipAccountSignedIn(){return signedIn;}
// After a verified flight: show the credited balance, then re-read the account.
export function showBalance(balance){setBalance(balance);}
export function refreshAccount(){return loadProfile();}

export function getSelectedShip() {
  return claimedShip;
}

export function setClaimedShip(ship) {
  claimedShip = ship;
}


export function displayUserClaims(claims) {
  const box=document.getElementById('previousClaimsBox'),list=document.getElementById('previousClaimsList');
  const owned=claims.map(findShip).filter(Boolean);ownedCount=owned.length;ownedShips=owned;
  box.hidden=!signedIn||!owned.length;
  if(box.hidden)return;
  document.getElementById('ownedShipCount').textContent='('+owned.length+'/3)';
  list.replaceChildren();
  for(const ship of owned){
    const button=document.createElement('button'),image=document.createElement('img'),label=document.createElement('span');
    button.type='button';image.src=ship.image;image.alt='';
    label.textContent='#'+ship.shipNum+' · '+ship.rarity;
    button.append(image,label);
    button.setAttribute('aria-pressed',String(claimedShip?.shipNum===ship.shipNum&&claimedShip?.color===ship.color));
    button.addEventListener('click',async()=>{
      if(saving||pendingRespin)return;
      saving=true;startButton.disabled=true;
      try{
        const saved=findShip((await shipAction('select',{shipNum:ship.shipNum,color:ship.color})).ship);
        if(!saved)throw Error('Selection unavailable');
        selectedShip=claimedShip=saved;
        const preview=document.createElement('img');preview.src=saved.image;preview.alt='Selected ship';slot.replaceChildren(preview);
        const stats=shipLoadout(saved.color);result.textContent='#'+saved.shipNum+' · '+saved.rarity+' · Armor '+stats.armor+' · Ammo '+stats.ammo;
        lockConfirmed();displayUserClaims(owned);box.open=false;accountStatus.textContent=displayName;
      }catch{accountStatus.textContent='Could not select ship. Try again.';}
      finally{saving=false;startButton.disabled=false;if(claimedShip)lockConfirmed();}
    });
    list.append(button);
  }
}
const compactMenu=matchMedia('(max-width:650px), (any-pointer:coarse)');
if(compactMenu.matches)document.getElementById('legend').open=false;
for(const id of ['legend','previousClaimsBox']){
 const panel=document.getElementById(id);
 panel.addEventListener('toggle',()=>{if(panel.open&&compactMenu.matches)document.getElementById(id==='legend'?'previousClaimsBox':'legend').open=false;});
}

