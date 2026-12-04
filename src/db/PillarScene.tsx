import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, MeshReflectorMaterial, Stars, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import portraitImg from '../assets/images/portrait.jpg';
import { scrollState } from './scrollState';
import { DISTANCE_FACTOR, PX_TO_WORLD, stopSizes, type Stop } from './stops';

/*
 * "Pillar worlds": each section is a monolith pillar rising out of a mirror
 * floor. Scrolling sinks the current pillar and raises the next, and the world
 * around it changes with it: sky, light and a centrepiece (clock, planet,
 * lattice, gate, halo). The camera never zooms or turns.
 */

const BG = '#070917';
const FOV_WIDE = 46;
const FOV_NARROW = 58;
const CAM_D = 11;
const FLOOR_Y = -5;
const GLOW = '#e4dcff';

/* Materials that take the current world's glow colour. */
const glowMats = new Set<THREE.MeshBasicMaterial>();
const regGlow = (m: THREE.MeshBasicMaterial | null) => {
  if (m) glowMats.add(m);
};
const skyMats = new Set<THREE.MeshBasicMaterial>();
const regSky = (m: THREE.MeshBasicMaterial | null) => {
  if (m) skyMats.add(m);
};

const rand = (n: number) => {
  const x = Math.sin(n * 91.37) * 10000;
  return x - Math.floor(x);
};

/* ------------------------------------------------------------------ */
/* Camera: fixed, only a soft pointer parallax                           */
/* ------------------------------------------------------------------ */
function CameraRig({ narrow }: { narrow: boolean }) {
  const { camera } = useThree();
  useFrame(({ clock }) => {
    const cam = camera as THREE.PerspectiveCamera;
    const fov = narrow ? FOV_NARROW : FOV_WIDE;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.far = 160;
      cam.updateProjectionMatrix();
    }
    const t = clock.elapsedTime;
    camera.position.set(scrollState.px * 0.35, 0.6 + Math.sin(t * 0.25) * 0.05 + scrollState.py * 0.18, CAM_D);
    camera.lookAt(0, 0.1, 0);
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* The clock                                                             */
/* ------------------------------------------------------------------ */
const NUMERALS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const GLYPHS = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

function makeClockFace() {
  const S = 2048;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const R = S / 2;
  g.translate(R, R);
  const inner = R * 0.6;

  // silver annulus
  const grad = g.createRadialGradient(0, 0, inner, 0, 0, R);
  grad.addColorStop(0, '#9fa3c4');
  grad.addColorStop(0.5, '#d9dbee');
  grad.addColorStop(1, '#b4b8d6');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, R * 0.995, 0, Math.PI * 2);
  g.arc(0, 0, inner, 0, Math.PI * 2, true);
  g.fill();

  g.strokeStyle = 'rgba(40,42,70,0.55)';
  for (const [r, w] of [[R * 0.99, 4], [R * 0.93, 3], [R * 0.885, 2], [R * 0.7, 2], [inner + 2, 4]] as const) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  }

  // rune band on the outer rim
  g.fillStyle = 'rgba(40,42,70,0.6)';
  g.font = '34px serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const n = 120;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.fillText(GLYPHS[Math.floor(rand(i * 3.3) * GLYPHS.length)], 0, -R * 0.96);
    g.restore();
  }

  // minute ticks
  for (let i = 0; i < 60; i++) {
    g.save();
    g.rotate((i / 60) * Math.PI * 2);
    g.fillStyle = 'rgba(30,32,56,0.8)';
    const major = i % 5 === 0;
    g.fillRect(major ? -5 : -2, -R * 0.925, major ? 10 : 4, major ? 46 : 24);
    g.restore();
  }

  // numerals
  g.fillStyle = '#1b1c30';
  g.font = '600 150px "Times New Roman", Georgia, serif';
  NUMERALS.forEach((num, i) => {
    g.save();
    g.rotate((i / 12) * Math.PI * 2);
    g.fillText(num, 0, -R * 0.79);
    g.restore();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function Hand({ length, width, color }: { length: number; width: number; color: string }) {
  return (
    <group>
      <mesh position={[0, length / 2, 0]}>
        <boxGeometry args={[width, length, 0.1]} />
        <meshStandardMaterial color={color} metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, length + width * 1.6, 0]}>
        <coneGeometry args={[width * 1.6, width * 3.2, 4]} />
        <meshStandardMaterial color={color} metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, -length * 0.18, 0]}>
        <boxGeometry args={[width * 0.8, length * 0.36, 0.1]} />
        <meshStandardMaterial color={color} metalness={0.7} roughness={0.35} />
      </mesh>
    </group>
  );
}

