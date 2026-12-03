// Share image (#og). Open /#og: once the intro settles on Boston and the stats
// finish counting, the live globe is composed with the headline into a
// 1200×630 JPEG and a Download button appears. Save it as public/og.jpg and
// redeploy.
import { cam, reveal } from './state.js';
import { canvas, plannedCanvas } from './dom.js';
import { EARTH_MILES } from './stats.js';

export const OG = location.hash === '#og';
// Switching to #og on an open page is only a hash change; reload so it applies.
window.addEventListener('hashchange', () => location.hash === '#og' && location.reload());

let fontsReady = false;
let done = false;

export function prepareOg() {
  cam.spinning = false; // hold the home view for the shot
  document.fonts.ready.then(() => (fontsReady = true));
}

// Called every frame; composes once everything has settled.
export function maybeComposeOg(now, starTile) {
  if (OG && !done && fontsReady && reveal.done && !cam.intro && now - reveal.at > 2500) composeOg(starTile);
}

function composeOg(starTile) {
  done = true;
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
  const s = reveal.lastStats;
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
