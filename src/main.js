// Entry point: mounts the globe, loads the flights, wires the UI, and runs the
// frame loop. Each concern lives in its own module:
//
//   state.js        shared state (data, filters, camera, scene, reveal)
//   data.js         loading flights.json + filtering
//   scene.js        filtered flights → cobe markers/arcs + route data
//   globe.js        cobe mount, layout, intro reveal
//   camera.js       intro spin-in, fly-to, auto-rotation, zoom
//   geo.js          cobe-matching projection math
//   overlay.js      2D canvas: pulses, home halo, upcoming arcs
//   selection.js    hit-testing + route/airport cards
//   panels.js       Insights + All flights panels
//   controls.js     color mode, years, airline legend, HUD toggles
//   interaction.js  drag / click / zoom input
//   stats.js        headline numbers
//   starfield.js    background stars
//   og.js           share-image composer (#og)
import { scene, isMobile } from './state.js';
import { appEl, statsEl } from './dom.js';
import { loadFlights } from './data.js';
import { updateScene } from './scene.js';
import { mountGlobe, updateGlobe, applyScene, revealIfReady, layoutGlobe } from './globe.js';
import { startIntro, stepIntro, stepFlight, stepSpin, setZoom } from './camera.js';
import { drawOverlay } from './overlay.js';
import { dropStaleSelection, positionTooltip } from './selection.js';
import { setupPanels, refreshPanel } from './panels.js';
import { renderControls, setupToggles } from './controls.js';
import { setupInteraction } from './interaction.js';
import { updateStats } from './stats.js';
import { makeStarfield, driftStars } from './starfield.js';
import { OG, prepareOg, maybeComposeOg } from './og.js';

// Re-derive everything shown from the current filters.
function rebuild() {
  const { flights, markers, arcs } = updateScene();
  applyScene({ markers, arcs });
  updateStats(flights, markers.length);
  dropStaleSelection();
  refreshPanel();
}

function startLoop(starTile) {
  const frame = () => {
    const now = performance.now();
    revealIfReady(stepIntro(now));
    stepFlight(now);
    stepSpin(now);
    driftStars();
    updateGlobe();
    drawOverlay();
    maybeComposeOg(now, starTile);
    if (scene.selected) positionTooltip(); // keep the card glued to the dot as it spins
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function init() {
  layoutGlobe();
  window.addEventListener('resize', layoutGlobe);
  const starTile = makeStarfield();
  if (OG) prepareOg();
  if (isMobile()) setZoom(1.45);
  startIntro();
  mountGlobe([], []); // draw the bare globe right away; data fills it in
  requestAnimationFrame(() => requestAnimationFrame(() => appEl.classList.add('globe-on')));
  startLoop(starTile);
  setupInteraction();

  try {
    await loadFlights();
  } catch {
    statsEl.textContent = 'Couldn’t load flights.';
    appEl.classList.add('ready');
    return;
  }

  renderControls(rebuild);
  setupPanels();
  setupToggles(rebuild);
  rebuild();
}

init();
