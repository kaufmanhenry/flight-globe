// The two side panels: Insights (heatmap, top routes/airports, longest flight)
// and All flights (a sortable table). One open at a time; they act as popovers.
import { store, scene, ui } from './state.js';
import { hudEl, insightsBtn, listBtn, insightsEl, listEl } from './dom.js';
import { rgbCss, rampAt } from './colors.js';
import { ICON } from './icons.js';
import { shortDate, listDate } from './format.js';
import { filteredFlights, filteredPlanned } from './data.js';
import { selectRoute } from './selection.js';

const PANELS = [
  { key: 'insights', btn: insightsBtn, el: insightsEl, label: 'Insights' },
  { key: 'list', btn: listBtn, el: listEl, label: 'All flights' },
];

export function setupPanels() {
  for (const p of PANELS) {
    p.btn.innerHTML = `${p.label}${ICON.chevron}`;
    p.btn.onclick = () => togglePanel(p.key);
  }
  listEl.addEventListener('click', onListClick);
  listEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('tr[data-from]')) onListClick(e);
  });
  // A panel is a popover: Escape or a click anywhere outside it closes it.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.openPanel) {
      const btn = PANELS.find((p) => p.key === ui.openPanel).btn;
      togglePanel(ui.openPanel);
      btn.focus();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!ui.openPanel) return;
    if (PANELS.some((p) => p.el.contains(e.target) || p.btn.contains(e.target))) return;
    togglePanel(ui.openPanel);
  });
}

function togglePanel(name) {
  ui.openPanel = ui.openPanel === name ? null : name;
  // Sit just below the HUD as it is now (its height varies with the subline).
  const top = `${Math.round(hudEl.getBoundingClientRect().bottom + 10)}px`;
  for (const { key, btn, el } of PANELS) {
    el.style.setProperty('--panel-top', top);
    const on = ui.openPanel === key;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-expanded', on); // CSS turns the chevron up when open
    el.hidden = !on;
  }
  refreshPanel();
}

// Re-render whichever panel is open (after a filter change).
export function refreshPanel() {
  if (ui.openPanel === 'insights') renderInsights();
  if (ui.openPanel === 'list') renderFlightList();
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
  const r = scene.routes.find((x) => !!x.planned === planned && [x.from.code, x.to.code].sort().join('|') === key);
  if (r) selectRoute(r);
}

// ─── Insights ────────────────────────────────────────────────────────────────
const MONTHS = 'JFMAMJJASOND';
const monthName = (m) => new Date(2000, m, 1).toLocaleDateString('en-US', { month: 'short' });

// Top-n [key, count] pairs.
function top(counts, n = 6) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, n);
}

function tally(flights, keysOf) {
  const counts = {};
  for (const f of flights) for (const k of keysOf(f)) counts[k] = (counts[k] || 0) + 1;
  return counts;
}

// Year × month heatmap on the arc ramp; empty months stay as faint cells.
function heatmap(flights) {
  const byYear = tally(flights, (f) => [f.year]);
  const byMonth = tally(flights, (f) => [f.date.slice(0, 7)]);
  const years = Object.keys(byYear).sort();
  if (!years.length) return '';
  const maxMonth = Math.max(1, ...Object.values(byMonth));
  const cells = (y) =>
    [...MONTHS]
      .map((_, m) => {
        const n = byMonth[`${y}-${String(m + 1).padStart(2, '0')}`] || 0;
        const bg = n ? `background:${rgbCss(rampAt(n / maxMonth))}` : '';
        return `<span class="hm-c${n ? '' : ' hm-0'}" style="${bg}" title="${monthName(m)} ${y}: ${n} flight${n !== 1 ? 's' : ''}"></span>`;
      })
      .join('');
  return (
    `<div class="hm"><span></span>${[...MONTHS].map((m) => `<span class="hm-m">${m}</span>`).join('')}<span></span>` +
    years.map((y) => `<span class="hm-y">${y}</span>${cells(y)}<span class="hm-v">${byYear[y]}</span>`).join('') +
    `</div>`
  );
}

const section = (title, body) => (body ? `<div class="ins-section"><h3>${title}</h3>${body}</div>` : '');
const insRow = (label, value) => `<div class="ins-row"><span>${label}</span><span class="v">${value}</span></div>`;

function renderInsights() {
  const flights = filteredFlights();
  const { airportByCode } = store;

  const routeRows = top(tally(flights, (f) => [[f.from, f.to].sort().join(' – ')]))
    .map(([k, n]) => insRow(k, `${n}×`))
    .join('');
  const apRows = top(tally(flights, (f) => [f.from, f.to]))
    .map(([c, n]) => insRow(`${airportByCode[c].name} <span style="color:var(--muted)">${c}</span>`, n))
    .join('');
  const longest = flights.reduce((m, f) => (f.miles > (m ? m.miles : 0) ? f : m), null);
  const upcomingRows = filteredPlanned()
    .map((f) => insRow(`${shortDate(f.date)} · ${f.from} → ${f.to}`, f.flight || f.airline))
    .join('');

  insightsEl.innerHTML =
    section('By month', heatmap(flights)) +
    section('Top routes', routeRows) +
    section('Most-visited airports', apRows) +
    section(
      'Longest flight',
      longest &&
        insRow(`${airportByCode[longest.from].name} – ${airportByCode[longest.to].name}`, `${longest.miles.toLocaleString()} mi`)
    ) +
    section('Upcoming', upcomingRows);
}
