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

let lastY = 0;
let lastT = 0;
let running = false;

function tick(t: number) {
  const y = window.scrollY;
  scrollState.stop = Math.min(scrollState.maxStop, Math.max(0, y / window.innerHeight));
  scrollState.smoothStop += (scrollState.stop - scrollState.smoothStop) * 0.085;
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
  window.addEventListener('pointermove', onPointer, { passive: true });
  requestAnimationFrame(tick);
}

export function stopScrollTracking() {
  running = false;
  window.removeEventListener('pointermove', onPointer);
}
