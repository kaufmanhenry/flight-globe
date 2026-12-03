// The right-hand controls (color mode, year, airline legend) and the HUD
// toggles (upcoming, pause rotation, mobile filters sheet). Every filter change
// calls `onChange` so the scene rebuilds.
import { store, filters, cam } from './state.js';
import {
  colorModesEl, colorKeyEl, yearsEl, airlinesEl, showAllBtn,
  upcomingBtn, spinBtn, filtersToggle, controlsEl, sheetBackdrop,
} from './dom.js';
import { COLOR_MODES, RAMP_HEX, AIRLINE_IATA, airlineColor, rgbCss } from './colors.js';
import { ICON } from './icons.js';

export function renderControls(onChange) {
  renderColorModes(onChange);
  renderYears(onChange);
  renderAirlines(onChange);
}

// Marks one button in a segmented group as on.
function pressOnly(group, isOn) {
  for (const el of group.children) {
    el.classList.toggle('on', isOn(el));
    el.setAttribute('aria-pressed', isOn(el));
  }
}

function segButton(label, on) {
  const b = document.createElement('button');
  b.className = 'seg-btn' + (on ? ' on' : '');
  b.setAttribute('aria-pressed', on);
  b.textContent = label;
  return b;
}

// ─── Color mode ──────────────────────────────────────────────────────────────
function renderColorModes(onChange) {
  colorModesEl.innerHTML = '';
  for (const m of COLOR_MODES) {
    const b = segButton(m.label, filters.colorMode === m.id);
    b.onclick = () => {
      filters.colorMode = m.id;
      try { localStorage.setItem('colorMode', m.id); } catch {}
      pressOnly(colorModesEl, (el) => el === b);
      renderColorKey();
      onChange();
    };
    colorModesEl.appendChild(b);
  }
  renderColorKey();
}

function renderColorKey() {
  if (filters.colorMode === 'airline') {
    colorKeyEl.innerHTML = `<div class="ck-note">Each route in its airline’s color, as listed below.</div>`;
    return;
  }
  const { years } = store.data;
  const [lo, mid, hi] =
    filters.colorMode === 'frequency'
      ? ['1×', 'flights on a route', `${store.maxRouteCount}×`]
      : [years[0], 'last flown', years[years.length - 1]];
  colorKeyEl.innerHTML =
    `<div class="ck-bar" style="background:linear-gradient(90deg, ${RAMP_HEX.join(', ')})"></div>` +
    `<div class="ck-labels"><span>${lo}</span><span>${mid}</span><span>${hi}</span></div>`;
}

// ─── Years ───────────────────────────────────────────────────────────────────
function renderYears(onChange) {
  yearsEl.innerHTML = '';
  const years = [...new Set([...store.data.years, ...store.data.planned.map((f) => f.year)])].sort();
  for (const y of ['all', ...years]) {
    // Past four years, shorten to ’24 so the row still fits.
    const b = segButton(y === 'all' ? 'All' : years.length > 4 ? `’${y.slice(2)}` : y, filters.year === y);
    b.dataset.year = y;
    b.onclick = () => {
      filters.year = y;
      pressOnly(yearsEl, (el) => el.dataset.year === y);
      onChange();
    };
    yearsEl.appendChild(b);
  }
}

// ─── Airline legend ──────────────────────────────────────────────────────────
// Clicking a logo shows only that airline; clicking more adds them; clicking
// the last one shown (or Show all) brings every airline back.
function renderAirlines(onChange) {
  airlinesEl.innerHTML = '';
  const allNames = store.data.airlines.map((a) => a.name);
  const rows = [];
  const sync = () => {
    const all = filters.airlines.size === allNames.length;
    for (const { row, name } of rows) {
      row.classList.toggle('off', !(all || filters.airlines.has(name)));
      row.setAttribute('aria-pressed', !all && filters.airlines.has(name));
    }
    showAllBtn.hidden = all;
    onChange();
  };
  for (const a of store.data.airlines) {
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
      const all = filters.airlines.size === allNames.length;
      if (all) filters.airlines = new Set([a.name]);
      else if (filters.airlines.has(a.name)) {
        filters.airlines.delete(a.name);
        if (!filters.airlines.size) filters.airlines = new Set(allNames);
      } else filters.airlines.add(a.name);
      sync();
    };
    rows.push({ row, name: a.name });
    airlinesEl.appendChild(row);
  }
  showAllBtn.onclick = () => {
    filters.airlines = new Set(allNames);
    sync();
  };
}

// ─── HUD toggles ─────────────────────────────────────────────────────────────
export function setupToggles(onChange) {
  if (store.data.planned.length) {
    upcomingBtn.hidden = false;
    upcomingBtn.textContent = `Upcoming · ${store.data.planned.length}`;
    upcomingBtn.onclick = () => {
      filters.planned = !filters.planned;
      upcomingBtn.classList.toggle('on', filters.planned);
      onChange();
    };
  }

  spinBtn.innerHTML = ICON.pause;
  spinBtn.onclick = () => {
    cam.spinning = !cam.spinning;
    spinBtn.innerHTML = cam.spinning ? ICON.pause : ICON.play;
    spinBtn.title = spinBtn.ariaLabel = cam.spinning ? 'Pause rotation' : 'Resume rotation';
    spinBtn.classList.toggle('on', !cam.spinning);
  };

  // Mobile filters bottom-sheet
  const setSheet = (open) => {
    controlsEl.classList.toggle('open', open);
    sheetBackdrop.hidden = !open;
    filtersToggle.textContent = open ? 'Done' : 'Filters';
  };
  filtersToggle.onclick = () => setSheet(!controlsEl.classList.contains('open'));
  sheetBackdrop.onclick = () => setSheet(false);
}
