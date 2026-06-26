import createGlobe from 'cobe';

// ─── Airline colors (RGB 0–1) ────────────────────────────────────────────────
const AIRLINE_COLORS = {
  'Delta':       [0.93, 0.20, 0.28],
  'American':    [0.13, 0.45, 0.82],
  'United':      [0.30, 0.40, 0.85],
  'Southwest':   [0.96, 0.62, 0.10],
  'JetBlue':     [0.20, 0.55, 0.95],
  'Aer Lingus':  [0.16, 0.66, 0.42],
  'Sky Airline': [0.66, 0.30, 0.82],
  'Unknown':     [0.55, 0.58, 0.64],
};

function airlineColor(name) {
  if (AIRLINE_COLORS[name]) return AIRLINE_COLORS[name];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return hslToRgb01((h % 360) / 360, 0.6, 0.62);
}

function hslToRgb01(h, s, l) {
  if (s === 0) return [l, l, l];
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}

const rgbCss = ([r, g, b]) => `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;

// ─── DOM ─────────────────────────────────────────────────────────────────────
const canvas = document.getElementById('globe');
const statsEl = document.getElementById('stats');
const yearsEl = document.getElementById('years');
const airlinesEl = document.getElementById('airlines');
const insightsBtn = document.getElementById('insights-toggle');
const insightsEl = document.getElementById('insights');
let insightsOpen = false;

// ─── State ───────────────────────────────────────────────────────────────────
let DATA = null;
const airportByCode = {};
const state = { year: 'all', airlines: new Set() };

// Globe / animation
let globe = null;
let phi = 0;
let theta = 0.25;
const THETA_MAX = 1.4; // clamp vertical pan so the poles don't flip
let zoom = 1; // CSS-transform zoom on the canvas (not cobe scale)
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 3;
let pointer = null; // {x, y} while dragging, else null
let dragDist = 0; // px moved during a drag, to tell clicks from drags

// Selection / hit-testing
const tooltip = document.getElementById('airport-info');
let sceneCodes = []; // airport codes present in the current filter
let selected = null; // { code, lat, lng, name, flights, dests }

// Replicate cobe v2's marker projection (lat/lng → normalized canvas x,y +
// front-facing). Mirrors its U()/O(): sphere radius 0.8, scale 1 (we zoom via
// CSS, not cobe), offset 0, square canvas (aspect 1). Uses the live phi/theta.
const DEG = Math.PI / 180;
function project(lat, lng) {
  const latR = lat * DEG;
  const lngR = lng * DEG - Math.PI;
  const cl = Math.cos(latR);
  const x = -cl * Math.cos(lngR) * 0.8;
  const y = Math.sin(latR) * 0.8;
  const z = cl * Math.sin(lngR) * 0.8;
  const ct = Math.cos(theta), st = Math.sin(theta);
  const cp = Math.cos(phi), sp = Math.sin(phi);
  const c = cp * x + sp * z;
  const s = sp * st * x + ct * y - cp * st * z;
  const front = -sp * ct * x + st * y + cp * ct * z >= 0;
  return { nx: (c + 1) / 2, ny: (1 - s) / 2, front };
}

// ─── Init ────────────────────────────────────────────────────────────────────
async function init() {
  DATA = await fetch('flights.json').then((r) => r.json());
  for (const a of DATA.airports) airportByCode[a.code] = a;
  state.airlines = new Set(DATA.airlines.map((a) => a.name)); // all on

  renderControls();
  setupInteraction();
  insightsBtn.onclick = toggleInsights;
  rebuild();
  startLoop();
}

// ─── Filtering + scene ───────────────────────────────────────────────────────
function filteredFlights() {
  return DATA.flights.filter(
    (f) => (state.year === 'all' || f.year === state.year) && state.airlines.has(f.airline)
  );
}

function buildScene(flights) {
  const counts = {};
  for (const f of flights) {
    counts[f.from] = (counts[f.from] || 0) + 1;
    counts[f.to] = (counts[f.to] || 0) + 1;
  }
  const markers = Object.entries(counts).map(([code, n]) => {
    const a = airportByCode[code];
    // sqrt scale so busy hubs don't balloon; small overall so dots stay subtle
    return { location: [a.lat, a.lng], size: 0.016 + Math.sqrt(Math.min(n, 24) / 24) * 0.026 };
  });
  const arcs = flights.map((f) => {
    const a = airportByCode[f.from];
    const b = airportByCode[f.to];
    return { from: [a.lat, a.lng], to: [b.lat, b.lng], color: airlineColor(f.airline) };
  });
  return { markers, arcs };
}

function rebuild() {
  const flights = filteredFlights();
  const { markers, arcs } = buildScene(flights);
  sceneCodes = [...new Set(flights.flatMap((f) => [f.from, f.to]))];
  mountGlobe(markers, arcs);
  updateStats(flights, markers.length);
  if (selected && !sceneCodes.includes(selected.code)) clearSelection();
  if (insightsOpen) renderInsights();
}

// ─── Insights panel ──────────────────────────────────────────────────────────
function toggleInsights() {
  insightsOpen = !insightsOpen;
  insightsBtn.classList.toggle('on', insightsOpen);
  insightsBtn.textContent = insightsOpen ? 'Insights ▴' : 'Insights ▾';
  insightsEl.hidden = !insightsOpen;
  if (insightsOpen) renderInsights();
}

function renderInsights() {
  const flights = filteredFlights();
  const totalMiles = flights.reduce((s, f) => s + f.miles, 0);

  const byYear = {};
  for (const f of flights) {
    (byYear[f.year] || (byYear[f.year] = { flights: 0 }));
    byYear[f.year].flights++;
  }
  const years = Object.keys(byYear).sort();
  const maxYear = Math.max(1, ...years.map((y) => byYear[y].flights));

  const routes = {};
  for (const f of flights) {
    const k = [f.from, f.to].sort().join(' – ');
    routes[k] = (routes[k] || 0) + 1;
  }
  const topRoutes = Object.entries(routes).sort((a, b) => b[1] - a[1]).slice(0, 6);

  const ap = {};
  for (const f of flights) { ap[f.from] = (ap[f.from] || 0) + 1; ap[f.to] = (ap[f.to] || 0) + 1; }
  const topAirports = Object.entries(ap).sort((a, b) => b[1] - a[1]).slice(0, 6);

  const longest = flights.reduce((m, f) => (f.miles > (m ? m.miles : 0) ? f : m), null);

  const bars = years
    .map(
      (y) =>
        `<div class="ins-bar"><span>${y}</span><span class="track" style="width:${(byYear[y].flights / maxYear) * 100}%"></span><span class="v">${byYear[y].flights}</span></div>`
    )
    .join('');
  const routeRows = topRoutes
    .map(([k, n]) => `<div class="ins-row"><span>${k}</span><span class="v">${n}×</span></div>`)
    .join('');
  const apRows = topAirports
    .map(
      ([c, n]) =>
        `<div class="ins-row"><span>${airportByCode[c].name} <span style="color:var(--muted)">${c}</span></span><span class="v">${n}</span></div>`
    )
    .join('');

  insightsEl.innerHTML =
    `<div class="ins-section"><div class="ins-big">${flights.length}<small>flights</small></div>` +
    `<div class="ins-big">${totalMiles.toLocaleString()}<small>miles</small></div></div>` +
    (bars ? `<div class="ins-section"><h3>By year</h3>${bars}</div>` : '') +
    (routeRows ? `<div class="ins-section"><h3>Top routes</h3>${routeRows}</div>` : '') +
    (apRows ? `<div class="ins-section"><h3>Most-visited airports</h3>${apRows}</div>` : '') +
    (longest
      ? `<div class="ins-section"><h3>Longest flight</h3><div class="ins-row"><span>${airportByCode[longest.from].name} – ${airportByCode[longest.to].name}</span><span class="v">${longest.miles.toLocaleString()} mi</span></div></div>`
      : '');
}

// ─── Airport selection ───────────────────────────────────────────────────────
function airportAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect(); // includes the CSS zoom transform
  const hitR = 14 * zoom + 9;
  let best = null;
  let bestD = hitR;
  for (const code of sceneCodes) {
    const a = airportByCode[code];
    const p = project(a.lat, a.lng);
    if (!p.front) continue;
    const d = Math.hypot(clientX - (rect.left + p.nx * rect.width), clientY - (rect.top + p.ny * rect.height));
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

function selectAirport(a) {
  const flights = filteredFlights().filter((f) => f.from === a.code || f.to === a.code);
  const destCounts = {};
  for (const f of flights) {
    const other = f.from === a.code ? f.to : f.from;
    destCounts[other] = (destCounts[other] || 0) + 1;
  }
  const dests = Object.entries(destCounts).sort((x, y) => y[1] - x[1]).map(([c]) => c);
  selected = { code: a.code, lat: a.lat, lng: a.lng };
  const more = dests.length > 6 ? ` +${dests.length - 6}` : '';
  tooltip.innerHTML =
    `<div class="ai-name">${a.name}<span class="ai-code">${a.code}</span></div>` +
    `<div class="ai-sub">${flights.length} flight${flights.length !== 1 ? 's' : ''}` +
    (dests.length ? ` · ${dests.slice(0, 6).join(' ')}${more}` : '') +
    `</div>`;
  tooltip.hidden = false;
  tooltip.style.opacity = '1';
  positionTooltip();
}

function clearSelection() {
  selected = null;
  tooltip.hidden = true;
}

function positionTooltip() {
  const p = project(selected.lat, selected.lng);
  if (!p.front) { tooltip.style.opacity = '0'; return; } // behind the globe
  const rect = canvas.getBoundingClientRect();
  tooltip.style.left = `${rect.left + p.nx * rect.width}px`;
  tooltip.style.top = `${rect.top + p.ny * rect.height}px`;
  tooltip.style.opacity = '1';
}

function mountGlobe(markers, arcs) {
  if (globe) globe.destroy();
  globe = createGlobe(canvas, {
    devicePixelRatio: 2,
    // Pass the CSS layout size; cobe sets the backing store to width × dpr.
    // (Must NOT pass canvas.width here — cobe mutates it, and feeding it back
    // each frame doubles the buffer every frame → runaway re-render.)
    width: canvas.offsetWidth,
    height: canvas.offsetHeight,
    phi,
    theta,
    dark: 1,
    diffuse: 1.1,
    mapSamples: 16000,
    mapBrightness: 5,
    baseColor: [0.26, 0.30, 0.40],
    markerColor: [1, 0.82, 0.38],
    glowColor: [0.09, 0.12, 0.20],
    arcColor: [0.55, 0.70, 1],
    arcWidth: 0.45,
    arcHeight: 0.45,
    markerElevation: 0,
    markers,
    arcs,
  });
}

function startLoop() {
  const frame = () => {
    if (pointer === null) phi += 0.0032; // auto-rotate when idle
    if (globe) globe.update({ phi, theta, width: canvas.offsetWidth, height: canvas.offsetHeight });
    if (selected) positionTooltip(); // keep the label glued to the dot as it spins
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function setupInteraction() {
  canvas.addEventListener('pointerdown', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    dragDist = 0;
    canvas.style.cursor = 'grabbing';
  });
  window.addEventListener('pointerup', () => {
    if (pointer) canvas.style.cursor = 'grab';
    pointer = null;
  });
  window.addEventListener('pointermove', (e) => {
    if (pointer) {
      const dx = e.clientX - pointer.x;
      const dy = e.clientY - pointer.y;
      dragDist += Math.abs(dx) + Math.abs(dy);
      phi += dx / 220; // pan X
      theta = Math.max(-THETA_MAX, Math.min(THETA_MAX, theta + dy / 220)); // pan Y
      pointer = { x: e.clientX, y: e.clientY };
    } else {
      canvas.style.cursor = airportAt(e.clientX, e.clientY) ? 'pointer' : 'grab'; // hover affordance
    }
  });
  canvas.addEventListener('click', (e) => {
    if (dragDist > 6) return; // a drag, not a click
    const a = airportAt(e.clientX, e.clientY);
    if (a) selectAirport(a);
    else clearSelection();
  });
  // Scroll / pinch to zoom (multiplicative so it feels even at every level).
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom * Math.exp(-e.deltaY * 0.0015)));
      canvas.style.transform = `translate(-50%, -50%) scale(${zoom})`;
    },
    { passive: false }
  );
}

// ─── Stats ───────────────────────────────────────────────────────────────────
function updateStats(flights, airportCount) {
  const miles = flights.reduce((s, f) => s + f.miles, 0);
  const countries = new Set();
  for (const f of flights) {
    countries.add(airportByCode[f.from].country);
    countries.add(airportByCode[f.to].country);
  }
  statsEl.textContent = `${flights.length} flights · ${miles.toLocaleString()} mi · ${airportCount} airports · ${countries.size} countries`;
}

// ─── Controls ────────────────────────────────────────────────────────────────
function renderControls() {
  yearsEl.innerHTML = '';
  for (const y of ['all', ...DATA.years]) {
    const b = document.createElement('button');
    b.className = 'pill' + (state.year === y ? ' on' : '');
    b.textContent = y === 'all' ? 'All' : y;
    b.dataset.year = y;
    b.onclick = () => {
      state.year = y;
      for (const el of yearsEl.children) el.classList.toggle('on', el.dataset.year === y);
      rebuild();
    };
    yearsEl.appendChild(b);
  }

  airlinesEl.innerHTML = '';
  for (const a of DATA.airlines) {
    const row = document.createElement('div');
    row.className = 'airline';
    const css = rgbCss(airlineColor(a.name));
    row.innerHTML =
      `<span class="dot" style="background:${css};color:${css}"></span>` +
      `<span class="name">${a.name}</span><span class="count">${a.count}</span>`;
    row.onclick = () => {
      if (state.airlines.has(a.name)) state.airlines.delete(a.name);
      else state.airlines.add(a.name);
      row.classList.toggle('off', !state.airlines.has(a.name));
      rebuild();
    };
    airlinesEl.appendChild(row);
  }
}

init();
