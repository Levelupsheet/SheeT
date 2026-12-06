// UI.js - handles score display and game over screen

import {updateFlightHud,updateFlightArmor} from './flight-hud.js';
import {finishPractice} from './practice-run.js';
import { getScore } from './meteors.js';
import { nextCampaignLevel } from './campaign.js';


export const maxHP = 20;
export const maxBarWidth = 300;

export function updateScore(
  levelRef,
  level,
  maxLevel,
  bossRef,
  gameOverCallback,
  updateBackground,
  timePowerupsSpawnedRef,
  timePowerup, 
  canvas,
  bossImage
) {
  const score = getScore();                // ✅ NOW INSIDE FUNCTION
  
  let currentLevel = levelRef.value;

  const next = nextCampaignLevel(currentLevel, score, maxLevel);
  if (next !== currentLevel) {
    currentLevel = next;
    levelRef.value = currentLevel;

    timePowerupsSpawnedRef.timePowerupsSpawned = 0;
    timePowerup.spawnTime = Date.now() + 10000 + Math.random() * 5000;
    updateBackground(currentLevel);


  }

  if (score >= 2000 && !bossRef.value) {
    gameOverCallback();
    document.body.classList.remove("playing");
    document.getElementById("startScreen").style.display = "flex";
    
    void finishPractice(score,currentLevel,'completed');
  }

  updateFlightHud(score,currentLevel);
}


export function drawHealthBar(canvas, ctx, player) {
  const barWidth = 200;
  const barHeight = 25;
  const x = 20;
  const y = canvas.height - 50;

  // Background
  ctx.fillStyle = "#222";
  ctx.fillRect(x, y, barWidth, barHeight);

  // Calculate health ratio
  const healthPercent = player.hp / player.maxHP;

  // Determine color
  let barColor = "#00ff00"; // Green by default

  if (healthPercent <= 0.35) {
    // Strobe red
    const strobe = Math.floor(Date.now() / 100) % 2 === 0;
    barColor = strobe ? "#ff0000" : "#880000";
  } else if (healthPercent <= 0.7) {
    barColor = "#ffa500"; // Orange
  }

  // Fill bar
  ctx.fillStyle = barColor;
  ctx.fillRect(x, y, barWidth * healthPercent, barHeight);

  // Border
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, barWidth, barHeight);

  // Text
  ctx.fillStyle = "#ffffff";
  ctx.font = "18px Orbitron";
  ctx.fillText(`HP: ${player.hp}/${player.maxHP}`, x + 5, y + 18);
}



export function updateHealthBar(player, maxHP = 20) {
 if (!player || typeof player.hp === 'undefined') return;
 updateFlightArmor(player.hp,player.maxHP||maxHP);
}
