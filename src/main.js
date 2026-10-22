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
  'LEVEL':       [0.00, 0.67, 0.86], // LEVEL sky blue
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
const shortDate = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ─── DOM ─────────────────────────────────────────────────────────────────────
const canvas = document.getElementById('globe');
const statsEl = document.getElementById('stats');
const yearsEl = document.getElementById('years');
const airlinesEl = document.getElementById('airlines');
const insightsBtn = document.getElementById('insights-toggle');
const insightsEl = document.getElementById('insights');
let insightsOpen = false;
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
// Arc apex (cobe X()): the raised midpoint of the two endpoints.
function arcApex(fLat, fLng, tLat, tLng) {
  const a = unit(fLat, fLng), b = unit(tLat, tLng);
  const m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const o = Math.hypot(m[0], m[1], m[2]);
  if (o < 0.001) return null;
  const i = 0.25 * 0.8 + (0.5 * (0.8 + 0.45)) / o; // ee=0.8, arcHeight=0.45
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
  const C = m.map((v) => (v / o) * (0.8 + 0.45));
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

// ─── Init ────────────────────────────────────────────────────────────────────
async function init() {
  DATA = await fetch('flights.json').then((r) => r.json());
  DATA.planned ||= [];
  for (const a of DATA.airports) airportByCode[a.code] = a;
  state.airlines = new Set(DATA.airlines.map((a) => a.name)); // all on

  renderControls();
  setupInteraction();
  insightsBtn.onclick = toggleInsights;
  if (DATA.planned.length) {
    upcomingBtn.hidden = false;
    upcomingBtn.textContent = `Upcoming · ${DATA.planned.length}`;
    upcomingBtn.onclick = () => {
      state.planned = !state.planned;
      upcomingBtn.classList.toggle('on', state.planned);
      rebuild();
    };
  }
  spinBtn.onclick = () => {
    spinning = !spinning;
    spinBtn.textContent = spinning ? '⏸ Pause' : '▶ Play';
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
  startLoop();
  // On phones the square canvas is width-bound, leaving the globe small — start
  // zoomed in. Users can still pinch from there.
  if (window.matchMedia('(max-width: 640px)').matches) setZoom(1.45);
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
  const routeMap = {};
  for (const f of flights) {
    const [c1, c2] = [f.from, f.to].sort();
    const key = `${c1}|${c2}`;
    (routeMap[key] || (routeMap[key] = { from: airportByCode[c1], to: airportByCode[c2], flights: [] })).flights.push(f);
  }
  sceneRoutes = Object.values(routeMap);
  for (const r of sceneRoutes) r.pts = arcPoints(r.from.lat, r.from.lng, r.to.lat, r.to.lng, 24);

  const planned = filteredPlanned();
  const plannedRoutes = {};
  scenePlanned = planned.map((f) => {
    const a = airportByCode[f.from], b = airportByCode[f.to];
    const key = [f.from, f.to].sort().join('|');
    (plannedRoutes[key] ||
      (plannedRoutes[key] = { from: a, to: b, flights: [], planned: true, pts: arcPoints(a.lat, a.lng, b.lat, b.lng, 24) })
    ).flights.push(f);
    return { flight: f, color: airlineColor(f.airline), pts: arcPoints(a.lat, a.lng, b.lat, b.lng) };
  });
  sceneRoutes.push(...Object.values(plannedRoutes));
  plannedOnlyCodes = [...new Set(planned.flatMap((f) => [f.from, f.to]))].filter((c) => !sceneCodes.includes(c));
  sceneCodes.push(...plannedOnlyCodes);

  mountGlobe(markers, arcs);
  updateStats(flights, markers.length);
  if (selected) {
    const live =
      selected.kind === 'airport'
        ? sceneCodes.includes(selected.code)
        : sceneCodes.includes(selected.from.code) && sceneCodes.includes(selected.to.code);
    if (!live) clearSelection();
  }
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

  const upcomingRows = filteredPlanned()
    .map(
      (f) =>
        `<div class="ins-row"><span>${shortDate(f.date)} · ${f.from} → ${f.to}</span><span class="v">${f.flight || f.airline}</span></div>`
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

function selectRoute(r) {
  const airlines = [...new Set(r.flights.map((f) => f.airline))];
  const years = [...new Set(r.flights.map((f) => f.year))].sort();
  selected = { kind: 'route', from: r.from, to: r.to };
  if (r.planned) {
    const legs = r.flights.map((f) => `${shortDate(f.date)} ${f.from}→${f.to}${f.flight ? ` ${f.flight}` : ''}`);
    tooltip.innerHTML =
      `<div class="ai-name">${r.from.code} – ${r.to.code}<span class="ai-tag">Upcoming</span></div>` +
      `<div class="ai-sub">${airlines.join(', ')} · ${legs.join(' · ')}</div>`;
  } else tooltip.innerHTML =
    `<div class="ai-name">${r.from.code} – ${r.to.code}</div>` +
    `<div class="ai-sub">${r.flights.length} flight${r.flights.length !== 1 ? 's' : ''} · ${airlines.join(', ')} · ${years.join('/')}</div>`;
  tooltip.hidden = false;
  tooltip.style.opacity = '1';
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
  tooltip.innerHTML =
    `<div class="ai-name">${a.name}<span class="ai-code">${a.code}</span></div>` +
    `<div class="ai-sub">${flights.length ? `${flights.length} flight${flights.length !== 1 ? 's' : ''}` : 'Not flown yet'}` +
    (dests.length ? ` · ${dests.slice(0, 6).join(' ')}${more}` : '') +
    (upcoming ? ` · ${upcoming} upcoming` : '') +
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
  const p =
    selected.kind === 'route'
      ? arcApex(selected.from.lat, selected.from.lng, selected.to.lat, selected.to.lng)
      : project(selected.lat, selected.lng);
  if (!p || !p.front) { tooltip.style.opacity = '0'; return; } // behind the globe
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
    if (spinning && pointer === null) phi += 0.0032; // auto-rotate when idle (unless paused)
    if (globe) globe.update({ phi, theta, width: canvas.offsetWidth, height: canvas.offsetHeight });
    drawPlanned();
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
  const years = [...new Set([...DATA.years, ...DATA.planned.map((f) => f.year)])].sort();
  for (const y of ['all', ...years]) {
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
    const iata = AIRLINE_IATA[a.name];
    const icon = iata
      ? `<span class="logo-chip" style="border-color:${css}"><img src="logos/${iata}.png" alt="" loading="lazy"></span>`
      : `<span class="dot" style="background:${css};color:${css}"></span>`;
    row.innerHTML =
      icon + `<span class="name">${a.name}</span><span class="count">${a.count}</span>`;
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
