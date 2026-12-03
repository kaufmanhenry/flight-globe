// The headline: total miles, laps of the Earth, and flight/airport/country counts.
import { store, reveal, reducedMotion } from './state.js';
import { statsEl, heroMilesEl } from './dom.js';

export const EARTH_MILES = 24901; // equatorial circumference

export function updateStats(flights, airportCount) {
  const countries = new Set();
  for (const f of flights) {
    countries.add(store.airportByCode[f.from].country);
    countries.add(store.airportByCode[f.to].country);
  }
  const s = {
    flights: flights.length,
    miles: flights.reduce((m, f) => m + f.miles, 0),
    airports: airportCount,
    countries: countries.size,
  };
  if (reveal.done) {
    reveal.statsDirty = true;
    renderStats(s);
  } else reveal.pendingStats = s; // counted up at the reveal
}

function renderStats(s) {
  reveal.lastStats = s;
  heroMilesEl.textContent = s.miles.toLocaleString();
  const laps = s.miles / EARTH_MILES;
  const around =
    laps >= 1 ? `${laps.toFixed(1)}× around the Earth` : `${Math.round(laps * 100)}% of the way around the Earth`;
  const counts = `${s.flights} flight${s.flights !== 1 ? 's' : ''} · ${s.airports} airports · ${s.countries} countr${s.countries !== 1 ? 'ies' : 'y'}`;
  // Two parts so phones can break between them instead of mid-list.
  statsEl.innerHTML = `<span class="st-around">${around}</span><span class="st-sep"> · </span><span>${counts}</span>`;
}

export function countUpStats(s) {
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
    if (k < 1 && !reveal.statsDirty) requestAnimationFrame(step);
  };
  reveal.statsDirty = false;
  requestAnimationFrame(step);
}
