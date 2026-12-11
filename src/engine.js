import {shipLoadout} from './abyss-loadout.js';
// engine.js (core game logic)

import {authorityPreviewAllowed,runAuthority} from './authority-client.js';
import {beginPractice,finishPractice,practiceLabel,abandonPractice} from './practice-run.js';
import { applyGravityPull, gravityCore } from './gravity.js';
import { stage3d } from './render3d.js';
import { updateBackground } from './levels.js';
import { getSelectedShip, selectedShip, isShipAccountSignedIn } from './shipSelector.js';
import { updateScore, updateHealthBar, maxBarWidth, maxHP } from './UI.js';
import { baseHp, handleMovement, resizePlayfield, clampPlayer, getAmmo, setAmmo, configureAmmo, maxAmmo, ammo, canvas, ctx, shakeTimer, setShakeTimer, shakeTimerRef, stopBackgroundMusic, level, levelRef, getLevel, setLevel, getTimeLeft, setTimeLeft, timePowerupsSpawned, timePowerup, powerup, hudState } from './state.js';
import { playerImg, player, setPlayerShipImage } from './playerimg.js';
import * as audio from './audio.js';
import { playBackgroundMusic } from './audio.js';
import { drawPowerup, drawTimePowerup, initPowerups, updatePowerupState, upgraded, upgradeEndTime, checkUpgradeTimeout } from './powerups.js';
import { bullets, bulletImg, upgradedBulletImg, enemyBullets, enemyBulletImg, bulletImageRed, bulletImageGreen, currentBulletImage, setBulletImg, updateAmmoDisplay } from './Bullets.js';
import {
  meteors,
  setMeteorState,
  spawnMeteor,
  drawMeteors,
  spawnFragments,
  updateMeteorAttacks, 
  addScore, getScore, getHighScore, setMeteorLevelRef
} from './meteors.js';


