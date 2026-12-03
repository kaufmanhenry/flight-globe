// The cobe globe: mounting, layout, per-frame camera updates, and the intro
// reveal that lands arcs + stats once the spin-in is far enough along.
import createGlobe from 'cobe';
import { cam, reveal, isMobile } from './state.js';
import { appEl, canvas, hudEl, controlsEl, filtersToggle } from './dom.js';
import { ARC_HEIGHT } from './geo.js';
import { countUpStats } from './stats.js';

const REVEAL_AT = 0.4; // fraction of the intro after which the arcs may land
let globe = null;

export function mountGlobe(markers, arcs) {
  if (globe) globe.destroy();
  globe = createGlobe(canvas, {
    devicePixelRatio: 2,
    // Pass the CSS layout size; cobe sets the backing store to width × dpr.
    // (Must NOT pass canvas.width here — cobe mutates it, and feeding it back
    // each frame doubles the buffer every frame → runaway re-render.)
    width: canvas.offsetWidth,
    height: canvas.offsetHeight,
    phi: cam.phi,
    theta: cam.theta,
    dark: 1,
    diffuse: 1.2,
    mapSamples: 22000, // finer dot grid reads as more detailed land
    mapBrightness: 6,
    baseColor: [0.24, 0.29, 0.42], // a touch bluer, to sit in the atmosphere
    markerColor: [1, 0.82, 0.38],
    glowColor: [0.12, 0.18, 0.34], // matches the CSS rim glow
    arcColor: [0.55, 0.70, 1],
    arcWidth: 0.45,
    arcHeight: ARC_HEIGHT,
    markerElevation: 0,
    markers,
    arcs,
  });
}

// Per frame: follow the camera and the canvas's layout size.
export function updateGlobe() {
  if (globe) globe.update({ phi: cam.phi, theta: cam.theta, width: canvas.offsetWidth, height: canvas.offsetHeight });
}

// New markers + arcs; held until the reveal if the intro is still running.
export function applyScene(layers) {
  if (reveal.done) globe.update(layers);
  else reveal.pendingScene = layers;
}

export function revealIfReady(introK) {
  if (reveal.done || !reveal.pendingScene || introK < REVEAL_AT) return;
  reveal.done = true;
  reveal.at = performance.now();
  globe.update(reveal.pendingScene);
  reveal.pendingScene = null;
  appEl.classList.add('ready');
  if (reveal.pendingStats) countUpStats(reveal.pendingStats);
}

// Center the globe in the space the chrome leaves free: left of the panels on
// desktop; between the HUD and the Filters button on phones.
export function layoutGlobe() {
  const W = window.innerWidth, H = window.innerHeight;
  let left = 0, right = W, top = 0, bottom = H;
  const mobile = isMobile();
  if (mobile) {
    top = hudEl.getBoundingClientRect().bottom + 8;
    bottom = filtersToggle.getBoundingClientRect().top - 8;
  } else {
    right = controlsEl.getBoundingClientRect().left - 16;
    // Keep clear of the headline block; the round globe can tuck its upper
    // edge partway under it, so only reserve part of the HUD's height.
    top = hudEl.getBoundingClientRect().bottom * 0.55;
  }
  const size = Math.min(right - left, bottom - top) * (mobile ? 1 : 0.86);
  const root = document.documentElement.style;
  root.setProperty('--globe-x', `${(left + right) / 2}px`);
  root.setProperty('--globe-y', `${(top + bottom) / 2}px`);
  root.setProperty('--globe-size', `${Math.round(Math.min(size, 780))}px`);
}
