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
let saving=false;
const picker=document.getElementById('ship-picker');
const options=document.getElementById('ship-options');
function renderPicker(){
  picker.hidden=!signedIn;
  if(!signedIn)return;
  const unique=ships.filter((s,i)=>ships.findIndex(v=>v.shipNum===s.shipNum&&v.color===s.color)===i);
  options.replaceChildren();
  for(const ship of unique){
    const button=document.createElement('button');button.type='button';button.setAttribute('aria-label','Ship '+ship.shipNum+' · '+ship.rarity);button.setAttribute('aria-pressed',String(claimedShip?.shipNum===ship.shipNum&&claimedShip?.color===ship.color));
    const img=document.createElement('img');img.src=ship.image;img.alt='';img.loading='lazy';const label=document.createElement('span');label.textContent='#'+ship.shipNum+' · '+ship.rarity;button.append(img,label);
    button.addEventListener('click',()=>{if(saving||spinButton.disabled)return;startButton.style.display='none';determineResult(ship);});options.append(button);
  }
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
  result.innerHTML = `🎉 You got a <strong style="color:${finalShip.color}">${finalShip.rarity}</strong> Ship <strong>#${finalShip.shipNum}</strong>!`;
  slot.style.borderColor = 'gold';
  claimButton.style.display = 'inline-block';
  selectedShip = finalShip;
  slot.innerHTML = `<img src="${finalShip.image}" style="width:80px;height:auto;">`;
}

function spinSlotMachine() {
  if (spinButton.disabled) return;

  startButton.style.display = 'none';
  spinButton.disabled = true;
  spinButton.style.opacity = 0.5;
  claimButton.style.display = 'none';
  result.textContent = '';
  resetSlotBorder();

  let spinCount = 0;
  const maxSpins = 50;
  const interval = setInterval(() => {
    const randomShip = getRandomShip();
    slot.innerHTML = `<img src="${randomShip.image}" style="width:80px;height:auto;">`;
    spinCount++;

    if (spinCount >= maxSpins) {
      clearInterval(interval);
      determineResult(getRandomShip());
      spinButton.disabled = false;
      spinButton.style.opacity = 1;
    }
  }, 50);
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
      const response=await fetch('/api/sheet/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({shipNum:candidate.shipNum,color:candidate.color})});
      if(!response.ok)throw Error('Save failed');
      accountStatus.textContent='Ship saved to your SheeT ID profile.';
    }
    claimedShip=candidate;
    renderPicker();
    claimButton.style.display='none';
    startButton.style.display='inline-block';
  }catch{
    accountStatus.textContent='Ship could not be saved. Retry or sign out to play as a guest.';
  }finally{saving=false;claimButton.disabled=false;spinButton.disabled=false;}
});

async function loadProfile(){
  try{
    const response=await fetch('/api/sheet/profile',{cache:'no-store'});
    if(!response.ok)throw Error('Unavailable');
    const data=await response.json();
    signedIn=data.signedIn===true;
    login.hidden=signedIn;logout.hidden=!signedIn;
    if(!signedIn){
      if(new URLSearchParams(location.search).get('signin')==='failed')accountStatus.textContent='Sign-in did not finish. Retry or play as a guest.';
      return;
    }
    accountStatus.textContent='Signed in · Select a ship to save it to your profile.';
    const saved=ships.find(s=>s.shipNum===data.ship?.shipNum&&s.color===data.ship?.color);
    if(saved&&!spinButton.disabled&&!selectedShip){
      selectedShip=claimedShip=saved;
      const image=document.createElement('img');image.src=saved.image;image.alt='Saved ship';image.style.width='80px';slot.replaceChildren(image);
      result.textContent='Saved ship #'+saved.shipNum+' · '+saved.rarity;
      startButton.style.display='inline-block';
    }
    renderPicker();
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

export function getSelectedShip() {
  return claimedShip;
}

export function setClaimedShip(ship) {
  claimedShip = ship;
}


export function displayUserClaims(claims) {
  const box = document.getElementById('previousClaimsBox');
  const list = document.getElementById('previousClaimsList');

  list.innerHTML = ''; // Clear previous content
  box.style.display = claims.length ? 'block' : 'none';

  if (claims.length === 0) {
    list.textContent = 'No previous claims found.';
    return;
  }

  claims.slice(0, 3).forEach((claim, index) => {
    const claimDiv = document.createElement('div');
    claimDiv.style.marginBottom = '0.5rem';
    claimDiv.style.cursor = 'pointer';  // Show pointer on hover

    claimDiv.innerHTML = `
      <img src="${claim.image_url}" alt="Ship" style="width: 60px; height: 60px; border: 2px solid #00c8ff; border-radius: 8px;"><br>
      <strong>Ship #${claim.ship_number}</strong> | ${claim.rarity} (${claim.color})
    `;

    // Click image or div to select this ship
    claimDiv.onclick = () => {
      claimedShip = {
        shipNum: claim.ship_number,
        rarity: claim.rarity,
        color: claim.color,
        image: claim.image_url,
      };

      // Show start button, hide claim button if visible
      document.getElementById('claim-button').style.display = 'none';
      document.getElementById('startButton').style.display = 'inline-block';

      console.log('✅ Selected previous claimed ship:', claimedShip);
    };

    list.appendChild(claimDiv);
  });
}
