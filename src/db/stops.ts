import * as THREE from 'three';
import { DB_SECTIONS, type PanelDef } from './sections';

/** One camera stop in the 3D world: the hero, or a group of manga panels. */
export interface Stop {
  key: string;
  index: number;
  sectionId: string | null; // null for the hero
  sectionStart: boolean;
  panels: PanelDef[];
}

export function buildStops(narrow: boolean): Stop[] {
  const stops: Stop[] = [{ key: 'hero', index: 0, sectionId: null, sectionStart: true, panels: [] }];
  for (const section of DB_SECTIONS) {
    const groups = narrow ? section.groups.flat().map((p) => [p]) : section.groups;
    groups.forEach((panels, gi) => {
      stops.push({
        key: `${section.id}-${gi}`,
        index: stops.length,
        sectionId: section.id,
        sectionStart: gi === 0,
        panels,
      });
    });
  }
  return stops;
}

/** Vertical spacing between stops; the camera drops straight down the shaft. */
export const shaft = { H: 10, D: 11 };

/** Where stop k sits: stacked straight down, all facing the camera. */
export function stopPose(k: number) {
  return { center: new THREE.Vector3(0, -k * shaft.H, 0), yaw: 0 };
}

export function stopNormal(yaw: number) {
  return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
}

/** World size of each stop's content, measured from the DOM (1 CSS px = 0.01 world units). */
export const stopSizes: { w: number; h: number }[] = [];
export const PX_TO_WORLD = 0.01;
export const DISTANCE_FACTOR = PX_TO_WORLD * 400; // drei Html transform: 1px = distanceFactor / 400
