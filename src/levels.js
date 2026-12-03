import { getLevel } from './state.js';

export function updateBackground() {
  const level = Math.min(6, Math.max(1, getLevel()));
  document.body.style.backgroundImage = `url('/Levels/stage${level}.svg')`;
}
