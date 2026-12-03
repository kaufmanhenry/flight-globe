// Pointer input on the globe: drag to spin, hover/click to select, scroll and
// pinch to zoom.
import { cam } from './state.js';
import { canvas } from './dom.js';
import { THETA_MAX } from './geo.js';
import { setZoom } from './camera.js';
import { airportAt, routeAt, selectAirport, selectRoute, clearSelection } from './selection.js';

export function setupInteraction() {
  canvas.addEventListener('pointerdown', (e) => {
    if (cam.intro) { cam.intro = null; cam.spinHoldUntil = performance.now() + 1500; } // a grab ends the intro
    cam.flight = null;
    cam.pointer = { x: e.clientX, y: e.clientY };
    cam.dragDist = 0;
    canvas.style.cursor = 'grabbing';
  });
  window.addEventListener('pointerup', () => {
    if (cam.pointer) canvas.style.cursor = 'grab';
    cam.pointer = null;
  });
  window.addEventListener('pointermove', (e) => {
    if (cam.pinchDist) return; // ignore moves mid-pinch
    if (cam.pointer) {
      const dx = e.clientX - cam.pointer.x;
      const dy = e.clientY - cam.pointer.y;
      cam.dragDist += Math.abs(dx) + Math.abs(dy);
      cam.phi += dx / 220; // pan X
      cam.theta = Math.max(-THETA_MAX, Math.min(THETA_MAX, cam.theta + dy / 220)); // pan Y
      cam.pointer = { x: e.clientX, y: e.clientY };
    } else {
      const over = airportAt(e.clientX, e.clientY) || routeAt(e.clientX, e.clientY);
      canvas.style.cursor = over ? 'pointer' : 'grab'; // hover affordance
    }
  });
  canvas.addEventListener('click', (e) => {
    if (cam.dragDist > 6) return; // a drag, not a click
    const a = airportAt(e.clientX, e.clientY); // dots take priority over arcs
    if (a) return selectAirport(a);
    const r = routeAt(e.clientX, e.clientY);
    if (r) return selectRoute(r);
    clearSelection();
  });

  // Scroll to zoom (multiplicative so it feels even at every level).
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      setZoom(cam.zoom * Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false }
  );

  // Pinch to zoom (touch): two fingers spreading/closing scales the globe.
  const touchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        cam.pinchDist = touchDist(e.touches);
        cam.pointer = null; // cancel single-finger drag
        cam.dragDist = 1000; // suppress the post-pinch click
      }
    },
    { passive: false }
  );
  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length === 2 && cam.pinchDist) {
        e.preventDefault();
        const d = touchDist(e.touches);
        if (d > 0) setZoom(cam.zoom * (d / cam.pinchDist));
        cam.pinchDist = d;
      }
    },
    { passive: false }
  );
  const endPinch = (e) => { if (e.touches.length < 2) cam.pinchDist = 0; };
  canvas.addEventListener('touchend', endPinch);
  canvas.addEventListener('touchcancel', endPinch);
}
