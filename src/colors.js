// Airline brand colors, the sky-blue ramp, and the color-mode options.

// ─── Airline colors (RGB 0–1) ────────────────────────────────────────────────
export const AIRLINE_COLORS = {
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
export const AIRLINE_IATA = {
  'Delta': 'DL', 'United': 'UA', 'American': 'AA', 'Southwest': 'WN', 'JetBlue': 'B6',
  'Alaska': 'AS', 'Aer Lingus': 'EI', 'Swiss': 'LX', 'Lufthansa': 'LH', 'Sky Airline': 'H2',
  'Condor': 'DE', 'TAP': 'TP', 'LEVEL': 'LL',
};

// A brand color if we have one, else a stable hashed hue.
export function airlineColor(name) {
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

export const rgbCss = ([r, g, b], a = 1) =>
  `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;

// Sequential sky-blue ramp (OKLCH hue 238, L 0.50→0.95), dark surface: more =
// lighter. Every step clears 3:1 on --bg (darkest 3.5:1); validated as an
// ordinal ramp (monotone lightness, single hue). Gold stays for airports.
export const RAMP_HEX = ['#006ba4', '#0a82b9', '#3e98cd', '#64afdf', '#88c6ef', '#adddfd', '#d3f4ff'];
export const RAMP = RAMP_HEX.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));

export function rampAt(t) {
  const x = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x)), f = x - i;
  return RAMP[i].map((v, j) => v + (RAMP[i + 1][j] - v) * f);
}

// What arc color encodes. Frequency and year are one-hue ramps; airline is the
// brand palette (identity, backed by the logo legend).
export const COLOR_MODES = [
  { id: 'frequency', label: 'Most flown' },
  { id: 'year', label: 'Year' },
  { id: 'airline', label: 'Airline' },
];