(function () {


const BossImagesByHP = {
  300: new Image(),
  200: new Image(),
  100: new Image(),
  50: new Image()
};


BossImagesByHP[300].src = "/Sprites/enemyGreen5.png";     // Full HP
BossImagesByHP[200].src = "/Sprites/enemyBlue5.png";     // Slight damage
BossImagesByHP[100].src = "/Sprites/enemyRed5.png";        // Heavy damage
BossImagesByHP[50].src = "/Sprites/enemyBlack5.png";   // Critical



let boss = null;
const bossImage = new Image();
bossImage.src = "/Sprites/enemyBlack5.png";
    
let gameStarted = false;
let leaving=false;
let gameOver = false;
let score = 0;
let timerInterval = null;
let flashRed = false;
let flashTimer = 0;

    const maxLevel = 6;

    let BossImg = BossImagesByHP[300];

    
const fragmentImg = new Image();
fragmentImg.src = "/Sprites/meteorGrey_tiny1.png";
const brownFragmentImg = new Image();
brownFragmentImg.src = "/Sprites/meteorBrown_tiny1.png";
    const explosionImg = new Image();
    explosionImg.src = "/Sprites/Blank.png";

    




    
    


    function drawBullets() {
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.y -= b.speed;
        if (b.y + b.height < 0) { bullets.splice(i, 1); continue; }
        if (currentBulletImage.complete && currentBulletImage.naturalWidth) {
          ctx.drawImage(currentBulletImage, b.x, b.y, b.width, b.height);
        }
      }
    }


function drawBoss() {
  if (!boss) return;

  // Move boss side-to-side
  boss.x += boss.dx;
  if (boss.x < 0 || boss.x + boss.width > canvas.width) boss.dx *= -1;

if (boss) {
  updateBossImage(boss.hp);
  ctx.drawImage(BossImg, boss.x, boss.y, boss.width, boss.height);
  // === Boss Health Bar ===
const barWidth = boss.width;
const barHeight = 10;
const barX = boss.x;
const barY = boss.y - 15; // position above boss
const healthPercent = boss.hp / 300;

// Background
ctx.fillStyle = "#222";
ctx.fillRect(barX, barY, barWidth, barHeight);

// Fill
let barColor = "#00ff00";
if (boss.hp <= 100) {
  barColor = "#ff0000"; // red if critical
} else if (boss.hp <= 200) {
  barColor = "#ffa500"; // orange for mid HP
}

ctx.fillStyle = barColor;
ctx.fillRect(barX, barY, barWidth * healthPercent, barHeight);

// Border
ctx.strokeStyle = "#fff";
ctx.strokeRect(barX, barY, barWidth, barHeight);
}

  // Fire bullets at the player every 1s
  if (Date.now() - boss.lastShotTime > 1000) {
    const dx = (player.x + player.width / 2) - (boss.x + boss.width / 2);
    const dy = (player.y + player.height / 2) - (boss.y + boss.height);
    const mag = Math.sqrt(dx * dx + dy * dy);
    const speed = 4;
    const vx = (dx / mag) * speed;
    const vy = (dy / mag) * speed;

    enemyBullets.push({
      x: boss.x + boss.width / 2 - 5,
      y: boss.y + boss.height,
      width: 10,
      height: 20,
      vx, vy
    });

    audio.playLaser();
    boss.lastShotTime = Date.now();
  }

  // Bullet collision with boss
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (
      b.x < boss.x + boss.width &&
      b.x + b.width > boss.x &&
      b.y < boss.y + boss.height &&
      b.y + b.height > boss.y
    ) {
      bullets.splice(i, 1);
      boss.hp -= 1;
      addScore(1);
      refreshScore();
      getLevel();
      ctx.drawImage(explosionImg, b.x, b.y, 30, 30);
      audio.playExplosion();

      if (boss.hp <= 0) {
        boss = null;
        gameOver = true;
        document.body.classList.remove("playing");
      document.getElementById("startScreen").style.display = "flex";
        
        void finishPractice(getScore(),Math.max(1,Math.min(6,Number(getLevel())||1)),'completed');
        return;
      }
    }
  }
}

function refreshScore() {
  updateScore(levelRef, level, maxLevel, { value: boss },
    () => { gameOver = true; }, updateBackground, hudState, timePowerup, canvas, bossImage);
}

function spawnBoss() {
  boss = {
    x: canvas.width / 2 - 100,
    y: 50,
    width: 200,
    height: 120,
    hp: 300,
    dx: 2,
    lastShotTime: Date.now()
  };
}

    function gameLoop() {
      
      
ctx.clearRect(0, 0, canvas.width, canvas.height);
if (gameOver) { document.body.classList.remove('playing'); return; }
handleMovement(canvas, player);
checkCollisions();
if (gameOver) return;
      drawPlayer();
      drawBullets();
      drawMeteors(ctx, baseHp);
refreshScore();
      getLevel();
      if (levelRef.value === 6 && !boss) {
  spawnBoss();
}
      drawBoss();
      applyGravityPull(canvas, player, levelRef, updateHealthBar, audio.playShieldDown, val => shakeTimer = val);
      if(player.hp<=0){
        gameOver=true;clearInterval(timerInterval);stopBackgroundMusic();
        void finishPractice(getScore(),Math.max(1,Math.min(6,Number(getLevel())||1)),'death');return;
      }
      clampPlayer(canvas, player);
      drawEnemyBullets(ctx, canvas, player);
requestAnimationFrame(gameLoop);
    }

    setInterval(() => {
      if (gameStarted && !gameOver) spawnMeteor(player.x, player.y, levelRef);
    }, 1000);

const shootingEnemies = ["/Sprites/enemyGreen2.png", "/Sprites/enemyBlack3.png", "/Sprites/enemyBlack4.png"];


