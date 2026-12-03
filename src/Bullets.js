import * as audio from './audio.js';
import { getAmmo } from './state.js';

export const bullets = [];


 export const bulletImg = new Image();
    bulletImg.src = "/Sprites/laserRed01.svg";

    export const upgradedBulletImg = new Image();
    upgradedBulletImg.src = "./Sprites/laserGreen12.svg";

    export const enemyBullets = [];
export const enemyBulletImg = new Image();
enemyBulletImg.src = "./Sprites/laserGreen12.svg";

export const bulletImageRed = new Image();
bulletImageRed.src = "./Sprites/laserRed01.svg";

export const bulletImageGreen = new Image();
bulletImageGreen.src = "./Sprites/laserGreen12.svg";

export let currentBulletImage = bulletImageRed; 

// Update player bullet image function
export function setBulletImg(upgraded) {
    currentBulletImage = upgraded ? bulletImageGreen : bulletImageRed;
}

export function drawBullets(ctx, bullets, bulletImg, upgradedBulletImg, upgraded) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.y -= b.speed;

    const img = upgraded ? upgradedBulletImg : bulletImg;
    ctx.drawImage(img, b.x, b.y, b.width, b.height);

    if (b.y < 0) bullets.splice(i, 1);
  }
}

   export function updateAmmoDisplay(ammo) {
    document.getElementById('ammoDisplay').innerText = `🔫 Ammo: ${getAmmo()}`;
}

    export function drawEnemyBullets() {
  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const b = enemyBullets[i];
    b.x += b.vx;
    b.y += b.vy;
    ctx.drawImage(enemyBulletImg, b.x, b.y, b.width, b.height);

    // Check collision with player
    if (
      b.x < player.x + player.width &&
      b.x + b.width > player.x &&
      b.y < player.y + player.height &&
      b.y + b.height > player.y
    ) {
      enemyBullets.splice(i, 1);
      player.hp--;
      shakeTimer = 120;
      updatePlayerImage(player);
      audio.playShieldDown();

      if (player.hp <= 0) {
              setGameOver(true);
              timerDisplay.classList.remove("pulsing");
              document.getElementById("startScreen").style.display = "flex";
              document.getElementById("startScreen").innerHTML = `<h1>Game Over! You Died SheeTy!!</h1><p>Score: ${getScore()}</p><p>High Score: ${getHighScore()}</p><p>Level: ${getLevel()}</p><button data-restart>Restart</button>`;
      }
    }

    if (b.y > canvas.height) {
      enemyBullets.splice(i, 1);
    }
  }
}