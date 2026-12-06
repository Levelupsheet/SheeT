// UI.js - handles score display and game over screen

import {finishPractice,practiceLabel} from './practice-run.js';
import { getScore, getHighScore } from './meteors.js';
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
  const highScore = getHighScore();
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
    document.getElementById("startScreen").innerHTML = `<h1>You WON! Good Jeb SheeTy!</h1><p>Score: ${score}</p><p>${practiceLabel()}: ${highScore}</p><p>Level: ${currentLevel}</p><button data-restart>Restart</button>`;
    void finishPractice(score,currentLevel,'completed');
  }

  const display = document.getElementById("scoreDisplay");
  const text = `Score: ${score} | ${practiceLabel()}: ${highScore} | Level: ${currentLevel}`;
  if (display.textContent !== text) display.textContent = text;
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



export function updateHealthBar(player, maxHP = 20, maxBarWidth = 300) {
  if (!player || typeof player.hp === 'undefined') return;
  const bar = document.getElementById('healthBar');
  const container = document.getElementById('healthBarContainer');
  const percent = Math.max(0, player.hp / (player.maxHP || maxHP));

  // Update fill bar
  const fillWidth = percent * (maxBarWidth - 10); // subtract padding/margin if needed
  if (bar.style.width !== fillWidth + "px") bar.style.width = fillWidth + "px";

  // Update border container width
  const containerWidth = Math.max(percent * maxBarWidth, 50);
  if (container.style.width !== containerWidth + "px") container.style.width = containerWidth + "px";

  // Color logic
  let barColor = "#00ff00";
  if (percent <= 0.35) {
    const strobe = Math.floor(Date.now() / 100) % 2 === 0;
    barColor = strobe ? "#ff0000" : "#880000";
  } else if (percent <= 0.7) {
    barColor = "#ffa500";
  }

  const color = barColor === "#00ff00" ? "rgb(0, 255, 0)" : barColor === "#ffa500" ? "rgb(255, 165, 0)" : barColor === "#ff0000" ? "rgb(255, 0, 0)" : "rgb(136, 0, 0)";
  if (bar.style.backgroundColor !== color) bar.style.backgroundColor = color;
}