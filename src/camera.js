// Camera motion: the spin-in intro, flying to a selection, idle auto-rotation
// and zoom.
import { cam, scene, reducedMotion } from './state.js';
import { DEG, HOME, THETA_MAX } from './geo.js';
import { canvas, plannedCanvas } from './dom.js';

const SPIN_SPEED = 0.0032;
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 3;

// ─── Intro ───────────────────────────────────────────────────────────────────
// The globe mounts before the data arrives and spins in to Boston; arcs, stats
// and panels are revealed as it settles (see revealIfReady in globe.js).
export function startIntro() {
  if (reducedMotion) {
    cam.phi = HOME.phi;
    cam.theta = HOME.theta;
    return;
  }
  cam.intro = { t0: performance.now(), dur: 3000, from: [HOME.phi - 2.6, 0.05] };
  [cam.phi, cam.theta] = cam.intro.from;
}

// Advances the intro; returns its progress 0–1 (1 once it's over).
export function stepIntro(now) {
  const intro = cam.intro;
  if (!intro) return 1;
  const k = Math.min(1, (now - intro.t0) / intro.dur);
  const e = 1 - (1 - k) ** 4; // easeOutQuart: quick spin that settles on Boston
  cam.phi = intro.from[0] + (HOME.phi - intro.from[0]) * e;
  cam.theta = intro.from[1] + (HOME.theta - intro.from[1]) * e;
  if (k === 1) {
    cam.intro = null;
    cam.spinHoldUntil = now + 2000; // linger on Boston before auto-rotating
  }
  return k;
}

// ─── Fly-to ──────────────────────────────────────────────────────────────────
// Clicking a route or airport eases the camera to center it (shortest way
// round); auto-rotation holds while something is selected.
export function flyTo(lat, lng) {
  const goal = 1.5 * Math.PI - lng * DEG;
  const d = ((((goal - cam.phi) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const to = [cam.phi + d, Math.max(-THETA_MAX, Math.min(THETA_MAX, lat * DEG))];
  if (reducedMotion) {
    [cam.phi, cam.theta] = to;
    return;
  }
  cam.intro = null;
  cam.flight = { t0: performance.now(), dur: 1100, from: [cam.phi, cam.theta], to };
}

export function stepFlight(now) {
  const flight = cam.flight;
  if (!flight) return;
  const k = Math.min(1, (now - flight.t0) / flight.dur);
  const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; // easeInOutCubic
  cam.phi = flight.from[0] + (flight.to[0] - flight.from[0]) * e;
  cam.theta = flight.from[1] + (flight.to[1] - flight.from[1]) * e;
  if (k === 1) cam.flight = null;
}

// ─── Auto-rotation ───────────────────────────────────────────────────────────
// Spins when idle (unless paused), easing in/out rather than snapping.
export function stepSpin(now) {
  const idle = !cam.intro && !cam.flight && !scene.selected && cam.pointer === null;
  const target = idle && cam.spinning && now > cam.spinHoldUntil ? SPIN_SPEED : 0;
  cam.spinVel += (target - cam.spinVel) * 0.03;
  if (!cam.intro && !cam.flight) cam.phi += cam.spinVel;
}

// ─── Zoom ────────────────────────────────────────────────────────────────────
export function setZoom(z) {
  cam.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  canvas.style.transform = plannedCanvas.style.transform = `translate(-50%, -50%) scale(${cam.zoom})`;
  document.documentElement.style.setProperty('--zoom', cam.zoom); // atmosphere follows
}
