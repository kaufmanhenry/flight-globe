// Loading flights.json and applying the year / airline / upcoming filters.
import { store, filters } from './state.js';

export async function loadFlights() {
  // Revalidate every load: the CDN caches it for hours, so a plain fetch can
  // show stale numbers right after a data deploy.
  const res = await fetch('flights.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(res.status);
  const data = await res.json();
  data.planned ||= [];
  store.data = data;
  for (const a of data.airports) store.airportByCode[a.code] = a;
  filters.airlines = new Set(data.airlines.map((a) => a.name)); // all on
  const routeCounts = {};
  for (const f of data.flights) {
    const k = [f.from, f.to].sort().join('|');
    store.maxRouteCount = Math.max(store.maxRouteCount, (routeCounts[k] = (routeCounts[k] || 0) + 1));
  }
}

export function filteredFlights() {
  return store.data.flights.filter(
    (f) => (filters.year === 'all' || f.year === filters.year) && filters.airlines.has(f.airline)
  );
}

// Upcoming flights: year filter applies; airline filter only for airlines in
// the legend (a planned flight on a not-yet-flown airline has no toggle).
export function filteredPlanned() {
  if (!filters.planned) return [];
  const known = new Set(store.data.airlines.map((a) => a.name));
  return store.data.planned.filter(
    (f) => (filters.year === 'all' || f.year === filters.year) && (!known.has(f.airline) || filters.airlines.has(f.airline))
  );
}
