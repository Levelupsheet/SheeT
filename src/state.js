// state.js

import { bullets, updateAmmoDisplay } from './Bullets.js';
import * as audio from './audio.js';
import { upgraded } from './powerups.js';
import { player } from './playerimg.js';
import { createGamepadFire } from './gamepad-fire.js';

import { stage3d } from './render3d.js';

export const canvas = document.getElementById("gameCanvas");
const surface = canvas.getContext("2d");
const silent = () => {};
// While the 3D stage is drawing, the engine's 2D draw calls are ignored. If WebGL
// is unavailable or lost, the same calls reach the original canvas unchanged.
export const ctx = stage3d.active ? new Proxy(surface, {
  get(target, name) {
    if (stage3d.active) return silent;
    const value = target[name];
    return typeof value === 'function' ? value.bind(target) : value;
  },
  set(target, name, value) { if (!stage3d.active) target[name] = value; return true; }
}) : surface;
export function resizePlayfield() {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}
resizePlayfield();

export let timePowerup = {
  x: Math.random() * canvas.width,
  y: -50,
  width: 32,
  height: 32,
  image: new Image(),
  active: false,
  spawnTime: Date.now() + 20000 + Math.random() * 15000 
};
timePowerup.image.src = "/Sprites/powerupGreen_star.png";

export const hudState = {
  timeLeft: 100,
  timePowerupsSpawned: 0,
  maxTimePowerupsPerLevel: 3 // or whatever you want
};


export let powerup = {
    x: Math.random() * canvas.width,
    y: -50,
    width: 32,
    height: 32,
    image: new Image(),
    active: false,
    spawnTime: Date.now() + 10000 + Math.random() * 10000
};
powerup.image.src = "/Sprites/powerupBlue_bolt.png";


export function getTimeLeft() {
  return hudState.timeLeft;
}
export function setTimeLeft(value) {
  hudState.timeLeft = Math.min(value, 999);
}

export let baseHp = 100;
export function setBaseHp(value) {
  baseHp = value;
}
export let timeLeft = 100; // in seconds
export let timerInterval = null;
export let shakeTimer = 0;
export let timePowerupsSpawned = 0;
export let maxTimePowerupsPerLevel = 2; // Change as needed
export let level = 1;
export let gameStarted = false;
export let gameOver = false;
export let backgroundMusic = null;
export let bulletUpgrade = "normal"; // "normal", "double", or "triple"
export const levelRef = { value: level };

export const shakeTimerRef = { value: 0 };

export function setShakeTimer(value) {
  shakeTimer = value;
  shakeTimerRef.value = value; // Keep in sync with reference object
}
export function setLevel(value) {
  level = value;
  levelRef.value = value; // Always keep them in sync
}

export function getLevel() {
  return levelRef.value;
}

export let ammo = 500;
export let maxAmmo = 500;
export function configureAmmo(capacity){maxAmmo=capacity;ammo=capacity;}

export function setAmmo(value) {
  ammo = Math.max(0,Math.min(maxAmmo,value));
}

export function getAmmo() {
  return ammo;
}
export function getPlayerImageSrc() {
  return playerImg.src;
}

export function stopBackgroundMusic() {
  audio.stopMusic();
  if (backgroundMusic) {
    backgroundMusic.pause();
    backgroundMusic.currentTime = 0; // Reset to start if needed
  }
}
let keys = {};
let touchTarget = null;
let steeringPointer = null;
const playing = () => document.body.classList.contains('playing');
const gamepadFire = createGamepadFire();
// iOS Safari can apply a double-tap or pinch gesture across HUD and canvas.
// Pointer events drive gameplay independently, so cancel touch defaults only
// while the game is running, leaving menus and accessibility zoom available.
for (const type of ['touchend','gesturestart','gesturechange','dblclick']) {
  document.addEventListener(type, event => {
    if (playing() && event.cancelable) event.preventDefault();
  }, { passive:false, capture:true });
}