setInterval(() => {
  if (gameStarted && !gameOver && levelRef.value >= 4) {
    meteors.forEach(m => {
      if (!m.lastShotTime) m.lastShotTime = Date.now();
      if (shootingEnemies.some(name => m.img.src.includes(name))) {
        if (Date.now() - m.lastShotTime > 2000) {
            const dx = (player.x + player.width / 2) - (m.x + m.width / 2);
            const dy = (player.y + player.height / 2) - (m.y + m.height);
            const magnitude = Math.sqrt(dx * dx + dy * dy);
            const speed = 4;
            const vx = (dx / magnitude) * speed;
            const vy = (dy / magnitude) * speed;
          enemyBullets.push({
            x: m.x + m.width / 2 - 4,
            y: m.y + m.height,
            width: 8,
            height: 16,
            vx: vx,
            vy: vy
          });
          m.lastShotTime = Date.now();
          audio.playLaser();
        }
      }
    });
  }
}, 100);
 // check more often, but shoot every 5s per Enemey

  const startButton = document.getElementById("startButton");

startButton.addEventListener('click', async () => {
  if(startButton.disabled||gameStarted)return;
  leaving=false;
  if(authorityPreviewAllowed()){startButton.disabled=true;try{await runAuthority();}catch(e){startButton.disabled=false;document.getElementById('ship-account-status').textContent='Verified flight unavailable. Retry.';}return;}
  audio.prepareSoundEffects();
  const ship=getSelectedShip();
  if(!ship){document.getElementById('result').textContent='Confirm a ship first.';return;}
  startButton.disabled=true;startButton.textContent='Starting…';
  const signedIn=isShipAccountSignedIn();
  try{
    const loadout=shipLoadout(ship.color);player.maxHP=loadout.armor;player.hp=loadout.armor;configureAmmo(loadout.ammo);
    // Decode first so a failed image cannot create a dangling database session.
    await setPlayerShipImage(ship.image);
    if(document.hidden||leaving)return;
    const best=await beginPractice(signedIn);
    if(document.hidden||leaving){abandonPractice();return;}
    document.getElementById("startScreen").style.display="none";
    document.getElementById('previousClaimsBox').style.display='none';
    setMeteorState(level, true, 0, best, !signedIn);
    gameOver=false;gameStarted=true;
    document.body.classList.add('playing');
    document.getElementById('flightControls').hidden=false;
    resizePlayfield();
    player.x=(canvas.width-player.width)/2;player.y=canvas.height-player.height-40;
    clampPlayer(canvas,player);
    playBackgroundMusic();updateBackground(level);refreshScore();getLevel();startTimer();updateAmmoDisplay();gameLoop();
  }catch(e){
    console.error('Abyss startup failed',e);
    gameOver=true;gameStarted=false;clearInterval(timerInterval);abandonPractice();
    document.body.classList.remove('playing');document.getElementById('flightControls').hidden=true;
    document.getElementById('startScreen').style.display='flex';
    document.getElementById('ship-account-status').textContent='Could not start. Tap Start Game to retry.';
  }finally{if(!gameStarted){startButton.disabled=false;startButton.textContent='Start Game';}}
});

// Explicitly terminate the current run on navigation or backgrounding.
function leavePractice(){
 leaving=true;
 if(!gameStarted){abandonPractice();return;}
 if(gameOver)return;
 gameOver=true;clearInterval(timerInterval);abandonPractice();stopBackgroundMusic();
 document.body.classList.remove('playing');document.getElementById('flightControls').hidden=true;
 const screen=document.getElementById('startScreen');screen.style.display='flex';
 screen.innerHTML='<h1>Session ended</h1><p>Start a new run.</p><button data-restart>Restart</button>';
}
window.addEventListener('pagehide',leavePractice);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leavePractice();});

