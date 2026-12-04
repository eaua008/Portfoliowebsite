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
  /** Scene position along the timeline (scene index + transition), drives the camera tour. */
  scene: 0,
  /** Fixed DOM layers for each scene; the 3D view places them in the world. */
  sceneEls: [] as HTMLElement[],
  sceneHours: [] as number[],
  sceneProjects: [] as (number | null)[],
  /** Current vertical scroll (px) of each scene's content inside its panel. */
  sceneTy: [] as number[],
  /** Projects whose "See more" photos are open (their floating image steps aside). */
  openProjects: [] as boolean[],
  /** Bumped whenever the scenes are re-measured. */
  layoutVersion: 0,
  /** Narrow screens get a lighter, centred scene. */
  mobile: false,
};

export function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