document.addEventListener('keyup', e => { keys[e.code] = false; });
document.addEventListener('keydown', e => {
  if (!playing()) return;
  if (['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)) e.preventDefault();
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'].includes(e.code)) touchTarget = null;
  pressControl(e.code);
});

function pointAt(event) {
  const rect = canvas.getBoundingClientRect();
  // The 3D stage maps the touch through its camera on to the flight plane.
  touchTarget = stage3d.toGame(event.clientX, event.clientY) || {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height
  };
}
canvas.addEventListener('pointerdown', event => {
  if (!playing() || event.pointerType === 'mouse' || steeringPointer !== null) return;
  event.preventDefault();
  steeringPointer = event.pointerId;
  canvas.setPointerCapture(event.pointerId);
  pointAt(event);
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId !== steeringPointer) return;
  event.preventDefault();
  pointAt(event);
});
canvas.addEventListener('pointerup', event => {
  if (event.pointerId === steeringPointer) { pointAt(event); steeringPointer = null; }
});
for (const type of ['pointercancel','lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if (event.pointerId === steeringPointer) { steeringPointer = null; touchTarget = null; }
  });
}
for (const button of document.querySelectorAll('[data-flight]')) {
  const code = button.dataset.flight;
  button.addEventListener('pointerdown', event => {
    if (!playing()) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    if (code !== 'Space') touchTarget = null;
    pressControl(code);
  });
  button.addEventListener('click', event => { if (playing() && event.detail === 0) pressControl(code); });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    button.addEventListener(type, () => { keys[code] = false; });
  }
}
for (const element of [canvas, document.getElementById('flightControls')]) {
  element.addEventListener('contextmenu', event => event.preventDefault());
}
function clearControls() { keys = {}; touchTarget = null; steeringPointer = null; gamepadFire.reset(); }
window.addEventListener('blur', clearControls);
document.addEventListener('visibilitychange', clearControls);
function onResize() { resizePlayfield(); clearControls(); if (playing()) clampPlayer(canvas, player); }
window.addEventListener('resize', onResize);
window.visualViewport?.addEventListener('resize', onResize);

function pressControl(code) {
  keys[code] = true;

  if (code === "Space" && getAmmo() > 0) {
    if (upgraded && getAmmo() < 3) return;
    if (upgraded) {
      const centerX = player.x + player.width / 2;

    bullets.push({ x: centerX - 15, y: player.y, width: 10, height: 20, speed: 8 }); // Left
    // bullets.push({ x: centerX - 0,  y: player.y, width: 10, height: 20, speed: 8 }); // Center
    bullets.push({ x: centerX + 15, y: player.y, width: 10, height: 20, speed: 8 }); // Right

    setAmmo(getAmmo() - 3);
  } else {
    bullets.push({ x: player.x + player.width / 2 - 5, y: player.y, width: 10, height: 20, speed: 8 });
    setAmmo(getAmmo() - 1);
  }

    audio.playLaser();
    updateAmmoDisplay(ammo);
  }
}

export function handleMovement(canvas, player) {
  if (playing() && !document.hidden) {
    try {
      if (gamepadFire.poll(navigator.getGamepads?.() ?? [])) pressControl('Space');
    } catch { /* Gamepad access is optional and may be blocked by the browser. */ }
  }
  if (touchTarget) {
    const dx = touchTarget.x - player.width / 2 - player.x;
    const dy = touchTarget.y - player.height / 2 - player.y;
    const distance = Math.hypot(dx, dy);
    const step = Math.min(player.speed, distance);
    if (distance > 0) { player.x += dx / distance * step; player.y += dy / distance * step; }
    if (distance <= player.speed && steeringPointer === null) touchTarget = null;
  }
  if (keys["ArrowLeft"] || keys["KeyA"]) player.x -= player.speed;
  if (keys["ArrowRight"] || keys["KeyD"]) player.x += player.speed;
  if (keys["ArrowUp"] || keys["KeyW"]) player.y -= player.speed;
  if (keys["ArrowDown"] || keys["KeyS"]) player.y += player.speed;
  clampPlayer(canvas, player);
}

export function clampPlayer(canvas, player) {
  player.x = Math.max(0, Math.min(player.x, canvas.width - player.width));
  player.y = Math.max(0, Math.min(player.y, canvas.height - player.height - 28));
}