function Clock({ count, position, radius }: { count: number; position: [number, number, number]; radius: number }) {
  const face = useMemo(() => makeClockFace(), []);
  const hour = useRef<THREE.Group>(null);
  const minute = useRef<THREE.Group>(null);
  const step = (Math.PI * 2) / Math.max(12, count);
  useFrame(({ clock }) => {
    const s = scrollState.smoothStop;
    if (hour.current) hour.current.rotation.z = -s * step;
    if (minute.current) minute.current.rotation.z = -s * Math.PI * 2 - clock.elapsedTime * 0.02;
  });
  return (
    <group position={position}>
      <mesh>
        <circleGeometry args={[radius, 128]} />
        <meshBasicMaterial map={face} transparent toneMapped={false} color="#c9cbe2" />
      </mesh>
      <group ref={hour} position={[0, 0, 0.2]}>
        <Hand length={radius * 0.5} width={0.32} color="#24263d" />
      </group>
      <group ref={minute} position={[0, 0, 0.35]}>
        <Hand length={radius * 0.74} width={0.18} color="#2d3050" />
      </group>
      <mesh position={[0, 0, 0.5]}>
        <cylinderGeometry args={[0.45, 0.45, 0.2, 32]} />
        <meshStandardMaterial color="#2d3050" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Chains: elongated torus links, instanced                              */
/* ------------------------------------------------------------------ */
interface ChainDef {
  from: THREE.Vector3;
  to: THREE.Vector3;
  size: number;
}

function Chains({ chains }: { chains: ChainDef[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const mats = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const xAxis = new THREE.Vector3(1, 0, 0);
    chains.forEach((c) => {
      const dir = c.to.clone().sub(c.from);
      const len = dir.length();
      dir.normalize();
      const spacing = c.size * 1.55;
      const n = Math.floor(len / spacing);
      const base = new THREE.Quaternion().setFromUnitVectors(xAxis, dir);
      for (let i = 0; i < n; i++) {
        const q = base.clone().multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, i % 2 ? Math.PI / 2 : 0));
        const p = c.from.clone().addScaledVector(dir, i * spacing);
        out.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(c.size * 1.45, c.size, c.size)));
      }
    });
    return out;
  }, [chains]);

  useEffect(() => {
    mats.forEach((m, i) => ref.current?.setMatrixAt(i, m));
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [mats]);

  return (
    <instancedMesh key={mats.length} ref={ref} args={[undefined, undefined, mats.length]}>
      <torusGeometry args={[0.55, 0.16, 10, 24]} />
      <meshStandardMaterial color="#3a3d5c" metalness={0.85} roughness={0.32} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/* Monolith field on the floor and blocks floating in the sky            */
/* ------------------------------------------------------------------ */
function Monoliths() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const out: { p: THREE.Vector3; s: THREE.Vector3 }[] = [];
    for (let i = 0; out.length < 220 && i < 2000; i++) {
      const x = (rand(i * 1.7) * 2 - 1) * 46;
      const z = -6 - rand(i * 2.9) * 60;
      if (Math.abs(x) < 3.5 && z > -22) continue; // keep the centre clear
      const near = 1 - Math.min(1, Math.abs(x) / 46);
      const h = 0.6 + Math.pow(rand(i * 4.1), 2.2) * (5 + near * 6);
      const w = 0.6 + rand(i * 5.3) * 1.3;
      out.push({ p: new THREE.Vector3(x, FLOOR_Y + h / 2, z), s: new THREE.Vector3(w, h, w * (0.8 + rand(i) * 0.4)) });
    }
    return out;
  }, []);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    items.forEach((it, i) => {
      m.compose(it.p, q, it.s);
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <boxGeometry />
      <meshStandardMaterial color="#4b4f7c" metalness={0.45} roughness={0.4} />
    </instancedMesh>
  );
}