function startTimer() {
  document.getElementById("timerText").innerText = `Time: ${getTimeLeft()}`;
  timerInterval = setInterval(() => {
    if (!gameStarted || gameOver) {
      clearInterval(timerInterval);
      return;
    }

    setTimeLeft(getTimeLeft() - 1);
    document.getElementById("timerText").innerText = `Time: ${getTimeLeft()}`;
    const timerDisplay = document.getElementById("timerText");
if (getTimeLeft() <= 15) {
  timerDisplay.classList.add("pulsing");
} else {
  document.getElementById("timerText").classList.remove("pulsing");
}

    if (getTimeLeft() <= 0) {
      clearInterval(timerInterval);
      gameOver = true;
      stopBackgroundMusic();
      document.getElementById("timerText").classList.remove("pulsing");
      document.body.classList.remove("playing");
      document.getElementById("startScreen").style.display = "flex";
      
        void finishPractice(getScore(),Math.max(1,Math.min(6,Number(getLevel())||1)),'timeout');
    }
  }, 1000);
}


function updateBossImage(bossHP) {
  if (bossHP >= 300) BossImg = BossImagesByHP[300];
  else if (bossHP >= 200) BossImg = BossImagesByHP[200];
  else if (bossHP >= 100) BossImg = BossImagesByHP[100];
  else if (bossHP > 0) BossImg = BossImagesByHP[50];
}

function checkCollisions() {
  for (let mi = meteors.length - 1; mi >= 0; mi--) {
    const m = meteors[mi];
    if (
      player.x < m.x + m.width &&
      player.x + player.width > m.x &&
      player.y < m.y + m.height &&
      player.y + player.height > m.y
    ) {
      meteors.splice(mi, 1);
      player.hp--;
      setShakeTimer(9);
      updateHealthBar(player, maxHP, maxBarWidth);
      getSelectedShip();
      audio.playShieldDown();
      if (player.hp <= 0) {
        gameOver = true;
        document.getElementById("timerText").classList.remove("pulsing");
        document.body.classList.remove("playing");
      document.getElementById("startScreen").style.display = "flex";
        
        void finishPractice(getScore(),Math.max(1,Math.min(6,Number(getLevel())||1)),'death');
      }
    }
  }
}

function drawPlayer() {
  if (!playerImg || !playerImg.complete) return;
  let offsetX = 0, offsetY = 0;
  if (shakeTimerRef.value > 0) {
    offsetX = Math.random() * 10 - 5;
    offsetY = Math.random() * 10 - 5;
    shakeTimerRef.value--;
  }
  const drawX = player.x + offsetX;
  const drawY = player.y + offsetY;

  // Draw the player ship
  ctx.drawImage(playerImg, drawX, drawY, player.width, player.height);

    // === Layout constants ===
  const iconSize = 16;
  const spacing = 4;
  const hpBarWidth = player.width - iconSize - spacing;
  const hpBarHeight = 10;
  const timeBarHeight = 6;

  // === HP Bar with strobe effect ===
  const hpBarX = drawX + iconSize + spacing;
  const hpBarY = drawY + player.height + spacing;
  const healthPercent = player.hp / player.maxHP;

  let barColor = "#00ff00"; // Default: green
  if (healthPercent <= 0.35) {
    const strobe = Math.floor(Date.now() / 100) % 2 === 0;
    barColor = strobe ? "#ff0000" : "#880000";
  } else if (healthPercent <= 0.7) {
    barColor = "#ffa500"; // Orange
  }

  // Background
  ctx.fillStyle = "#222";
  ctx.fillRect(hpBarX, hpBarY, hpBarWidth, hpBarHeight);

  // Fill
  ctx.fillStyle = barColor;
  ctx.fillRect(hpBarX, hpBarY, hpBarWidth * healthPercent, hpBarHeight);

  // Border
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(hpBarX, hpBarY, hpBarWidth, hpBarHeight);

  // 🛡️ Icon
  ctx.font = `${iconSize}px Orbitron`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText("🛡️", drawX, hpBarY + hpBarHeight);

  // === Time Bar with same styling ===
  const timeBarX = drawX + iconSize + spacing;
  const timeBarY = hpBarY + hpBarHeight + spacing;
  const timePercent = Math.min(getTimeLeft() / 100, 1);

  let timeColor = "#ffcc00";
  if (getTimeLeft() <= 15) {
    const pulse = Math.floor(Date.now() / 250) % 2 === 0;
    timeColor = pulse ? "#ff0000" : "#aa0000";
  }

  ctx.fillStyle = "#222";
  ctx.fillRect(timeBarX, timeBarY, hpBarWidth, timeBarHeight);

  ctx.fillStyle = timeColor;
  ctx.fillRect(timeBarX, timeBarY, hpBarWidth * timePercent, timeBarHeight);

  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(timeBarX, timeBarY, hpBarWidth, timeBarHeight);

  // ⏱️ Icon
  ctx.font = `${iconSize}px Orbitron`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText("⏱️", drawX, timeBarY + timeBarHeight);
}

