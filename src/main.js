import createGlobe from 'cobe';

// ─── Airline colors (RGB 0–1) ────────────────────────────────────────────────
const AIRLINE_COLORS = {
  'Delta':       [0.80, 0.08, 0.18], // Delta red
  'United':      [0.08, 0.18, 0.52], // United navy
  'American':    [0.10, 0.55, 0.85], // AA blue
  'Southwest':   [0.26, 0.30, 0.70], // Southwest bold blue
  'JetBlue':     [0.10, 0.42, 0.86], // JetBlue royal
  'Alaska':      [0.00, 0.48, 0.52], // Alaska teal/green
  'Aer Lingus':  [0.13, 0.55, 0.30], // shamrock green
  'Swiss':       [0.88, 0.05, 0.10], // Swiss red
  'Lufthansa':   [0.98, 0.72, 0.00], // Lufthansa yellow
  'Sky Airline': [0.50, 0.22, 0.68], // Sky purple
  'Condor':      [0.96, 0.52, 0.08], // Condor sunshine (shifted orange vs Lufthansa)
  'TAP':         [0.36, 0.72, 0.18], // TAP green
  'LEVEL':       [0.45, 0.82, 0.98], // LEVEL sky blue, lightened: the brand blue sat ΔE 8.5 from American's
  'Unknown':     [0.55, 0.58, 0.64],
};