function FloatingBlocks() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        x: (rand(i * 7.7) * 2 - 1) * 34,
        y: 9 + rand(i * 3.1) * 12,
        z: -12 - rand(i * 5.9) * 34,
        h: 1.5 + rand(i * 2.2) * 4,
        w: 0.4 + rand(i * 8.1) * 0.7,
        ph: rand(i * 9.4) * 6.28,
      })),
    [],
  );
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    items.forEach((it, i) => {
      p.set(it.x, it.y + Math.sin(t * 0.3 + it.ph) * 0.35, it.z);
      q.setFromEuler(e.set(0, it.ph + t * 0.05, 0));
      sc.set(it.w, it.h, it.w);
      m.compose(p, q, sc);
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <boxGeometry />
      <meshStandardMaterial color="#8c8fb8" metalness={0.6} roughness={0.3} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/* Light rings: the orbit trail and the circles on the floor             */
/* ------------------------------------------------------------------ */
function OrbitRings() {
  const a = useRef<THREE.Mesh>(null);
  const b = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    const boost = 1 + Math.min(Math.abs(scrollState.velocity) * 0.002, 3);
    if (a.current) a.current.rotation.z += dt * 0.12 * boost;
    if (b.current) b.current.rotation.z -= dt * 0.08 * boost;
  });
  return (
    <group position={[0, -1.2, -12]} rotation={[Math.PI / 2 - 0.22, 0.12, 0]}>
      <mesh ref={a}>
        <torusGeometry args={[13, 0.045, 8, 200, Math.PI * 1.35]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} transparent opacity={0.55} />
      </mesh>
      <mesh ref={b} scale={0.72}>
        <torusGeometry args={[13, 0.04, 8, 200, Math.PI * 0.9]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} transparent opacity={0.5} />
      </mesh>
    </group>
  );
}

