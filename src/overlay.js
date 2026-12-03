// The 2D canvas laid over the globe: light pulses along flown routes, the home
// halo, and dashed arcs + rings for upcoming flights.
import { store, scene, reveal, reducedMotion } from './state.js';
import { canvas, plannedCanvas } from './dom.js';
import { projO, project, visible, HOME_CODE } from './geo.js';
import { rgbCss } from './colors.js';

const ctx = plannedCanvas.getContext('2d');
const DPR = 2;
let dashPhase = 0;

export function drawOverlay() {
  const W = canvas.offsetWidth * DPR;
  if (plannedCanvas.width !== W) plannedCanvas.width = plannedCanvas.height = W;
  ctx.clearRect(0, 0, W, W);
  if (!reveal.done) return; // land with the solid arcs
  drawPulses(W);
  drawHome(W);
  drawPlanned(W);
}

// Light pulses travelling along flown arcs: up to 3 per route (busier routes
// get more), both ways on round trips, fading in/out at the airports. Longer
// routes take longer to cross. Off under reduced motion.
function drawPulses(W) {
  if (reducedMotion) return;
  const now = performance.now() / 1000;
  const rad = 0.009 * W;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of scene.routes) {
    if (r.planned) continue;
    const n = Math.min(3, r.flights.length);
    const period = 2.4 + r.flights[0].miles / 1200; // seconds per crossing
    const light = r.color.map((v) => v + (1 - v) * 0.6);
    const last = r.pts.length - 1;
    for (let i = 0; i < n; i++) {
      let t = (now / period + r.phase + i / n) % 1;
      if (r.dir === 'back' || (r.dir === 'both' && i % 2)) t = 1 - t;
      const x = t * last, j = Math.min(last - 1, Math.floor(x)), f = x - j;
      const A = r.pts[j], B = r.pts[j + 1];
      const p = projO([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]);
      if (!visible(p)) continue;
      const fade = Math.sin(Math.PI * t);
      const px = p.nx * W, py = p.ny * W;
      const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, rgbCss(light, fade));
      g.addColorStop(0.25, rgbCss(light, 0.7 * fade));
      g.addColorStop(0.5, rgbCss(r.color, 0.3 * fade));
      g.addColorStop(1, rgbCss(r.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Home base: a soft gold halo breathing around Boston, so the hub reads as
// home rather than one more dot.
function drawHome(W) {
  const a = store.airportByCode[HOME_CODE];
  if (!a) return;
  const p = project(a.lat, a.lng);
  if (!p.front) return;
  const x = p.nx * W, y = p.ny * W;
  const k = reducedMotion ? 0.5 : (performance.now() % 2400) / 2400;
  ctx.setLineDash([]);
  ctx.lineWidth = 1.2 * (W / canvas.offsetWidth);
  ctx.strokeStyle = 'rgba(255,209,97,0.9)';
  ctx.beginPath();
  ctx.arc(x, y, 0.013 * W, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,209,97,${0.55 * (1 - k)})`; // expanding pulse
  ctx.beginPath();
  ctx.arc(x, y, (0.013 + 0.02 * k) * W, 0, Math.PI * 2);
  ctx.stroke();
}

// Planned flights: dashed, dimmer arcs marching toward the destination, plus
// hollow rings for airports no flown flight has reached yet.
function drawPlanned(W) {
  if (!scene.planned.length) return;
  dashPhase = (dashPhase + 0.35) % 1000;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.5 * DPR;
  ctx.setLineDash([5 * DPR, 5 * DPR]);
  ctx.lineDashOffset = -dashPhase * DPR;
  for (const { color, pts } of scene.planned) {
    ctx.strokeStyle = rgbCss(color, 0.7);
    ctx.beginPath();
    let pen = false;
    for (const pt of pts) {
      const p = projO(pt);
      if (!visible(p)) { pen = false; continue; }
      pen ? ctx.lineTo(p.nx * W, p.ny * W) : ctx.moveTo(p.nx * W, p.ny * W);
      pen = true;
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 1.2 * DPR;
  ctx.strokeStyle = 'rgba(255,209,97,0.85)'; // markerColor
  for (const code of scene.plannedOnlyCodes) {
    const a = store.airportByCode[code];
    const p = project(a.lat, a.lng);
    if (!p.front) continue;
    ctx.beginPath();
    ctx.arc(p.nx * W, p.ny * W, 0.008 * W, 0, Math.PI * 2);
    ctx.stroke();
  }
}
