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

// ─── State ───────────────────────────────────────────────────────────────────
let DATA = null;
const airportByCode = {};
const state = { year: 'all', airlines: new Set() };

// Globe / animation
let globe = null;
let phi = 0;
let theta = 0.25;
const THETA_MAX = 1.4; // clamp vertical pan so the poles don't flip
const GLOBE_FRACTION = 0.72; // resting globe diameter ≈ this × viewport height
let zoom = 1; // user zoom multiplier (wheel)
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 5;
let pointer = null; // {x, y} while dragging, else null

// The canvas is a square sized to the larger viewport dim; translate the
// desired "fraction of viewport height" into cobe's scale units.
function effectiveScale() {
  const side = canvas.offsetWidth || 1;
  return ((GLOBE_FRACTION * window.innerHeight) / side) * zoom;
}

// ─── Init ────────────────────────────────────────────────────────────────────
async function init() {
  DATA = await fetch('flights.json').then((r) => r.json());
  for (const a of DATA.airports) airportByCode[a.code] = a;
  state.airlines = new Set(DATA.airlines.map((a) => a.name)); // all on

  renderControls();
  setupInteraction();
  onResize();
  rebuild();
  startLoop();
  window.addEventListener('resize', onResize);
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
  mountGlobe(markers, arcs);
  updateStats(flights, markers.length);
}

function mountGlobe(markers, arcs) {
  if (globe) globe.destroy();
  globe = createGlobe(canvas, {
    devicePixelRatio: 2,
    width: canvas.width,
    height: canvas.height,
    phi,
    theta,
    scale: effectiveScale(),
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
    if (globe) globe.update({ phi, theta, scale: effectiveScale(), width: canvas.width, height: canvas.height });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function onResize() {
  // Full-bleed: size the backing store to the viewport (dpr 2). cobe v2 does
  // not manage the canvas backing store, so we set it; non-square is fine
  // (cobe aspect-corrects so the globe stays round and centered).
  canvas.width = Math.max(1, Math.round(canvas.offsetWidth * 2));
  canvas.height = Math.max(1, Math.round(canvas.offsetHeight * 2));
}

function setupInteraction() {
  canvas.addEventListener('pointerdown', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    canvas.style.cursor = 'grabbing';
  });
  window.addEventListener('pointerup', () => {
    pointer = null;
    canvas.style.cursor = 'grab';
  });
  window.addEventListener('pointermove', (e) => {
    if (!pointer) return;
    phi += (e.clientX - pointer.x) / 220; // pan X
    theta = Math.max(-THETA_MAX, Math.min(THETA_MAX, theta + (e.clientY - pointer.y) / 220)); // pan Y
    pointer = { x: e.clientX, y: e.clientY };
  });
  // Scroll / pinch to zoom (multiplicative so it feels even at every level).
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom * Math.exp(-e.deltaY * 0.0015)));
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