function makeRuneRing() {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.translate(S / 2, S / 2);
  g.fillStyle = 'rgba(228,220,255,0.9)';
  g.font = '26px serif';
  g.textAlign = 'center';
  for (let i = 0; i < 90; i++) {
    g.save();
    g.rotate((i / 90) * Math.PI * 2);
    g.fillText(GLYPHS[Math.floor(rand(i * 5.1) * GLYPHS.length)], 0, -S / 2 + 40);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function FloorCircles() {
  const runes = useMemo(() => makeRuneRing(), []);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.z += dt * 0.02;
  });
  const ring = (r: number, w: number, o: number) => (
    <mesh key={r}>
      <ringGeometry args={[r, r + w, 160]} />
      <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} transparent opacity={o} />
    </mesh>
  );
  return (
    <group position={[0, FLOOR_Y + 0.02, -12]} rotation={[-Math.PI / 2, 0, 0]}>
      <group ref={g}>
        {ring(5, 0.04, 0.3)}
        {ring(9, 0.06, 0.45)}
        {ring(9.6, 0.03, 0.4)}
        {ring(15, 0.05, 0.22)}
        <mesh>
          <planeGeometry args={[21, 21]} />
          <meshBasicMaterial ref={regGlow} map={runes} transparent opacity={0.28} toneMapped={false} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

function Floor() {
  return (
    <mesh position={[0, FLOOR_Y, -30]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[200, 120]} />
      <MeshReflectorMaterial
        resolution={512}
        mirror={0.7}
        mixBlur={1.2}
        mixStrength={7}
        blur={[200, 60]}
        depthScale={0}
        color="#141836"
        metalness={0.5}
        roughness={0.55}
      />
    </mesh>
  );
}

/** A soft glow on the horizon behind the clock, so the monoliths stand out. */
function SkyGlow() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(256, 300, 10, 256, 300, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <mesh position={[0, 4, -95]}>
      <planeGeometry args={[260, 150]} />
      <meshBasicMaterial ref={regSky} map={tex} transparent fog={false} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Portrait and stops                                                    */
/* ------------------------------------------------------------------ */
function Portrait({ position, scale }: { position: [number, number, number]; scale: number }) {
  const tex = useTexture(portraitImg);
  tex.colorSpace = THREE.SRGBColorSpace;
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) group.current.position.y = position[1] + Math.sin(t * 0.6) * 0.06;
  });
  return (
    <group ref={group} position={position} scale={scale}>
      <mesh position={[0, 0, -0.03]}>
        <planeGeometry args={[3.16, 4.16]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} transparent opacity={0.45} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[3.08, 4.08]} />
        <meshBasicMaterial color="#0c0c1f" />
      </mesh>
      <mesh>
        <planeGeometry args={[3, 4]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Worlds: every section opens its own world around its pillar           */
/* ------------------------------------------------------------------ */
interface World {
  piece: number; // which centrepiece rises behind the pillar
  sky: string;
  fog: string;
  glow: string;
  light: string;
  haze: string;
}

const WORLDS: World[] = [
  { piece: 0, sky: '#070917', fog: '#12163a', glow: '#e4dcff', light: '#b9aaff', haze: '#7876dc' }, // overview: the clock
  { piece: 1, sky: '#040a18', fog: '#0b1c3c', glow: '#d2e8ff', light: '#78a8ff', haze: '#4a7ad8' }, // about: a ringed planet
  { piece: 2, sky: '#03100f', fog: '#08282a', glow: '#c8fff4', light: '#4fd8c8', haze: '#2c9e96' }, // skills: a crystal lattice
  { piece: 3, sky: '#120810', fog: '#2a1424', glow: '#ffe0cf', light: '#ff9a86', haze: '#c0506a' }, // projects: a gate at dusk
  { piece: 4, sky: '#0c0617', fog: '#211038', glow: '#f1d9ff', light: '#cf8cff', haze: '#8a4ad0' }, // experience: a gyroscope halo
  { piece: 0, sky: '#0b0d18', fog: '#22203a', glow: '#fff1d2', light: '#ffcf86', haze: '#b08a4a' }, // education: the golden clock
  { piece: 1, sky: '#050816', fog: '#0f1a36', glow: '#e0f0ff', light: '#9ad0ff', haze: '#5a8ad0' }, // contact
];
const SECTION_WORLD: Record<string, number> = { about: 1, skills: 2, projects: 3, experience: 4, education: 5, contact: 6 };
const worldOf = (stop: Stop | undefined) => (stop?.sectionId ? SECTION_WORLD[stop.sectionId] ?? 0 : 0);

/** How far each centrepiece has risen (0 hidden below the floor, 1 fully up). */
const pieceWeights = [1, 0, 0, 0, 0];
const worldLights = new Set<THREE.PointLight>();
const regLight = (l: THREE.PointLight | null) => {
  if (l) worldLights.add(l);
};

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

function WorldDirector({ stops }: { stops: Stop[] }) {
  const { scene } = useThree();
  const c = useMemo(() => ({ a: new THREE.Color(), b: new THREE.Color() }), []);
  const parsed = useMemo(
    () =>
      WORLDS.map((w) => ({
        sky: new THREE.Color(w.sky),
        fog: new THREE.Color(w.fog),
        glow: new THREE.Color(w.glow),
        light: new THREE.Color(w.light),
        haze: new THREE.Color(w.haze),
      })),
    [],
  );
  useFrame(() => {
    const s = Math.min(Math.max(scrollState.smoothStop, 0), stops.length - 1);
    const k = Math.floor(s);
    const t = ease((s - k - 0.15) / 0.7);
    const A = parsed[worldOf(stops[k])];
    const B = parsed[worldOf(stops[Math.min(k + 1, stops.length - 1)])];
    const mix = (key: 'sky' | 'fog' | 'glow' | 'light' | 'haze', out: THREE.Color) => out.copy(A[key]).lerp(B[key], t);

    if (scene.background instanceof THREE.Color) mix('sky', scene.background);
    if (scene.fog) mix('fog', (scene.fog as THREE.Fog).color);
    mix('glow', c.a);
    glowMats.forEach((m) => m.color.copy(c.a));
    mix('haze', c.b);
    skyMats.forEach((m) => m.color.copy(c.b));
    mix('light', c.a);
    worldLights.forEach((l) => l.color.copy(c.a));

    pieceWeights.fill(0);
    pieceWeights[WORLDS[worldOf(stops[k])].piece] += 1 - t;
    pieceWeights[WORLDS[worldOf(stops[Math.min(k + 1, stops.length - 1)])].piece] += t;
  });
  return null;
}

/** Raises a centrepiece out of the mirror floor while its world is open. */
function Riser({ piece, y, children }: { piece: number; y: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const w = useRef(piece === 0 ? 1 : 0);
  useFrame((_, dt) => {
    w.current += (pieceWeights[piece] - w.current) * Math.min(1, dt * 4);
    if (!g.current) return;
    g.current.position.y = y - (1 - ease(w.current)) * 30;
    g.current.visible = w.current > 0.005;
  });
  return (
    <group ref={g} position={[0, y, -46]}>
      {children}
    </group>
  );
}

function Planet() {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.y += dt * 0.05;
  });
  return (
    <group ref={g} rotation={[0.35, 0, 0.2]}>
      <mesh>
        <sphereGeometry args={[7, 64, 64]} />
        <meshStandardMaterial color="#3c4677" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[11, 0.08, 8, 200]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} transparent opacity={0.85} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[12, 14.5, 160]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} transparent opacity={0.12} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Lattice() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const pts = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (let x = -4; x <= 4; x++)
      for (let y = -4; y <= 4; y++)
        for (let z = -4; z <= 4; z++) {
          const r = Math.hypot(x, y, z);
          if (r > 2.6 && r < 4.3 && rand(x * 13 + y * 7 + z * 3) > 0.35) out.push(new THREE.Vector3(x * 1.7, y * 1.7, z * 1.7));
        }
    return out;
  }, []);
  useEffect(() => {
    const m = new THREE.Matrix4();
    pts.forEach((p, i) => {
      m.makeTranslation(p.x, p.y, p.z);
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [pts]);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current) {
      g.current.rotation.y += dt * 0.12;
      g.current.rotation.x += dt * 0.04;
    }
  });
  return (
    <group ref={g}>
      <instancedMesh ref={ref} args={[undefined, undefined, pts.length]}>
        <boxGeometry args={[0.55, 0.55, 0.55]} />
        <meshStandardMaterial color="#5e7f8a" metalness={0.6} roughness={0.25} />
      </instancedMesh>
      <mesh>
        <icosahedronGeometry args={[2, 0]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} wireframe />
      </mesh>
    </group>
  );
}

