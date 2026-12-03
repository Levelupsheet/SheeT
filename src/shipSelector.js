export let selectedShip = null;
export let claimedShip = null;

const spinButton = document.getElementById('spin-button');
const claimButton = document.getElementById('claim-button');
const startButton = document.getElementById('startButton');
const slot = document.getElementById('slot');
const result = document.getElementById('result');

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


claimButton.addEventListener('click', () => {
  if (selectedShip) {
    claimedShip = selectedShip;

    claimButton.style.display = 'none';
    startButton.style.display = 'inline-block';
  } else {
    alert("No ship selected to claim!");
  }
});

spinButton.addEventListener('click', spinSlotMachine);

setStartingImage();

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
