/**
 * Shared, mutable scroll state read by the 3D scene every frame.
 * Kept outside React so scrolling never triggers re-renders.
 */
export const scrollState = {
  /** raw page progress 0..1 */
  progress: 0,
  /** eased progress the camera follows */
  smooth: 0,
  /** eased scroll speed, roughly -1..1 */
  velocity: 0,
};

let lastY = 0;
let lastT = 0;
let running = false;

function tick(t: number) {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const y = window.scrollY;
  scrollState.progress = Math.min(1, Math.max(0, y / max));
  scrollState.smooth += (scrollState.progress - scrollState.smooth) * 0.08;
  const dt = Math.max(1, t - lastT);
  const v = ((y - lastY) / dt) * 0.02; // px/ms → ~unit range
  scrollState.velocity += (Math.max(-1, Math.min(1, v)) - scrollState.velocity) * 0.1;
  lastY = y;
  lastT = t;
  if (running) requestAnimationFrame(tick);
}

export function startScrollTracking() {
  if (running) return;
  running = true;
  lastY = window.scrollY;
  lastT = performance.now();
  requestAnimationFrame(tick);
}

export function stopScrollTracking() {
  running = false;
}