function startGame() {
    if (typeof gameLoop === 'function') {
        score = 0;
        level = 0;
        gameOver = false;
        initPowerups(canvas.width, hudState, ctx, canvas);
        drawPowerup(ctx, canvas, player);
        drawTimePowerup({
  ctx,
  canvas,
  player,
  level,
  updateHealthBar,
  audio,
  hudState,
  timePowerup,
  maxHP
});
        updateHealthBar(player, maxHP, maxBarWidth);
        updateAmmoDisplay();

        checkUpgradeTimeout();
        requestAnimationFrame(gameLoop);
    } else {
        console.warn('gameLoop() function not found.');
    }
}
let originalGameLoop = gameLoop;
gameLoop = function () {
    if (gameOver) { document.body.classList.remove('playing'); return; }
    originalGameLoop();
    if (gameOver) { document.body.classList.remove('playing'); return; }
    drawPowerup(ctx, canvas, player);
    drawTimePowerup({
  ctx,
  canvas,
  player,
  level,
  updateHealthBar,
  audio,
  hudState,
  timePowerup,  // <-- if you're managing it via state
  maxHP
});
    updateHealthBar(player, maxHP, maxBarWidth);

    updateAmmoDisplay();
    checkUpgradeTimeout();
    present();
};

// Hand the finished frame to the 3D stage. Presentation only.
powerup.kind = 'ammo'; timePowerup.kind = 'time';
function present() {
  if (!stage3d.active) return;
  const stage = levelRef.value;
  stage3d.frame({
    width: canvas.width, height: canvas.height, stage, upgraded,
    player: { x: player.x, y: player.y, width: player.width, height: player.height, image: playerImg.src, hp: player.hp, maxHP: player.maxHP, time: getTimeLeft(), bars: true },
    enemies: meteors, bullets, enemyBullets, boss,
    powerups: [powerup, timePowerup].filter(item => item.active),
    core: stage === 3 || stage === 6 ? gravityCore(canvas, document.getElementById('levelBackdrop'), document.getElementById('levelVideo'), stage) : null,
    burnX: stage === 4 ? canvas.width * .82 : undefined
  });
}



function drawEnemyBullets(ctx, canvas, player) {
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
      setShakeTimer(9);
      audio.playShieldDown();

      if (player.hp <= 0) {
        gameOver = true;
        stopBackgroundMusic();
        document.getElementById("timerText").classList.remove("pulsing");
        document.body.classList.remove("playing");
      document.getElementById("startScreen").style.display = "flex";
        
        void finishPractice(getScore(),Math.max(1,Math.min(6,Number(getLevel())||1)),'death');
      }
    }

    if (b.y > canvas.height) {
      enemyBullets.splice(i, 1);
    }
  }
}




})();

document.getElementById('startScreen').addEventListener('click', event => {
  if (event.target.closest('button[data-restart]')) location.reload();
});

