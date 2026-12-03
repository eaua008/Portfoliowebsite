import type { ComponentType } from 'react';
import About from '../components/About';
import Skills from '../components/Skills';
import Projects from '../components/Projects';
import Experience from '../components/Experience';
import Education from '../components/Education';
import Contact from '../components/Contact';

export interface RoomSection {
  id: string;
  num: string;
  label: string;
  kanji: string;
  height: number;
  Component: ComponentType;
}

// Each section becomes a monolith standing in the chamber.
export const SECTIONS: RoomSection[] = [
  { id: 'about', num: '01', label: 'About', kanji: '自己', height: 3.2, Component: About },
  { id: 'skills', num: '02', label: 'Skills', kanji: '技術', height: 3.8, Component: Skills },
  { id: 'projects', num: '03', label: 'Projects', kanji: '作品', height: 4.3, Component: Projects },
  { id: 'experience', num: '04', label: 'Experience', kanji: '経験', height: 4.3, Component: Experience },
  { id: 'education', num: '05', label: 'Education', kanji: '教育', height: 3.8, Component: Education },
  { id: 'contact', num: '06', label: 'Contact', kanji: '連絡', height: 3.2, Component: Contact },
];

const ARC_RADIUS = 6.2;
const ARC_CENTER_Z = 1;
const ARC_SPREAD = (140 * Math.PI) / 180;

/** Position and facing angle of each monolith on the arc around the room centre. */
export function monolithPlacement(index: number, count = SECTIONS.length) {
  const angle = -ARC_SPREAD / 2 + (ARC_SPREAD * index) / (count - 1);
  const x = ARC_RADIUS * Math.sin(angle);
  const z = ARC_CENTER_Z - ARC_RADIUS * Math.cos(angle);
  return { x, z, angle };
}
