// A 600px tile of faint stars behind the globe, drifting a little as it turns.
import { starsEl } from './dom.js';
import { cam } from './state.js';

const TILE = 600;

// Seeded so it's the same on every load. Returns the tile canvas (the share
// image reuses it).
export function makeStarfield() {
  const dpr = 2;
  const c = document.createElement('canvas');
  c.width = c.height = TILE * dpr;
  const ctx = c.getContext('2d');
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 150; i++) {
    const x = rand() * TILE, y = rand() * TILE;
    const big = rand() < 0.08;
    const r = big ? 0.9 + rand() * 0.5 : 0.35 + rand() * 0.45;
    const a = big ? 0.55 + rand() * 0.3 : 0.12 + rand() * 0.4;
    const tint = rand() < 0.3 ? '190,210,255' : '255,255,255';
    ctx.fillStyle = `rgba(${tint},${a})`;
    ctx.beginPath();
    ctx.arc(x * dpr, y * dpr, r * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
  starsEl.style.backgroundImage = `url(${c.toDataURL()})`;
  return c;
}

// Stars drift with the globe for depth (wrapped to the tile).
export function driftStars() {
  const sx = (((-cam.phi * 60) % TILE) + TILE) % TILE;
  const sy = (((cam.theta * 40) % TILE) + TILE) % TILE;
  starsEl.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
}
