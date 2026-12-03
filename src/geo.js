// Globe geometry: replicates cobe v2's projection so the 2D overlay, hit-testing
// and tooltips line up exactly with what cobe draws.
import { cam } from './state.js';

export const DEG = Math.PI / 180;
export const THETA_MAX = 1.4; // clamp vertical pan so the poles don't flip

// How far arcs rise above the surface (cobe arcHeight). At 0.45 the longest
// southern route (Houston–Santiago) arced out past the globe's lower edge and
// hung in space; 0.3 keeps every route on or near the disc.
export const ARC_HEIGHT = 0.3;

// Home view: Boston centered left-right (phi = 3π/2 − lng puts a longitude at
// the front), sitting a little above center so Europe and South America fit.
export const HOME = { phi: 1.5 * Math.PI - -71.0096 * DEG, theta: 0.6 };
export const HOME_CODE = 'BOS';

// Mirrors cobe's U()/O(): sphere radius 0.8, scale 1 (we zoom via CSS, not
// cobe), offset 0, square canvas (aspect 1). Uses the live phi/theta.
export function unit(lat, lng) {
  const latR = lat * DEG;
  const lngR = lng * DEG - Math.PI;
  const cl = Math.cos(latR);
  return [-cl * Math.cos(lngR), Math.sin(latR), cl * Math.sin(lngR)];
}

// 3D point → normalized canvas x,y + whether it faces the camera.
export function projO([x, y, z]) {
  const ct = Math.cos(cam.theta), st = Math.sin(cam.theta);
  const cp = Math.cos(cam.phi), sp = Math.sin(cam.phi);
  const c = cp * x + sp * z;
  const s = sp * st * x + ct * y - cp * st * z;
  const front = -sp * ct * x + st * y + cp * ct * z >= 0;
  return { nx: (c + 1) / 2, ny: (1 - s) / 2, front };
}

export function project(lat, lng) {
  const u = unit(lat, lng);
  return projO([u[0] * 0.8, u[1] * 0.8, u[2] * 0.8]);
}

// Inverse of unit(): a 3D point back to [lat, lng].
export function latLngOf([x, y, z]) {
  const o = Math.hypot(x, y, z);
  return [Math.asin(y / o) / DEG, (Math.atan2(z, -x) + Math.PI) / DEG];
}

// Arc apex (cobe X()): the raised midpoint of the two endpoints.
export function arcApex(fLat, fLng, tLat, tLng) {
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
export function arcPoints(fLat, fLng, tLat, tLng, n = 48) {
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
export function visible(p) {
  const x = 2 * p.nx - 1, y = 1 - 2 * p.ny;
  return p.front || x * x + y * y > 0.64;
}
