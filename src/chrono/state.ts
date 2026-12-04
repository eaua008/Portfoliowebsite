// Mutable state shared between the DOM scroll tracker and the 3D scene.
// Written on scroll, read every frame; kept outside React to avoid re-renders.
export const chrono = {
  /** Section position: integer = section index, fraction eases toward the next one near its end. */
  hour: 0,
  /** Project position inside the projects section (0..projects-1). */
  project: 0,
  /** Scroll velocity in px/frame, used for the time-warp effect. */
  velocity: 0,
  /** Raw section position without easing (keeps the world moving while you read). */
  raw: 0,
  /** Page scroll in px, drives the fly-through. */
  scroll: 0,
  /** How far the 3D view is framed to the right (fraction of screen width). */
  shift: 0,
  /** Narrow screens get a lighter, centred scene. */
  mobile: false,
};

export function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