function Gate() {
  const ring = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ring.current) ring.current.rotation.z += dt * 0.15;
  });
  const stone = <meshStandardMaterial color="#3e3550" metalness={0.4} roughness={0.45} />;
  return (
    <group>
      {[-8, 8].map((x) => (
        <mesh key={x} position={[x, -2, 0]}>
          <boxGeometry args={[2.4, 22, 2.4]} />
          {stone}
        </mesh>
      ))}
      <mesh position={[0, 9.6, 0]}>
        <boxGeometry args={[20, 2, 2.6]} />
        {stone}
      </mesh>
      <mesh ref={ring} position={[0, 0, 0]}>
        <torusGeometry args={[6, 0.07, 8, 160, Math.PI * 1.6]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.5]}>
        <circleGeometry args={[5.8, 64]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} transparent opacity={0.08} />
      </mesh>
    </group>
  );
}

function Halo() {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, dt) => {
    rings.current.forEach((r, i) => {
      if (!r) return;
      r.rotation.x += dt * (0.1 + i * 0.06);
      r.rotation.y += dt * (0.07 - i * 0.03);
    });
  });
  return (
    <group>
      {[10, 7.6, 5.2].map((r, i) => (
        <mesh key={r} ref={(m) => (rings.current[i] = m)}>
          <torusGeometry args={[r, 0.16, 12, 160]} />
          <meshStandardMaterial color="#6b6390" metalness={0.8} roughness={0.25} />
        </mesh>
      ))}
      <mesh>
        <sphereGeometry args={[1.4, 32, 32]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A ring of light that sweeps out across the floor while a new world opens. */
function OpeningWave() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const f = scrollState.smoothStop - Math.floor(scrollState.smoothStop);
    const r = 1 + ease(f) * 55;
    if (ref.current) ref.current.scale.setScalar(r);
    if (mat.current) mat.current.opacity = Math.sin(Math.PI * Math.min(1, Math.max(0, f))) * 0.85;
  });
  return (
    <mesh ref={ref} position={[0, FLOOR_Y + 0.04, -1]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[1, 1.012, 200]} />
      <meshBasicMaterial
        ref={(m) => {
          mat.current = m;
          regGlow(m);
        }}
        color={GLOW}
        toneMapped={false}
        transparent
        opacity={0}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* A stop is a pillar: the content is carved into its face               */
/* ------------------------------------------------------------------ */
const RISE = 14;

function PillarStop({ stop, active, visible, narrow, hero }: { stop: Stop; active: boolean; visible: boolean; narrow: boolean; hero: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const group = useRef<THREE.Group>(null);
  const isHero = stop.index === 0;
  const { size } = useThree();
  const [fit, setFit] = useState(1);
  const [dims, setDims] = useState({ w: 6, h: 5 });
  const baseY = narrow ? -0.2 : -0.9;

  // the current pillar sinks back into the floor while the next one rises out of it
  const lastOpacity = useRef(-1);
  useFrame(() => {
    const d = stop.index - scrollState.smoothStop;
    const sink = ease(Math.abs(d) * 1.1);
    if (group.current) {
      group.current.position.y = baseY - sink * RISE;
      group.current.visible = sink < 0.999;
    }
    const op = Math.round(Math.min(1, Math.max(0, 1 - Math.max(0, Math.abs(d) - 0.06) * 2.2)) * 50) / 50;
    if (op === lastOpacity.current || !ref.current) return;
    lastOpacity.current = op;
    ref.current.style.opacity = String(op);
    ref.current.style.visibility = op === 0 ? 'hidden' : 'visible';
  });

  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => {
    ref.current = node;
    lastOpacity.current = -1;
    setEl(node);
  }, []);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      let w = el.offsetWidth * PX_TO_WORLD;
      let h = el.offsetHeight * PX_TO_WORLD;
      if (isHero) {
        if (narrow) h += 3.6;
        else w += 4.2;
      }
      stopSizes[stop.index] = { w, h };
      setDims({ w, h });
      const fov = narrow ? FOV_NARROW : FOV_WIDE;
      const vh = 2 * CAM_D * Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      const vw = vh * (size.width / size.height);
      setFit(Math.min(1, (vh * (narrow ? 0.66 : 0.6)) / (h + 0.9), (vw * (narrow ? 0.9 : 0.7)) / (w + 0.9)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, stop.index, isHero, narrow, size.width, size.height]);

  const textOffset: [number, number, number] = isHero ? (narrow ? [0, -2.0, 0.05] : [-2.1, 0, 0.05]) : [0, 0, 0.05];
  const top = dims.h / 2 + 0.35;
  const bottom = -40;
  const pw = dims.w + 0.7;

  return (
    <group ref={group} position={[0, baseY - RISE, 0]} scale={fit}>
      {/* the pillar itself, reaching down through the mirror floor */}
      <mesh position={[0, (top + bottom) / 2, -0.7]}>
        <boxGeometry args={[pw, top - bottom, 1.36]} />
        <meshStandardMaterial color="#2d3054" metalness={0.5} roughness={0.32} />
      </mesh>
      <mesh position={[0, top - 0.04, 0.0]}>
        <boxGeometry args={[pw, 0.05, 0.04]} />
        <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[(sx * pw) / 2, (top + bottom) / 2, 0.0]}>
          <boxGeometry args={[0.04, top - bottom, 0.04]} />
          <meshBasicMaterial ref={regGlow} color={GLOW} toneMapped={false} transparent opacity={0.55} />
        </mesh>
      ))}
      {isHero && <Portrait position={narrow ? [0, 2.6, 0.2] : [3.4, 0, 0.2]} scale={narrow ? 0.78 : 1} />}
      {visible && (
        <Html transform center distanceFactor={DISTANCE_FACTOR} position={textOffset} pointerEvents={active ? 'auto' : 'none'} zIndexRange={[active ? 100 : 50, 10]} style={{ willChange: 'transform' }}>
          <div ref={attach} className={`world-stop w-max ${active ? 'stop-active' : ''} ${isHero ? '' : narrow ? 'flex flex-col gap-6' : 'flex items-start gap-6'}`}>
            {isHero
              ? hero
              : stop.panels.map((p, i) => (
                  <div key={i} style={{ width: narrow ? 340 : p.w }}>
                    {p.node}
                  </div>
                ))}
          </div>
        </Html>
      )}
    </group>
  );
}

