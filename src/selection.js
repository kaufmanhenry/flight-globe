// Hit-testing airports and arcs, and the card shown for a selected route or
// airport (kept glued to it as the globe turns).
import { store, cam, scene, ui, isMobile } from './state.js';
import { canvas, tooltip, insightsEl, listEl, controlsEl } from './dom.js';
import { project, projO, visible, arcApex, latLngOf } from './geo.js';
import { flyTo } from './camera.js';
import { filteredFlights } from './data.js';
import { longDate } from './format.js';

const LIST_MAX = 5;

// ─── Hit-testing ─────────────────────────────────────────────────────────────
// Distance from a client point to a projected point on the canvas; `rect`
// includes the CSS zoom transform.
const distTo = (rect, p, clientX, clientY) =>
  Math.hypot(clientX - (rect.left + p.nx * rect.width), clientY - (rect.top + p.ny * rect.height));

export function airportAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  let best = null;
  let bestD = 14 * cam.zoom + 9;
  for (const code of scene.codes) {
    const a = store.airportByCode[code];
    const p = project(a.lat, a.lng);
    if (!p.front) continue;
    const d = distTo(rect, p, clientX, clientY);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

// Nearest flight arc to a click, measured against cobe's exact 3D arc samples.
export function routeAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  let best = null;
  let bestD = 9 * cam.zoom + 6;
  for (const r of scene.routes) {
    for (const pt of r.pts) {
      const p = projO(pt);
      if (!visible(p)) continue;
      const d = distTo(rect, p, clientX, clientY);
      if (d < bestD) { bestD = d; best = r; }
    }
  }
  return best;
}

// ─── Cards ───────────────────────────────────────────────────────────────────
function showCard(html) {
  tooltip.innerHTML = html;
  tooltip.hidden = false;
  tooltip.style.opacity = '1';
}

// A route card: the leg pair, its distance, then the actual flights, newest
// first (planned ones soonest first).
export function selectRoute(r) {
  const airlines = [...new Set(r.flights.map((f) => f.airline))];
  const both = new Set(r.flights.map((f) => f.from)).size > 1;
  scene.selected = { kind: 'route', from: r.from, to: r.to };
  const flights = [...r.flights].sort((a, b) => (r.planned ? 1 : -1) * a.date.localeCompare(b.date));
  const rows = flights
    .slice(0, LIST_MAX)
    .map(
      (f) =>
        `<div class="ai-row"><span>${longDate(f.date)}</span><span>${f.from}→${f.to}</span><span class="ai-dim">${f.flight || f.airline}</span></div>`
    )
    .join('');
  const more = flights.length > LIST_MAX ? `<div class="ai-more">+${flights.length - LIST_MAX} earlier</div>` : '';
  const n = r.flights.length;
  showCard(
    `<div class="ai-name">${r.from.code} ${both ? '⇄' : '→'} ${r.to.code}` +
      (r.planned ? `<span class="ai-tag">Upcoming</span>` : '') +
      `</div>` +
      `<div class="ai-sub">${r.flights[0].miles.toLocaleString()} mi · ${n} ${r.planned ? 'planned' : 'flight'}${n !== 1 ? 's' : ''} · ${airlines.join(', ')}</div>` +
      `<div class="ai-list">${rows}${more}</div>`
  );
  const [lat, lng] = latLngOf(r.pts[Math.floor(r.pts.length / 2)]);
  flyTo(lat, lng);
  positionTooltip();
}

export function selectAirport(a) {
  const flights = filteredFlights().filter((f) => f.from === a.code || f.to === a.code);
  const destCounts = {};
  for (const f of flights) {
    const other = f.from === a.code ? f.to : f.from;
    destCounts[other] = (destCounts[other] || 0) + 1;
  }
  const dests = Object.entries(destCounts).sort((x, y) => y[1] - x[1]).map(([c]) => c);
  scene.selected = { kind: 'airport', code: a.code, lat: a.lat, lng: a.lng };
  const more = dests.length > 6 ? ` +${dests.length - 6}` : '';
  const upcoming = scene.planned.filter(({ flight: f }) => f.from === a.code || f.to === a.code).length;
  const dates = flights.map((f) => f.date).sort();
  const span = !dates.length
    ? ''
    : dates.length === 1
      ? `<div class="ai-more">${longDate(dates[0])}</div>`
      : `<div class="ai-more">${longDate(dates[0])} – ${longDate(dates[dates.length - 1])}</div>`;
  showCard(
    `<div class="ai-name">${a.name}<span class="ai-code">${a.code}</span></div>` +
      `<div class="ai-sub">${flights.length ? `${flights.length} flight${flights.length !== 1 ? 's' : ''}` : 'Not flown yet'}` +
      (dests.length ? ` · ${dests.slice(0, 6).join(' ')}${more}` : '') +
      (upcoming ? ` · ${upcoming} upcoming` : '') +
      `</div>` +
      span
  );
  flyTo(a.lat, a.lng);
  positionTooltip();
}

export function clearSelection() {
  if (scene.selected) cam.spinHoldUntil = performance.now() + 1500; // settle before spinning again
  scene.selected = null;
  tooltip.hidden = true;
}

// Drops the selection if the current filters removed it from the globe.
export function dropStaleSelection() {
  const sel = scene.selected;
  if (!sel) return;
  const live =
    sel.kind === 'airport'
      ? scene.codes.includes(sel.code)
      : scene.codes.includes(sel.from.code) && scene.codes.includes(sel.to.code);
  if (!live) clearSelection();
}

export function positionTooltip() {
  const sel = scene.selected;
  const p = sel.kind === 'route' ? arcApex(sel.from.lat, sel.from.lng, sel.to.lat, sel.to.lng) : project(sel.lat, sel.lng);
  if (!p || !p.front) { tooltip.style.opacity = '0'; return; } // behind the globe
  const rect = canvas.getBoundingClientRect();
  const x = rect.left + p.nx * rect.width;
  tooltip.style.top = `${rect.top + p.ny * rect.height}px`;
  // Keep the card clear of an open side panel, the right-hand controls and the
  // screen edges; its arrow keeps pointing at the arc/dot.
  const half = tooltip.offsetWidth / 2;
  let lo = 12, hi = window.innerWidth - 12;
  const panel = ui.openPanel === 'insights' ? insightsEl : ui.openPanel === 'list' ? listEl : null;
  if (panel) lo = Math.max(lo, panel.getBoundingClientRect().right + 12);
  if (!isMobile()) hi = Math.min(hi, controlsEl.getBoundingClientRect().left - 12);
  const cx = Math.min(Math.max(x, lo + half), hi - half);
  tooltip.style.left = `${cx}px`;
  tooltip.style.setProperty('--arrow-dx', `${Math.max(14 - half, Math.min(half - 14, x - cx))}px`);
  tooltip.style.opacity = '1';
}
