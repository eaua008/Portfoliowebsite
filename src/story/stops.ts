import * as THREE from 'three';
import { STORY_SECTIONS, type PanelDef } from './MangaSections';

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
  for (const section of STORY_SECTIONS) {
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

/** Where stop k stands and which way it faces. The path winds left and right. */
export function stopPose(k: number) {
  if (k === 0) return { center: new THREE.Vector3(0, 0, 0), yaw: 0 };
  const side = k % 2 === 1 ? 1 : -1;
  const center = new THREE.Vector3(side * (7 + Math.sin(k * 1.7) * 2.5), Math.sin(k * 0.8) * 1.4, -k * 22);
  // panels turn to face the camera as it swings in from the opposite side
  const yaw = -side * (0.55 + Math.sin(k * 2.3) * 0.12);
  return { center, yaw };
}

export function stopNormal(yaw: number) {
  return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
}

/** World size of each stop's content, measured from the DOM (1 CSS px = 0.01 world units). */
export const stopSizes: { w: number; h: number }[] = [];
export const PX_TO_WORLD = 0.01;
export const DISTANCE_FACTOR = PX_TO_WORLD * 400; // drei Html transform: 1px = distanceFactor / 400