export default function PillarScene({ stops, active, narrow, hero }: { stops: Stop[]; active: number; narrow: boolean; hero: ReactNode }) {
  const { size } = useThree();
  const aspect = size.width / size.height;

  const chains = useMemo<ChainDef[]>(() => {
    const t = Math.tan(THREE.MathUtils.degToRad(narrow ? FOV_NARROW : FOV_WIDE) / 2);
    const edge = (z: number) => (CAM_D - z) * t * aspect;
    return [
      { from: new THREE.Vector3(-edge(3) * (narrow ? 1.02 : 0.98), 7, 3), to: new THREE.Vector3(-edge(5) * 0.86, -7, 5), size: narrow ? 0.3 : 0.55 },
      { from: new THREE.Vector3(edge(3) * (narrow ? 1.02 : 0.98), 7, 3), to: new THREE.Vector3(edge(5) * 0.86, -7, 5), size: narrow ? 0.3 : 0.55 },
      { from: new THREE.Vector3(-20, 26, -22), to: new THREE.Vector3(-6, FLOOR_Y, -14), size: 0.32 },
      { from: new THREE.Vector3(22, 26, -24), to: new THREE.Vector3(7, FLOOR_Y, -13), size: 0.32 },
    ];
  }, [aspect, narrow]);

  const pieceY = narrow ? 7 : 5.5;
  return (
    <>
      <color attach="background" args={[BG]} />
      <fog attach="fog" args={['#12163a', 34, 110]} />
      <ambientLight intensity={0.5} color="#8a90c8" />
      <hemisphereLight args={['#9aa0e0', '#0a0b1a', 0.6]} />
      <directionalLight position={[-6, 14, 16]} intensity={0.9} color="#d0ccff" />
      <pointLight ref={regLight} position={[0, 6, -26]} intensity={90} distance={60} color="#b9aaff" />
      <pointLight ref={regLight} position={[0, 2, -60]} intensity={120} distance={70} color="#8f9cff" />
      <pointLight ref={regLight} position={[0, 3, 6]} intensity={20} distance={18} color="#b9aaff" />
      <WorldDirector stops={stops} />
      <CameraRig narrow={narrow} />
      <SkyGlow />
      <Stars radius={90} depth={40} count={2500} factor={3} saturation={0} fade speed={0.4} />
      <Riser piece={0} y={pieceY}>
        <Clock count={stops.length} position={[0, 0, 0]} radius={narrow ? 11 : 13} />
      </Riser>
      <Riser piece={1} y={pieceY + 1}>
        <Planet />
      </Riser>
      <Riser piece={2} y={pieceY}>
        <Lattice />
      </Riser>
      <Riser piece={3} y={pieceY - 1}>
        <Gate />
      </Riser>
      <Riser piece={4} y={pieceY}>
        <Halo />
      </Riser>
      <Monoliths />
      <FloatingBlocks />
      <Chains chains={chains} />
      <OrbitRings />
      <FloorCircles />
      <OpeningWave />
      <Floor />
      {stops.map((s) => (
        <PillarStop key={s.key} stop={s} active={s.index === active} visible={Math.abs(s.index - active) <= 1} narrow={narrow} hero={s.index === 0 ? hero : null} />
      ))}
    </>
  );
}
