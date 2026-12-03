import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

/**
 * Shared, mutable scroll state read by the 3D scene every frame.
 * Kept outside React so scrolling never triggers re-renders.
 * One viewport height of scrolling moves the camera one stop.
 */
export const scrollState = {
  /** raw stop position (scrollY / viewport height) */
  stop: 0,
  /** eased stop position the camera follows */
  smoothStop: 0,
  /** eased scroll speed, roughly -1..1 */
  velocity: 0,
  /** pointer position, -1..1 */
  px: 0,
  py: 0,
  maxStop: 0,
};

let lenis: Lenis | null = null;
let snapTimer = 0;
let lastY = 0;
let lastT = 0;
let running = false;

function tick(t: number) {
  lenis?.raf(t);
  const y = window.scrollY;
  scrollState.stop = Math.min(scrollState.maxStop, Math.max(0, y / window.innerHeight));
  // Lenis already eases the scroll, so only a light extra smoothing here
  scrollState.smoothStop += (scrollState.stop - scrollState.smoothStop) * 0.18;
  const dt = Math.max(1, t - lastT);
  const v = ((y - lastY) / dt) * 0.02;
  scrollState.velocity += (Math.max(-1, Math.min(1, v)) - scrollState.velocity) * 0.1;
  lastY = y;
  lastT = t;
  if (running) requestAnimationFrame(tick);
}

function onPointer(e: PointerEvent) {
  scrollState.px = (e.clientX / window.innerWidth) * 2 - 1;
  scrollState.py = -((e.clientY / window.innerHeight) * 2 - 1);
}

export function startScrollTracking() {
  if (running) return;
  running = true;
  lastY = window.scrollY;
  lastT = performance.now();
  scrollState.smoothStop = window.scrollY / window.innerHeight;
  // inertial wheel scrolling; touch keeps the phone's native momentum
  lenis = new Lenis({ lerp: 0.075, wheelMultiplier: 0.9, smoothWheel: true });
  lenis.on('scroll', scheduleSnap);
  window.addEventListener('touchend', scheduleSnap, { passive: true });
  window.addEventListener('pointermove', onPointer, { passive: true });
  requestAnimationFrame(tick);
}

/** After the user stops scrolling, glide to the nearest stop so panels end up framed. */
function scheduleSnap() {
  window.clearTimeout(snapTimer);
  snapTimer = window.setTimeout(() => {
    const vh = window.innerHeight;
    const target = Math.round(window.scrollY / vh) * vh;
    if (Math.abs(target - window.scrollY) > 2) scrollToY(target);
  }, 180);
}

export function scrollToY(y: number) {
  if (lenis) lenis.scrollTo(y, { duration: 1.1, easing: (x) => 1 - Math.pow(1 - x, 3) });
  else window.scrollTo({ top: y, behavior: 'smooth' });
}

export function stopScrollTracking() {
  running = false;
  window.clearTimeout(snapTimer);
  window.removeEventListener('touchend', scheduleSnap);
  lenis?.destroy();
  lenis = null;
  window.removeEventListener('pointermove', onPointer);
}
