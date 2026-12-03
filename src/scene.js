// Turns the filtered flights into what's drawn: cobe markers + arcs, and the
// route / planned-arc data the overlay and hit-testing use.
import { store, filters, scene } from './state.js';
import { airlineColor, rampAt, RAMP } from './colors.js';
import { arcPoints } from './geo.js';
import { filteredFlights, filteredPlanned } from './data.js';

const routeKey = (a, b) => [a, b].sort().join('|');

// Arc color for a route, by the current color mode.
function routeColor(r) {
  if (filters.colorMode === 'frequency') {
    return rampAt(store.maxRouteCount > 1 ? Math.log(r.n) / Math.log(store.maxRouteCount) : 1);
  }
  if (filters.colorMode === 'year') {
    const ys = store.data.years;
    return rampAt(ys.length > 1 ? ys.indexOf(r.latest) / (ys.length - 1) : 1);
  }
  const top = Object.entries(r.airlines).sort((x, y) => y[1] - x[1])[0][0];
  return airlineColor(top);
}

// Count, latest year and airline mix for a set of flights on one route.
function routeStats(flights) {
  const st = { n: flights.length, latest: '', airlines: {} };
  for (const f of flights) {
    if (f.year > st.latest) st.latest = f.year;
    st.airlines[f.airline] = (st.airlines[f.airline] || 0) + 1;
  }
  return st;
}

// Upcoming arcs: brand color in airline mode, else the ramp's brightest step
// (newest), dashed so they still read as not-yet-flown.
const plannedColor = (f) => (filters.colorMode === 'airline' ? airlineColor(f.airline) : RAMP[RAMP.length - 1]);

// cobe's layers: a marker per airport, one arc per route (either direction).
function globeLayers(flights) {
  const counts = {};
  for (const f of flights) {
    counts[f.from] = (counts[f.from] || 0) + 1;
    counts[f.to] = (counts[f.to] || 0) + 1;
  }
  const markers = Object.entries(counts).map(([code, n]) => {
    const a = store.airportByCode[code];
    // sqrt scale so busy hubs don't balloon; small overall so dots stay subtle
    return { location: [a.lat, a.lng], size: 0.016 + Math.sqrt(Math.min(n, 24) / 24) * 0.026 };
  });
  const byRoute = {};
  for (const f of flights) ((byRoute[routeKey(f.from, f.to)] ||= { a: f.from, b: f.to, flights: [] }).flights.push(f));
  // Busiest routes last, so they sit on top where arcs cross.
  const arcs = Object.values(byRoute)
    .map((r) => ({ ...r, ...routeStats(r.flights) }))
    .sort((x, y) => x.n - y.n)
    .map((r) => {
      const a = store.airportByCode[r.a];
      const b = store.airportByCode[r.b];
      return { from: [a.lat, a.lng], to: [b.lat, b.lng], color: routeColor(r) };
    });
  return { markers, arcs };
}

// Recomputes the scene for the current filters. Returns the flown flights and
// cobe's layers; the rest lands in `scene`.
export function updateScene() {
  const flights = filteredFlights();
  const { markers, arcs } = globeLayers(flights);
  scene.codes = [...new Set(flights.flatMap((f) => [f.from, f.to]))];

  const routeMap = {};
  for (const f of flights) {
    const [c1, c2] = [f.from, f.to].sort();
    (routeMap[`${c1}|${c2}`] ||= { from: store.airportByCode[c1], to: store.airportByCode[c2], flights: [] }).flights.push(f);
  }
  scene.routes = Object.values(routeMap);
  for (const r of scene.routes) {
    r.pts = arcPoints(r.from.lat, r.from.lng, r.to.lat, r.to.lng, 24);
    // Pulse styling: the route's arc color, and which way(s) it was flown.
    r.color = routeColor(routeStats(r.flights));
    const out = r.flights.some((f) => f.from === r.from.code);
    const back = r.flights.some((f) => f.from === r.to.code);
    r.dir = out && back ? 'both' : out ? 'out' : 'back';
    r.phase = [...r.from.code + r.to.code].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 0) / 997;
  }

  const planned = filteredPlanned();
  const plannedRoutes = {};
  scene.planned = planned.map((f) => {
    const a = store.airportByCode[f.from], b = store.airportByCode[f.to];
    (plannedRoutes[routeKey(f.from, f.to)] ||= {
      from: a, to: b, flights: [], planned: true, pts: arcPoints(a.lat, a.lng, b.lat, b.lng, 24),
    }).flights.push(f);
    return { flight: f, color: plannedColor(f), pts: arcPoints(a.lat, a.lng, b.lat, b.lng) };
  });
  scene.routes.push(...Object.values(plannedRoutes));
  scene.plannedOnlyCodes = [...new Set(planned.flatMap((f) => [f.from, f.to]))].filter((c) => !scene.codes.includes(c));
  scene.codes.push(...scene.plannedOnlyCodes);

  return { flights, markers, arcs };
}
