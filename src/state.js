// Shared mutable state. Modules import these objects and read/write their
// fields; nothing here does any work.
import { COLOR_MODES } from './colors.js';

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isMobile = () => window.matchMedia('(max-width: 640px)').matches;

// Loaded data (see data.js).
export const store = {
  data: null, // flights.json
  airportByCode: {},
  maxRouteCount: 1, // over all flown data, so a filter never repaints survivors
};

function savedColorMode() {
  try {
    const saved = localStorage.getItem('colorMode');
    if (COLOR_MODES.some((m) => m.id === saved)) return saved;
  } catch {}
  return 'frequency';
}

// What the user has chosen to see.
export const filters = {
  year: 'all',
  airlines: new Set(),
  planned: true, // show upcoming flights
  colorMode: savedColorMode(),
};

// Camera and input.
export const cam = {
  phi: 0,
  theta: 0.25,
  zoom: 1, // CSS-transform zoom on the canvas (not cobe scale)
  spinning: true, // auto-rotation on/off
  spinVel: 0, // eased auto-rotation speed (rad/frame)
  spinHoldUntil: 0, // auto-rotation waits until this time (after the intro / a drag)
  intro: null, // { t0, dur, from: [phi, theta] } while the spin-in runs
  flight: null, // { t0, dur, from, to } while flying to a selection
  pointer: null, // {x, y} while dragging, else null
  dragDist: 0, // px moved during a drag, to tell clicks from drags
  pinchDist: 0, // finger spread during a 2-finger pinch (touch zoom)
};

// What's on the globe under the current filters (see scene.js).
export const scene = {
  codes: [], // airport codes present
  routes: [], // [{ from, to, flights, pts, planned? }]
  planned: [], // [{ flight, color, pts }] dashed arcs on the 2D overlay
  plannedOnlyCodes: [], // airports reached only by planned flights (drawn as rings)
  selected: null, // { kind:'airport', code, lat, lng } | { kind:'route', from, to }
};

// The intro reveal: arcs and stats are held until the spin-in is far enough along.
export const reveal = {
  done: false,
  at: 0,
  pendingScene: null, // { markers, arcs }
  pendingStats: null,
  statsDirty: false, // a filter change mid count-up wins over the animation
  lastStats: null,
};

export const ui = {
  openPanel: null, // 'insights' | 'list' | null: one side panel at a time
};