// Airline → IATA code for bundled logos in public/logos/<code>.png
const AIRLINE_IATA = {
  'Delta': 'DL', 'United': 'UA', 'American': 'AA', 'Southwest': 'WN', 'JetBlue': 'B6',
  'Alaska': 'AS', 'Aer Lingus': 'EI', 'Swiss': 'LX', 'Lufthansa': 'LH', 'Sky Airline': 'H2',
  'Condor': 'DE', 'TAP': 'TP', 'LEVEL': 'LL',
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

const rgbCss = ([r, g, b], a = 1) =>
  `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
// Sequential sky-blue ramp (OKLCH hue 238, L 0.50→0.95), dark surface: more =
// lighter. Every step clears 3:1 on --bg (darkest 3.5:1); validated as an
// ordinal ramp (monotone lightness, single hue). Gold stays for airports.
const RAMP_HEX = ['#006ba4', '#0a82b9', '#3e98cd', '#64afdf', '#88c6ef', '#adddfd', '#d3f4ff'];
const RAMP = RAMP_HEX.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
function rampAt(t) {
  const x = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x)), f = x - i;
  return RAMP[i].map((v, j) => v + (RAMP[i + 1][j] - v) * f);
}

// What arc color encodes. Frequency and year are one-hue ramps; airline is the
// brand palette (identity, backed by the logo legend).
const COLOR_MODES = [
  { id: 'frequency', label: 'Most flown' },
  { id: 'year', label: 'Year' },
  { id: 'airline', label: 'Airline' },
];
let colorMode = 'frequency';
try {
  const saved = localStorage.getItem('colorMode');
  if (COLOR_MODES.some((m) => m.id === saved)) colorMode = saved;
} catch {}
let maxRouteCount = 1; // over all flown data, so a filter never repaints survivors

const shortDate = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ─── Icons ───────────────────────────────────────────────────────────────────
// One set: 12×12 viewBox, drawn in currentColor, sized by CSS (.ic). Drawn
// rather than ▾/▴/⏸/▶ glyphs, which differ in size between characters and
// fonts (and render as emoji on some platforms).
const ICON = {
  chevron:
    '<svg class="ic ic-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pause:
    '<svg class="ic" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.5" y="2" width="2.4" height="8" rx="0.6" fill="currentColor"/><rect x="7.1" y="2" width="2.4" height="8" rx="0.6" fill="currentColor"/></svg>',
  play: '<svg class="ic" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 2.2v7.6a.6.6 0 0 0 .9.5l6-3.8a.6.6 0 0 0 0-1l-6-3.8a.6.6 0 0 0-.9.5Z" fill="currentColor"/></svg>',
};

// ─── DOM ─────────────────────────────────────────────────────────────────────
const appEl = document.getElementById('app');
const starsEl = document.getElementById('stars');
const colorModesEl = document.getElementById('color-modes');
const colorKeyEl = document.getElementById('color-key');
const hudEl = document.getElementById('hud');
const canvas = document.getElementById('globe');
const statsEl = document.getElementById('stats');
const heroMilesEl = document.getElementById('hero-miles');
const yearsEl = document.getElementById('years');
const airlinesEl = document.getElementById('airlines');
const showAllBtn = document.getElementById('show-all');
const insightsBtn = document.getElementById('insights-toggle');
const insightsEl = document.getElementById('insights');
const listBtn = document.getElementById('list-toggle');
const listEl = document.getElementById('flight-list');
let openPanel = null; // 'insights' | 'list' | null: one side panel at a time
const spinBtn = document.getElementById('spin-toggle');
let spinning = true; // auto-rotation on/off
const upcomingBtn = document.getElementById('upcoming-toggle');
const plannedCanvas = document.getElementById('planned-arcs');
const pctx = plannedCanvas.getContext('2d');
const filtersToggle = document.getElementById('filters-toggle');
const controlsEl = document.getElementById('controls');
const sheetBackdrop = document.getElementById('sheet-backdrop');

// ─── State ───────────────────────────────────────────────────────────────────
let DATA = null;
const airportByCode = {};
const state = { year: 'all', airlines: new Set(), planned: true };

// Globe / animation
let globe = null;
let phi = 0;
let theta = 0.25;
let spinVel = 0; // eased auto-rotation speed (rad/frame)
const SPIN_SPEED = 0.0032;
let spinHoldUntil = 0; // auto-rotation waits until this time (after the intro / a drag)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const THETA_MAX = 1.4; // clamp vertical pan so the poles don't flip
let zoom = 1; // CSS-transform zoom on the canvas (not cobe scale)
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 3;
let pointer = null; // {x, y} while dragging, else null
let dragDist = 0; // px moved during a drag, to tell clicks from drags
let pinchDist = 0; // finger spread during a 2-finger pinch (touch zoom)

// Selection / hit-testing
const tooltip = document.getElementById('airport-info');
let sceneCodes = []; // airport codes present in the current filter
let sceneRoutes = []; // [{ from, to, flights, planned? }] in the current filter
let scenePlanned = []; // [{ flight, color, pts }] dashed arcs drawn on the 2D overlay
let plannedOnlyCodes = []; // airports reached only by planned flights (drawn as rings)
let selected = null; // { kind:'airport', code, lat, lng } | { kind:'route', from, to }

// Replicate cobe v2's marker projection (lat/lng → normalized canvas x,y +
// front-facing). Mirrors its U()/O(): sphere radius 0.8, scale 1 (we zoom via
// CSS, not cobe), offset 0, square canvas (aspect 1). Uses the live phi/theta.
const DEG = Math.PI / 180;
function unit(lat, lng) {
  const latR = lat * DEG;
  const lngR = lng * DEG - Math.PI;
  const cl = Math.cos(latR);
  return [-cl * Math.cos(lngR), Math.sin(latR), cl * Math.sin(lngR)];
}
function projO([x, y, z]) {
  const ct = Math.cos(theta), st = Math.sin(theta);
  const cp = Math.cos(phi), sp = Math.sin(phi);
  const c = cp * x + sp * z;
  const s = sp * st * x + ct * y - cp * st * z;
  const front = -sp * ct * x + st * y + cp * ct * z >= 0;
  return { nx: (c + 1) / 2, ny: (1 - s) / 2, front };
}
function project(lat, lng) {
  const u = unit(lat, lng);
  return projO([u[0] * 0.8, u[1] * 0.8, u[2] * 0.8]);
}
// How far arcs rise above the surface (cobe arcHeight). At 0.45 the longest
// southern route (Houston–Santiago) arced out past the globe's lower edge and
// hung in space; 0.3 keeps every route on or near the disc.
const ARC_HEIGHT = 0.3;
// Arc apex (cobe X()): the raised midpoint of the two endpoints.
function arcApex(fLat, fLng, tLat, tLng) {
  const a = unit(fLat, fLng), b = unit(tLat, tLng);
  const m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const o = Math.hypot(m[0], m[1], m[2]);
  if (o < 0.001) return null;
  const i = 0.25 * 0.8 + (0.5 * (0.8 + ARC_HEIGHT)) / o; // ee=0.8
  return projO([m[0] * i, m[1] * i, m[2] * i]);
}
// Sample cobe's arc in 3D: a quadratic bezier from surface to surface whose
// control point sits over the midpoint at radius 0.8 + arcHeight (this is what
// makes its apex match X() above).
function arcPoints(fLat, fLng, tLat, tLng, n = 48) {
  const a = unit(fLat, fLng), b = unit(tLat, tLng);
  const m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const o = Math.hypot(m[0], m[1], m[2]) || 1;
  const P0 = a.map((v) => v * 0.8), P2 = b.map((v) => v * 0.8);
  const C = m.map((v) => (v / o) * (0.8 + ARC_HEIGHT));
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, u = 1 - t;
    pts.push([0, 1, 2].map((j) => u * u * P0[j] + 2 * u * t * C[j] + t * t * P2[j]));
  }
  return pts;
}
// A projected point is visible if it faces us or sits outside the globe's disc.
function visible(p) {
  const x = 2 * p.nx - 1, y = 1 - 2 * p.ny;
  return p.front || x * x + y * y > 0.64;
}

// Home view: Boston centered left-right (phi = 3π/2 − lng puts a longitude at
// the front), sitting a little above center so Europe and South America fit.
const HOME = { phi: 1.5 * Math.PI - -71.0096 * DEG, theta: 0.6 };

// ─── Intro ───────────────────────────────────────────────────────────────────
// The globe mounts before the data arrives and spins in to Boston; arcs, stats
// and panels are revealed as it settles (see revealIfReady).
let intro = null; // { t0, dur, from: [phi, theta] } while the spin-in runs
const REVEAL_AT = 0.4; // fraction of the intro after which the arcs may land
let revealed = false;
let revealedAt = 0;
let pendingScene = null; // { markers, arcs } held until the reveal
let pendingStats = null;
let statsDirty = false; // a filter change mid count-up wins over the animation

function startIntro() {
  if (reducedMotion) {
    ({ phi, theta } = HOME);
    return;
  }
  intro = { t0: performance.now(), dur: 3000, from: [HOME.phi - 2.6, 0.05] };
  [phi, theta] = intro.from;
}

function stepIntro(now) {
  if (!intro) return 1;
  const k = Math.min(1, (now - intro.t0) / intro.dur);
  const e = 1 - (1 - k) ** 4; // easeOutQuart: quick spin that settles on Boston
  phi = intro.from[0] + (HOME.phi - intro.from[0]) * e;
  theta = intro.from[1] + (HOME.theta - intro.from[1]) * e;
  if (k === 1) {
    intro = null;
    spinHoldUntil = now + 2000; // linger on Boston before auto-rotating
  }
  return k;
}

// ─── Fly-to ──────────────────────────────────────────────────────────────────
// Clicking a route or airport eases the camera to center it (shortest way
// round); auto-rotation holds while something is selected.
let flight = null; // { t0, dur, from: [phi, theta], to: [phi, theta] }

function latLngOf([x, y, z]) {
  const o = Math.hypot(x, y, z);
  return [Math.asin(y / o) / DEG, (Math.atan2(z, -x) + Math.PI) / DEG]; // inverse of unit()
}

function flyTo(lat, lng) {
  const goal = 1.5 * Math.PI - lng * DEG;
  const d = ((((goal - phi) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const to = [phi + d, Math.max(-THETA_MAX, Math.min(THETA_MAX, lat * DEG))];
  if (reducedMotion) {
    [phi, theta] = to;
    return;
  }
  intro = null;
  flight = { t0: performance.now(), dur: 1100, from: [phi, theta], to };
}

function stepFlight(now) {
  if (!flight) return;
  const k = Math.min(1, (now - flight.t0) / flight.dur);
  const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; // easeInOutCubic
  phi = flight.from[0] + (flight.to[0] - flight.from[0]) * e;
  theta = flight.from[1] + (flight.to[1] - flight.from[1]) * e;
  if (k === 1) flight = null;
}

function applyScene(scene) {
  if (revealed) globe.update(scene);
  else pendingScene = scene;
}

function revealIfReady(introK) {
  if (revealed || !pendingScene || introK < REVEAL_AT) return;
  revealed = true;
  revealedAt = performance.now();
  globe.update(pendingScene);
  pendingScene = null;
  appEl.classList.add('ready');
  if (pendingStats) countUpStats(pendingStats);
}

// ─── Starfield ───────────────────────────────────────────────────────────────
// A 600px tile of faint stars, seeded so it's the same on every load.
function makeStarfield() {
  const S = 600, dpr = 2;
  const c = document.createElement('canvas');
  c.width = c.height = S * dpr;
  const ctx = c.getContext('2d');
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 150; i++) {
    const x = rand() * S, y = rand() * S;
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
  starTile = c;
}
let starTile = null;

// ─── Layout ──────────────────────────────────────────────────────────────────
// Center the globe in the space the chrome leaves free: left of the panels on
// desktop; between the HUD and the Filters button on phones.
function layoutGlobe() {
  const W = window.innerWidth, H = window.innerHeight;
  let left = 0, right = W, top = 0, bottom = H;
  const mobile = window.matchMedia('(max-width: 640px)').matches;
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

// ─── Init ────────────────────────────────────────────────────────────────────
async function init() {
  layoutGlobe();
  window.addEventListener('resize', layoutGlobe);
  makeStarfield();
  if (OG) {
    spinning = false; // hold the home view for the shot
    document.fonts.ready.then(() => (ogFontsReady = true));
  }
  if (window.matchMedia('(max-width: 640px)').matches) setZoom(1.45);
  startIntro();
  mountGlobe([], []); // draw the bare globe right away; data fills it in
  requestAnimationFrame(() => requestAnimationFrame(() => appEl.classList.add('globe-on')));
  startLoop();
  setupInteraction();

  try {
    // Revalidate every load: the CDN caches it for hours, so a plain fetch can
    // show stale numbers right after a data deploy.
    const res = await fetch('flights.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    DATA = await res.json();
  } catch {
    statsEl.textContent = 'Couldn’t load flights.';
    appEl.classList.add('ready');
    return;
  }
  DATA.planned ||= [];
  for (const a of DATA.airports) airportByCode[a.code] = a;
  state.airlines = new Set(DATA.airlines.map((a) => a.name)); // all on
  const routeCounts = {};
  for (const f of DATA.flights) {
    const k = [f.from, f.to].sort().join('|');
    maxRouteCount = Math.max(maxRouteCount, (routeCounts[k] = (routeCounts[k] || 0) + 1));
  }

  renderControls();
  for (const [btn, label] of [[insightsBtn, 'Insights'], [listBtn, 'All flights']]) btn.innerHTML = `${label}${ICON.chevron}`;
  insightsBtn.onclick = () => togglePanel('insights');
  listBtn.onclick = () => togglePanel('list');
  listEl.addEventListener('click', onListClick);
  // A panel is a popover: Escape or a click anywhere outside it closes it.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openPanel) {
      const btn = openPanel === 'insights' ? insightsBtn : listBtn;
      togglePanel(openPanel);
      btn.focus();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!openPanel) return;
    if (e.target.closest('#insights, #list, #insights-toggle, #list-toggle')) return;
    togglePanel(openPanel);
  });
  listEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('tr[data-from]')) onListClick(e);
  });
  if (DATA.planned.length) {
    upcomingBtn.hidden = false;
    upcomingBtn.textContent = `Upcoming · ${DATA.planned.length}`;
    upcomingBtn.onclick = () => {
      state.planned = !state.planned;
      upcomingBtn.classList.toggle('on', state.planned);
      rebuild();
    };
  }
  spinBtn.innerHTML = ICON.pause;
  spinBtn.onclick = () => {
    spinning = !spinning;
    spinBtn.innerHTML = spinning ? ICON.pause : ICON.play;
    spinBtn.title = spinBtn.ariaLabel = spinning ? 'Pause rotation' : 'Resume rotation';
    spinBtn.classList.toggle('on', !spinning);
  };
  // Mobile filters bottom-sheet
  const setSheet = (open) => {
    controlsEl.classList.toggle('open', open);
    sheetBackdrop.hidden = !open;
    filtersToggle.textContent = open ? 'Done' : 'Filters';
  };
  filtersToggle.onclick = () => setSheet(!controlsEl.classList.contains('open'));
  sheetBackdrop.onclick = () => setSheet(false);
  rebuild();
}

// ─── Filtering + scene ───────────────────────────────────────────────────────
function filteredFlights() {
  return DATA.flights.filter(
    (f) => (state.year === 'all' || f.year === state.year) && state.airlines.has(f.airline)
  );
}

// Upcoming flights: year filter applies; airline filter only for airlines in
// the legend (a planned flight on a not-yet-flown airline has no toggle).
function filteredPlanned() {
  if (!state.planned) return [];
  const known = new Set(DATA.airlines.map((a) => a.name));
  return DATA.planned.filter(
    (f) => (state.year === 'all' || f.year === state.year) && (!known.has(f.airline) || state.airlines.has(f.airline))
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
  // One arc per route (either direction); its color comes from the route.
  const routes = {};
  for (const f of flights) {
    const k = [f.from, f.to].sort().join('|');
    const r = (routes[k] ||= { a: f.from, b: f.to, n: 0, latest: '', airlines: {} });
    r.n++;
    if (f.year > r.latest) r.latest = f.year;
    r.airlines[f.airline] = (r.airlines[f.airline] || 0) + 1;
  }
  // Busiest routes last, so they sit on top where arcs cross.
  const arcs = Object.values(routes).sort((x, y) => x.n - y.n).map((r) => {
    const a = airportByCode[r.a];
    const b = airportByCode[r.b];
    return { from: [a.lat, a.lng], to: [b.lat, b.lng], color: routeColor(r) };
  });
  return { markers, arcs };
}

function routeColor(r) {
  if (colorMode === 'frequency') {
    return rampAt(maxRouteCount > 1 ? Math.log(r.n) / Math.log(maxRouteCount) : 1);
  }
  if (colorMode === 'year') {
    const ys = DATA.years;
    return rampAt(ys.length > 1 ? ys.indexOf(r.latest) / (ys.length - 1) : 1);
  }
  const top = Object.entries(r.airlines).sort((x, y) => y[1] - x[1])[0][0];
  return airlineColor(top);
}

// Upcoming arcs: brand color in airline mode, else the ramp's brightest step
// (newest), dashed so they still read as not-yet-flown.
const plannedColor = (f) => (colorMode === 'airline' ? airlineColor(f.airline) : RAMP[RAMP.length - 1]);

function rebuild() {
  const flights = filteredFlights();
  const { markers, arcs } = buildScene(flights);
  sceneCodes = [...new Set(flights.flatMap((f) => [f.from, f.to]))];
  const routeMap = {};
  for (const f of flights) {
    const [c1, c2] = [f.from, f.to].sort();
    const key = `${c1}|${c2}`;
    (routeMap[key] || (routeMap[key] = { from: airportByCode[c1], to: airportByCode[c2], flights: [] })).flights.push(f);
  }
  sceneRoutes = Object.values(routeMap);
  for (const r of sceneRoutes) {
    r.pts = arcPoints(r.from.lat, r.from.lng, r.to.lat, r.to.lng, 24);
    // Pulse styling: the route's arc color, and which way(s) it was flown.
    const st = { n: r.flights.length, latest: '', airlines: {} };
    for (const f of r.flights) {
      if (f.year > st.latest) st.latest = f.year;
      st.airlines[f.airline] = (st.airlines[f.airline] || 0) + 1;
    }
    r.color = routeColor(st);
    const out = r.flights.some((f) => f.from === r.from.code);
    const back = r.flights.some((f) => f.from === r.to.code);
    r.dir = out && back ? 'both' : out ? 'out' : 'back';
    r.phase = [...r.from.code + r.to.code].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 0) / 997;
  }

  const planned = filteredPlanned();
  const plannedRoutes = {};
  scenePlanned = planned.map((f) => {
    const a = airportByCode[f.from], b = airportByCode[f.to];
    const key = [f.from, f.to].sort().join('|');
    (plannedRoutes[key] ||
      (plannedRoutes[key] = { from: a, to: b, flights: [], planned: true, pts: arcPoints(a.lat, a.lng, b.lat, b.lng, 24) })
    ).flights.push(f);
    return { flight: f, color: plannedColor(f), pts: arcPoints(a.lat, a.lng, b.lat, b.lng) };
  });
  sceneRoutes.push(...Object.values(plannedRoutes));
  plannedOnlyCodes = [...new Set(planned.flatMap((f) => [f.from, f.to]))].filter((c) => !sceneCodes.includes(c));
  sceneCodes.push(...plannedOnlyCodes);

  applyScene({ markers, arcs });
  updateStats(flights, markers.length);
  if (selected) {
    const live =
      selected.kind === 'airport'
        ? sceneCodes.includes(selected.code)
        : sceneCodes.includes(selected.from.code) && sceneCodes.includes(selected.to.code);
    if (!live) clearSelection();
  }
  if (openPanel === 'insights') renderInsights();
  if (openPanel === 'list') renderFlightList();
}

// ─── Insights panel ──────────────────────────────────────────────────────────
function togglePanel(name) {
  openPanel = openPanel === name ? null : name;
  // Sit just below the HUD as it is now (its height varies with the subline).
  const top = `${Math.round(hudEl.getBoundingClientRect().bottom + 10)}px`;
  for (const el of [insightsEl, listEl]) el.style.setProperty('--panel-top', top);
  for (const [btn, el, key] of [
    [insightsBtn, insightsEl, 'insights'],
    [listBtn, listEl, 'list'],
  ]) {
    const on = openPanel === key;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-expanded', on); // CSS turns the chevron up when open
    el.hidden = !on;
  }
  if (openPanel === 'insights') renderInsights();
  if (openPanel === 'list') renderFlightList();
}

// ─── Flight list ─────────────────────────────────────────────────────────────
// Every flight in the current filter as a sortable table (upcoming first);
// a row flies to its route. Doubles as the non-visual view of the globe.
const LIST_COLS = [
  { key: 'date', label: 'Date', dir: -1 },
  { key: 'route', label: 'Route', dir: 1 },
  { key: 'airline', label: 'Airline', dir: 1 },
  { key: 'miles', label: 'Mi', dir: -1 },
];
let listSort = { key: 'date', dir: -1 };
const listDate = (d) => {
  const t = new Date(`${d}T12:00`);
  return `${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ’${d.slice(2, 4)}`;
};

function renderFlightList() {
  const byDate = (a, b) => a.date.localeCompare(b.date);
  const cmp = {
    date: byDate,
    route: (a, b) => `${a.from}${a.to}`.localeCompare(`${b.from}${b.to}`) || byDate(a, b),
    airline: (a, b) => a.airline.localeCompare(b.airline) || byDate(a, b),
    miles: (a, b) => a.miles - b.miles || byDate(a, b),
  }[listSort.key];
  const flights = [...filteredFlights()].sort((a, b) => listSort.dir * cmp(a, b));
  const planned = filteredPlanned();
  const row = (f, up) =>
    `<tr tabindex="0" data-from="${f.from}" data-to="${f.to}"${up ? ' data-planned class="fl-up"' : ''}>` +
    `<td>${listDate(f.date)}</td><td>${f.from}→${f.to}</td><td class="fl-air">${f.airline}</td>` +
    `<td class="num">${f.miles.toLocaleString()}</td></tr>`;
  const head = LIST_COLS.map((c) => {
    const on = listSort.key === c.key;
    const sort = on ? (listSort.dir > 0 ? 'ascending' : 'descending') : 'none';
    return `<th scope="col" aria-sort="${sort}"${c.key === 'miles' ? ' class="num"' : ''}><button type="button" data-sort="${c.key}">${c.label}${on ? ICON.chevron : ''}</button></th>`;
  }).join('');
  listEl.innerHTML =
    `<table class="fl"><caption>${flights.length} flight${flights.length !== 1 ? 's' : ''}` +
    (planned.length ? ` · ${planned.length} upcoming` : '') +
    `</caption><thead><tr>${head}</tr></thead>` +
    (planned.length
      ? `<tbody><tr class="fl-group"><th colspan="4" scope="rowgroup">Upcoming</th></tr>${planned.map((f) => row(f, true)).join('')}</tbody>`
      : '') +
    `<tbody>${planned.length ? '<tr class="fl-group"><th colspan="4" scope="rowgroup">Flown</th></tr>' : ''}${flights.map((f) => row(f, false)).join('')}</tbody></table>`;
}

function onListClick(e) {
  const sortBtn = e.target.closest('button[data-sort]');
  if (sortBtn) {
    const col = LIST_COLS.find((c) => c.key === sortBtn.dataset.sort);
    listSort = listSort.key === col.key ? { key: col.key, dir: -listSort.dir } : { key: col.key, dir: col.dir };
    renderFlightList();
    listEl.querySelector(`button[data-sort="${col.key}"]`).focus();
    return;
  }
  const tr = e.target.closest('tr[data-from]');
  if (!tr) return;
  const key = [tr.dataset.from, tr.dataset.to].sort().join('|');
  const planned = tr.hasAttribute('data-planned');
  const r = sceneRoutes.find((x) => !!x.planned === planned && [x.from.code, x.to.code].sort().join('|') === key);
  if (r) selectRoute(r);
}

function renderInsights() {
  const flights = filteredFlights();

  const byYear = {};
  for (const f of flights) {
    (byYear[f.year] || (byYear[f.year] = { flights: 0 }));
    byYear[f.year].flights++;
  }
  const years = Object.keys(byYear).sort();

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

  // Year × month heatmap on the arc ramp; empty months stay as faint cells.
  const byMonth = {};
  for (const f of flights) {
    const k = f.date.slice(0, 7);
    byMonth[k] = (byMonth[k] || 0) + 1;
  }
  const maxMonth = Math.max(1, ...Object.values(byMonth));
  const MONTHS = 'JFMAMJJASOND';
  const monthName = (m) => new Date(2000, m, 1).toLocaleDateString('en-US', { month: 'short' });
  const bars =
    `<div class="hm"><span></span>${[...MONTHS].map((m) => `<span class="hm-m">${m}</span>`).join('')}<span></span>` +
    years
      .map(
        (y) =>
          `<span class="hm-y">${y}</span>` +
          [...MONTHS]
            .map((_, m) => {
              const n = byMonth[`${y}-${String(m + 1).padStart(2, '0')}`] || 0;
              const bg = n ? `background:${rgbCss(rampAt(n / maxMonth))}` : '';
              return `<span class="hm-c${n ? '' : ' hm-0'}" style="${bg}" title="${monthName(m)} ${y}: ${n} flight${n !== 1 ? 's' : ''}"></span>`;
            })
            .join('') +
          `<span class="hm-v">${byYear[y].flights}</span>`
      )
      .join('') +
    `</div>`;
  const routeRows = topRoutes
    .map(([k, n]) => `<div class="ins-row"><span>${k}</span><span class="v">${n}×</span></div>`)
    .join('');
  const apRows = topAirports
    .map(
      ([c, n]) =>
        `<div class="ins-row"><span>${airportByCode[c].name} <span style="color:var(--muted)">${c}</span></span><span class="v">${n}</span></div>`
    )
    .join('');

  const upcomingRows = filteredPlanned()
    .map(
      (f) =>
        `<div class="ins-row"><span>${shortDate(f.date)} · ${f.from} → ${f.to}</span><span class="v">${f.flight || f.airline}</span></div>`
    )
    .join('');

  insightsEl.innerHTML =
    (years.length ? `<div class="ins-section"><h3>By month</h3>${bars}</div>` : '') +
    (routeRows ? `<div class="ins-section"><h3>Top routes</h3>${routeRows}</div>` : '') +
    (apRows ? `<div class="ins-section"><h3>Most-visited airports</h3>${apRows}</div>` : '') +
    (longest
      ? `<div class="ins-section"><h3>Longest flight</h3><div class="ins-row"><span>${airportByCode[longest.from].name} – ${airportByCode[longest.to].name}</span><span class="v">${longest.miles.toLocaleString()} mi</span></div></div>`
      : '') +
    (upcomingRows ? `<div class="ins-section"><h3>Upcoming</h3>${upcomingRows}</div>` : '');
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

// Nearest flight arc to a click, measured against cobe's exact 3D arc samples.
function routeAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const hitR = 9 * zoom + 6;
  let best = null;
  let bestD = hitR;
  for (const r of sceneRoutes) {
    for (const pt of r.pts) {
      const p = projO(pt);
      if (!visible(p)) continue;
      const d = Math.hypot(clientX - (rect.left + p.nx * rect.width), clientY - (rect.top + p.ny * rect.height));
      if (d < bestD) { bestD = d; best = r; }
    }
  }
  return best;
}

const longDate = (d) =>
  new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const LIST_MAX = 5;

// A route card: the leg pair, its distance, then the actual flights, newest
// first (planned ones soonest first).
function selectRoute(r) {
  const airlines = [...new Set(r.flights.map((f) => f.airline))];
  const both = new Set(r.flights.map((f) => f.from)).size > 1;
  selected = { kind: 'route', from: r.from, to: r.to };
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
  tooltip.innerHTML =
    `<div class="ai-name">${r.from.code} ${both ? '⇄' : '→'} ${r.to.code}` +
    (r.planned ? `<span class="ai-tag">Upcoming</span>` : '') +
    `</div>` +
    `<div class="ai-sub">${r.flights[0].miles.toLocaleString()} mi · ${n} ${r.planned ? 'planned' : 'flight'}${n !== 1 ? 's' : ''} · ${airlines.join(', ')}</div>` +
    `<div class="ai-list">${rows}${more}</div>`;
  tooltip.hidden = false;
  tooltip.style.opacity = '1';
  const [lat, lng] = latLngOf(r.pts[Math.floor(r.pts.length / 2)]);
  flyTo(lat, lng);
  positionTooltip();
}

function selectAirport(a) {
  const flights = filteredFlights().filter((f) => f.from === a.code || f.to === a.code);
  const destCounts = {};
  for (const f of flights) {
    const other = f.from === a.code ? f.to : f.from;
    destCounts[other] = (destCounts[other] || 0) + 1;
  }
  const dests = Object.entries(destCounts).sort((x, y) => y[1] - x[1]).map(([c]) => c);
  selected = { kind: 'airport', code: a.code, lat: a.lat, lng: a.lng };
  const more = dests.length > 6 ? ` +${dests.length - 6}` : '';
  const upcoming = scenePlanned.filter(({ flight: f }) => f.from === a.code || f.to === a.code).length;
  const dates = flights.map((f) => f.date).sort();
  const span = !dates.length
    ? ''
    : dates.length === 1
      ? `<div class="ai-more">${longDate(dates[0])}</div>`
      : `<div class="ai-more">${longDate(dates[0])} – ${longDate(dates[dates.length - 1])}</div>`;
  tooltip.innerHTML =
    `<div class="ai-name">${a.name}<span class="ai-code">${a.code}</span></div>` +
    `<div class="ai-sub">${flights.length ? `${flights.length} flight${flights.length !== 1 ? 's' : ''}` : 'Not flown yet'}` +
    (dests.length ? ` · ${dests.slice(0, 6).join(' ')}${more}` : '') +
    (upcoming ? ` · ${upcoming} upcoming` : '') +
    `</div>` +
    span;
  tooltip.hidden = false;
  tooltip.style.opacity = '1';
  flyTo(a.lat, a.lng);
  positionTooltip();
}

function clearSelection() {
  if (selected) spinHoldUntil = performance.now() + 1500; // settle before spinning again
  selected = null;
  tooltip.hidden = true;
}

function positionTooltip() {
  const p =
    selected.kind === 'route'
      ? arcApex(selected.from.lat, selected.from.lng, selected.to.lat, selected.to.lng)
      : project(selected.lat, selected.lng);
  if (!p || !p.front) { tooltip.style.opacity = '0'; return; } // behind the globe
  const rect = canvas.getBoundingClientRect();
  const x = rect.left + p.nx * rect.width;
  tooltip.style.top = `${rect.top + p.ny * rect.height}px`;
  // Keep the card clear of an open side panel, the right-hand controls and the
  // screen edges; its arrow keeps pointing at the arc/dot.
  const half = tooltip.offsetWidth / 2;
  let lo = 12, hi = window.innerWidth - 12;
  const panel = openPanel === 'insights' ? insightsEl : openPanel === 'list' ? listEl : null;
  if (panel) lo = Math.max(lo, panel.getBoundingClientRect().right + 12);
  if (!window.matchMedia('(max-width: 640px)').matches) hi = Math.min(hi, controlsEl.getBoundingClientRect().left - 12);
  const cx = Math.min(Math.max(x, lo + half), hi - half);
  tooltip.style.left = `${cx}px`;
  tooltip.style.setProperty('--arrow-dx', `${Math.max(14 - half, Math.min(half - 14, x - cx))}px`);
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

function startLoop() {
  const frame = () => {
    const now = performance.now();
    const introK = stepIntro(now);
    revealIfReady(introK);
    // Auto-rotate when idle (unless paused), easing in/out rather than snapping.
    stepFlight(now);
    const idle = !intro && !flight && !selected && pointer === null;
    const target = idle && spinning && now > spinHoldUntil ? SPIN_SPEED : 0;
    spinVel += (target - spinVel) * 0.03;
    if (!intro && !flight) phi += spinVel;
    // Stars drift a little with the globe for depth (wrapped to the 600px tile).
    const sx = (((-phi * 60) % 600) + 600) % 600, sy = (((theta * 40) % 600) + 600) % 600;
    starsEl.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
    if (globe) globe.update({ phi, theta, width: canvas.offsetWidth, height: canvas.offsetHeight });
    drawPlanned();
    if (OG && !ogDone && ogFontsReady && revealed && !intro && now - revealedAt > 2500) composeOg();
    if (selected) positionTooltip(); // keep the label glued to the dot as it spins
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Planned flights: dashed, dimmer arcs marching toward the destination, plus
// hollow rings for airports no flown flight has reached yet.
let dashPhase = 0;
function drawPlanned() {
  const dpr = 2;
  const W = canvas.offsetWidth * dpr;
  if (plannedCanvas.width !== W) plannedCanvas.width = plannedCanvas.height = W;
  pctx.clearRect(0, 0, W, W);
  if (!revealed) return; // land with the solid arcs
  drawPulses(W);
  drawHome(W);
  if (!scenePlanned.length) return;
  dashPhase = (dashPhase + 0.35) % 1000;
  pctx.lineCap = 'round';
  pctx.lineWidth = 1.5 * dpr;
  pctx.setLineDash([5 * dpr, 5 * dpr]);
  pctx.lineDashOffset = -dashPhase * dpr;
  for (const { color, pts } of scenePlanned) {
    pctx.strokeStyle = rgbCss(color, 0.7);
    pctx.beginPath();
    let pen = false;
    for (const pt of pts) {
      const p = projO(pt);
      if (!visible(p)) { pen = false; continue; }
      pen ? pctx.lineTo(p.nx * W, p.ny * W) : pctx.moveTo(p.nx * W, p.ny * W);
      pen = true;
    }
    pctx.stroke();
  }
  pctx.setLineDash([]);
  pctx.lineWidth = 1.2 * dpr;
  pctx.strokeStyle = 'rgba(255,209,97,0.85)'; // markerColor
  for (const code of plannedOnlyCodes) {
    const a = airportByCode[code];
    const p = project(a.lat, a.lng);
    if (!p.front) continue;
    pctx.beginPath();
    pctx.arc(p.nx * W, p.ny * W, 0.008 * W, 0, Math.PI * 2);
    pctx.stroke();
  }
}

// ─── Share image (#og) ───────────────────────────────────────────────────────
// Open /#og: once the intro settles on Boston and the stats finish counting,
// the live globe is composed with the headline into a 1200×630 JPEG and a
// Download button appears. Save it as public/og.jpg and redeploy.
const OG = location.hash === '#og';
// Switching to #og on an open page is only a hash change; reload so it applies.
window.addEventListener('hashchange', () => location.hash === '#og' && location.reload());
let ogFontsReady = false;
let ogDone = false;

function composeOg() {
  ogDone = true;
  const W = 1200, H = 630;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const bg = ctx.createRadialGradient(870, 315, 0, 870, 315, 760);
  bg.addColorStop(0, '#0d1322');
  bg.addColorStop(1, '#06080f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 600) for (let x = 0; x < W; x += 600) ctx.drawImage(starTile, x, y, 600, 600);

  // Globe: canvas box G, sphere 0.8·G, atmosphere ring as in the CSS.
  const G = 660, cx = 870, cy = 318;
  const R = G * 0.59;
  const atm = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  atm.addColorStop(0.64, 'rgba(110,165,255,0)');
  atm.addColorStop(0.685, 'rgba(110,165,255,0.2)');
  atm.addColorStop(0.78, 'rgba(70,120,235,0.08)');
  atm.addColorStop(1, 'rgba(70,120,235,0)');
  ctx.fillStyle = atm;
  ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  ctx.drawImage(canvas, cx - G / 2, cy - G / 2, G, G);
  ctx.drawImage(plannedCanvas, cx - G / 2, cy - G / 2, G, G);

  // Headline, mirroring the HUD, in the page's own fonts (read from the CSS so
  // the share image follows any type change).
  const SERIF = getComputedStyle(document.documentElement).getPropertyValue('--serif').trim();
  const SANS = getComputedStyle(document.body).fontFamily;
  const s = lastStats;
  const x = 72;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8b93a7';
  ctx.font = `600 18px ${SANS}`;
  ctx.letterSpacing = '3px';
  ctx.fillText('FLIGHTS', x, 214);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#e8ecf6';
  // Size the number + "miles" to stay clear of the globe (sphere's left edge).
  const miles = s.miles.toLocaleString();
  const room = cx - G * 0.4 - x - 36;
  let size = 112;
  const fit = () => {
    ctx.font = `400 ${size}px ${SERIF}`;
    const w = ctx.measureText(miles).width;
    ctx.font = `italic 400 ${size * 0.46}px ${SERIF}`;
    return w + 12 + ctx.measureText('miles').width;
  };
  while (fit() > room && size > 64) size -= 4;
  ctx.font = `400 ${size}px ${SERIF}`;
  ctx.fillText(miles, x - 4, 318);
  const mw = ctx.measureText(miles).width;
  ctx.fillStyle = '#8b93a7';
  ctx.font = `italic 400 ${size * 0.46}px ${SERIF}`;
  ctx.fillText('miles', x + mw + 12, 318);
  ctx.fillStyle = '#e8ecf6';
  ctx.font = `500 26px ${SANS}`;
  ctx.fillText(`${(s.miles / EARTH_MILES).toFixed(1)}× around the Earth`, x, 372);
  ctx.fillStyle = '#8b93a7';
  ctx.font = `400 22px ${SANS}`;
  ctx.fillText(`${s.flights} flights · ${s.airports} airports · ${s.countries} countries`, x, 408);
  ctx.font = `500 20px ${SANS}`;
  ctx.fillText('flights.kaufman.io', x, H - 60);

  const url = c.toDataURL('image/jpeg', 0.88); // ~1/5 the size of a PNG
  window.__og = url;
  const a = document.createElement('a');
  a.href = url;
  a.download = 'og.jpg';
  a.textContent = 'Download og.jpg';
  a.className = 'og-dl';
  document.body.appendChild(a);
}

// Light pulses travelling along flown arcs: up to 3 per route (busier routes
// get more), both ways on round trips, fading in/out at the airports. Longer
// routes take longer to cross. Off under reduced motion.
function drawPulses(W) {
  if (reducedMotion) return;
  const now = performance.now() / 1000;
  const rad = 0.009 * W;
  pctx.save();
  pctx.globalCompositeOperation = 'lighter';
  for (const r of sceneRoutes) {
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
      const g = pctx.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, rgbCss(light, fade));
      g.addColorStop(0.25, rgbCss(light, 0.7 * fade));
      g.addColorStop(0.5, rgbCss(r.color, 0.3 * fade));
      g.addColorStop(1, rgbCss(r.color, 0));
      pctx.fillStyle = g;
      pctx.beginPath();
      pctx.arc(px, py, rad, 0, Math.PI * 2);
      pctx.fill();
    }
  }
  pctx.restore();
}

// Home base: a soft gold halo breathing around Boston, so the hub reads as
// home rather than one more dot.
const HOME_CODE = 'BOS';
function drawHome(W) {
  const a = airportByCode[HOME_CODE];
  if (!a) return;
  const p = project(a.lat, a.lng);
  if (!p.front) return;
  const x = p.nx * W, y = p.ny * W;
  const k = reducedMotion ? 0.5 : (performance.now() % 2400) / 2400;
  pctx.setLineDash([]);
  pctx.lineWidth = 1.2 * (W / canvas.offsetWidth);
  pctx.strokeStyle = 'rgba(255,209,97,0.9)';
  pctx.beginPath();
  pctx.arc(x, y, 0.013 * W, 0, Math.PI * 2);
  pctx.stroke();
  pctx.strokeStyle = `rgba(255,209,97,${0.55 * (1 - k)})`; // expanding pulse
  pctx.beginPath();
  pctx.arc(x, y, (0.013 + 0.02 * k) * W, 0, Math.PI * 2);
  pctx.stroke();
}

function setupInteraction() {
  canvas.addEventListener('pointerdown', (e) => {
    if (intro) { intro = null; spinHoldUntil = performance.now() + 1500; } // a grab ends the intro
    flight = null;
    pointer = { x: e.clientX, y: e.clientY };
    dragDist = 0;
    canvas.style.cursor = 'grabbing';
  });
  window.addEventListener('pointerup', () => {
    if (pointer) canvas.style.cursor = 'grab';
    pointer = null;
  });
  window.addEventListener('pointermove', (e) => {
    if (pinchDist) return; // ignore moves mid-pinch
    if (pointer) {
      const dx = e.clientX - pointer.x;
      const dy = e.clientY - pointer.y;
      dragDist += Math.abs(dx) + Math.abs(dy);
      phi += dx / 220; // pan X
      theta = Math.max(-THETA_MAX, Math.min(THETA_MAX, theta + dy / 220)); // pan Y
      pointer = { x: e.clientX, y: e.clientY };
    } else {
      const over = airportAt(e.clientX, e.clientY) || routeAt(e.clientX, e.clientY);
      canvas.style.cursor = over ? 'pointer' : 'grab'; // hover affordance
    }
  });
  canvas.addEventListener('click', (e) => {
    if (dragDist > 6) return; // a drag, not a click
    const a = airportAt(e.clientX, e.clientY); // dots take priority over arcs
    if (a) return selectAirport(a);
    const r = routeAt(e.clientX, e.clientY);
    if (r) return selectRoute(r);
    clearSelection();
  });
  // Scroll / pinch to zoom (multiplicative so it feels even at every level).
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      setZoom(zoom * Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false }
  );

  // Pinch to zoom (touch): two fingers spreading/closing scales the globe.
  const touchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        pinchDist = touchDist(e.touches);
        pointer = null; // cancel single-finger drag
        dragDist = 1000; // suppress the post-pinch click
      }
    },
    { passive: false }
  );
  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length === 2 && pinchDist) {
        e.preventDefault();
        const d = touchDist(e.touches);
        if (d > 0) setZoom(zoom * (d / pinchDist));
        pinchDist = d;
      }
    },
    { passive: false }
  );
  const endPinch = (e) => { if (e.touches.length < 2) pinchDist = 0; };
  canvas.addEventListener('touchend', endPinch);
  canvas.addEventListener('touchcancel', endPinch);
}

function setZoom(z) {
  zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  canvas.style.transform = plannedCanvas.style.transform = `translate(-50%, -50%) scale(${zoom})`;
  document.documentElement.style.setProperty('--zoom', zoom); // atmosphere follows
}

// ─── Stats ───────────────────────────────────────────────────────────────────
function updateStats(flights, airportCount) {
  const countries = new Set();
  for (const f of flights) {
    countries.add(airportByCode[f.from].country);
    countries.add(airportByCode[f.to].country);
  }
  const s = {
    flights: flights.length,
    miles: flights.reduce((m, f) => m + f.miles, 0),
    airports: airportCount,
    countries: countries.size,
  };
  if (revealed) {
    statsDirty = true;
    renderStats(s);
  } else pendingStats = s; // counted up at the reveal
}

const EARTH_MILES = 24901; // equatorial circumference

let lastStats = null;
function renderStats(s) {
  lastStats = s;
  heroMilesEl.textContent = s.miles.toLocaleString();
  const laps = s.miles / EARTH_MILES;
  const around =
    laps >= 1 ? `${laps.toFixed(1)}× around the Earth` : `${Math.round(laps * 100)}% of the way around the Earth`;
  const counts = `${s.flights} flight${s.flights !== 1 ? 's' : ''} · ${s.airports} airports · ${s.countries} countr${s.countries !== 1 ? 'ies' : 'y'}`;
  // Two parts so phones can break between them instead of mid-list.
  statsEl.innerHTML = `<span class="st-around">${around}</span><span class="st-sep"> · </span><span>${counts}</span>`;
}

function countUpStats(s) {
  if (reducedMotion) return renderStats(s);
  const t0 = performance.now(), dur = 1400;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = 1 - (1 - k) ** 3;
    renderStats({
      flights: Math.round(s.flights * e),
      miles: Math.round(s.miles * e),
      airports: Math.round(s.airports * e),
      countries: Math.round(s.countries * e),
    });
    if (k < 1 && !statsDirty) requestAnimationFrame(step);
  };
  statsDirty = false;
  requestAnimationFrame(step);
}

// ─── Controls ────────────────────────────────────────────────────────────────
function renderColorModes() {
  colorModesEl.innerHTML = '';
  for (const m of COLOR_MODES) {
    const b = document.createElement('button');
    b.className = 'seg-btn' + (colorMode === m.id ? ' on' : '');
    b.setAttribute('aria-pressed', colorMode === m.id);
    b.textContent = m.label;
    b.onclick = () => {
      colorMode = m.id;
      try { localStorage.setItem('colorMode', m.id); } catch {}
      for (const el of colorModesEl.children) {
        el.classList.toggle('on', el === b);
        el.setAttribute('aria-pressed', el === b);
      }
      renderColorKey();
      rebuild();
    };
    colorModesEl.appendChild(b);
  }
  renderColorKey();
}

function renderColorKey() {
  if (colorMode === 'airline') {
    colorKeyEl.innerHTML = `<div class="ck-note">Each route in its airline’s color, as listed below.</div>`;
    return;
  }
  const [lo, mid, hi] =
    colorMode === 'frequency'
      ? ['1×', 'flights on a route', `${maxRouteCount}×`]
      : [DATA.years[0], 'last flown', DATA.years[DATA.years.length - 1]];
  colorKeyEl.innerHTML =
    `<div class="ck-bar" style="background:linear-gradient(90deg, ${RAMP_HEX.join(', ')})"></div>` +
    `<div class="ck-labels"><span>${lo}</span><span>${mid}</span><span>${hi}</span></div>`;
}

function renderControls() {
  renderColorModes();
  yearsEl.innerHTML = '';
  const years = [...new Set([...DATA.years, ...DATA.planned.map((f) => f.year)])].sort();
  for (const y of ['all', ...years]) {
    const b = document.createElement('button');
    b.className = 'seg-btn' + (state.year === y ? ' on' : '');
    b.setAttribute('aria-pressed', state.year === y);
    // Past four years, shorten to ’24 so the row still fits.
    b.textContent = y === 'all' ? 'All' : years.length > 4 ? `’${y.slice(2)}` : y;
    b.dataset.year = y;
    b.onclick = () => {
      state.year = y;
      for (const el of yearsEl.children) {
        el.classList.toggle('on', el.dataset.year === y);
        el.setAttribute('aria-pressed', el.dataset.year === y);
      }
      rebuild();
    };
    yearsEl.appendChild(b);
  }

  airlinesEl.innerHTML = '';
  const allNames = DATA.airlines.map((a) => a.name);
  const rows = [];
  // Clicking a logo shows only that airline; clicking more adds them; clicking
  // the last one shown (or Show all) brings every airline back.
  const syncAirlines = () => {
    const all = state.airlines.size === allNames.length;
    for (const { row, name } of rows) {
      const on = all || state.airlines.has(name);
      row.classList.toggle('off', !on);
      row.setAttribute('aria-pressed', !all && state.airlines.has(name));
    }
    showAllBtn.hidden = all;
    rebuild();
  };
  for (const a of DATA.airlines) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'airline';
    row.title = `Show only ${a.name} · ${a.count} flight${a.count !== 1 ? 's' : ''}`;
    row.setAttribute('aria-pressed', 'false');
    const css = rgbCss(airlineColor(a.name));
    const iata = AIRLINE_IATA[a.name];
    const icon = iata
      ? `<span class="logo-chip" style="border-color:${css}"><img src="logos/${iata}.png" alt="" loading="lazy"></span>`
      : `<span class="name-chip" style="border-color:${css}"><span class="dot" style="background:${css}"></span>${a.name}</span>`;
    row.innerHTML = icon + `<span class="count">${a.count}</span><span class="sr-only">${a.name}</span>`;
    row.onclick = () => {
      const all = state.airlines.size === allNames.length;
      if (all) state.airlines = new Set([a.name]);
      else if (state.airlines.has(a.name)) {
        state.airlines.delete(a.name);
        if (!state.airlines.size) state.airlines = new Set(allNames);
      } else state.airlines.add(a.name);
      syncAirlines();
    };
    rows.push({ row, name: a.name });
    airlinesEl.appendChild(row);
  }
  showAllBtn.onclick = () => {
    state.airlines = new Set(allNames);
    syncAirlines();
  };
}

init();
