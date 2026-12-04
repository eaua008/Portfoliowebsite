import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { chrono, smoothstep } from './state';
import { projects, commitHash } from './content';
import { projectCover } from './covers';
import portraitImg from '../assets/images/portrait.jpg';

// CHRONO_DB: a database built like an astronomical clock, floating in a monochrome void.
// Rings are table rows, numerals carry commit hashes, the core is a B-tree, and thin
// foreign-key threads tie the clock to relics drifting around it. Scrolling turns the clock.

const CAM_Z = 10;
const FOV = 40;
const WHITE = new THREE.Color('#eef2f6');
const CYAN = new THREE.Color('#d1f7ff');
const GREY = new THREE.Color('#8b93a1');

// The clock stays put; the camera tours around it. One viewpoint per hour:
// az/el = angle around the clock (radians), dist = zoom, ty = look-at height,
// shift = how far the clock is framed to the right (fraction of the screen), op = scene brightness.
type Shot = { az: number; el: number; dist: number; ty: number; shift: number; op: number };

const DESKTOP: Shot[] = [
  { az: 0.3, el: 0.06, dist: 11, ty: 0, shift: 0.25, op: 1 }, // I origin: front, portrait
  { az: -0.95, el: 0.22, dist: 9, ty: 0.2, shift: 0.27, op: 0.85 }, // II about: swing left, lean in from above
  { az: 0.35, el: -0.1, dist: 8.5, ty: 0, shift: 0.36, op: 0.45 }, // III skills: zoom into the index tree
  { az: 0.8, el: 0.2, dist: 13, ty: 0, shift: 0.12, op: 0.5 }, // IV projects: clock near the centre, the camera orbits it
  { az: -0.9, el: 0.55, dist: 10, ty: 0.2, shift: 0.26, op: 0.85 }, // V experience: rise above, look down the spiral
  { az: 1.1, el: -0.35, dist: 9, ty: 0.2, shift: 0.26, op: 0.8 }, // VI education: drop below
  { az: 0, el: 0, dist: 26, ty: -6.2, shift: 0, op: 0.9 }, // VII contact: far back, clock high above COMMIT;
];
const MOBILE: Shot[] = DESKTOP.map((p, i) => ({ ...p, dist: p.dist * 1.5, ty: i === 6 ? -7 : p.ty - 3.2, shift: 0, op: p.op * 0.5 }));

function lerpShot(list: Shot[], t: number): Shot {
  const i = Math.max(0, Math.min(list.length - 1, Math.floor(t)));
  const j = Math.min(list.length - 1, i + 1);
  const f = THREE.MathUtils.clamp(t - i, 0, 1);
  const a = list[i];
  const b = list[j];
  const L = THREE.MathUtils.lerp;
  return { az: L(a.az, b.az, f), el: L(a.el, b.el, f), dist: L(a.dist, b.dist, f), ty: L(a.ty, b.ty, f), shift: L(a.shift, b.shift, f), op: L(a.op, b.op, f) };
}

// Hour hand positions for each section: I..VI, then it strikes XII at contact.
const HOUR_HAND = [1, 2, 3, 4, 5, 6, 12];

function halfSize(depth: number, aspect: number) {
  const h = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (CAM_Z - depth);
  return { w: h * aspect, h };
}

function sampleHour(t: number) {
  const i = Math.max(0, Math.min(5, Math.floor(t)));
  const f = THREE.MathUtils.clamp(t - i, 0, 1);
  return THREE.MathUtils.lerp(HOUR_HAND[i], HOUR_HAND[i + 1], f);
}

// ---------- textures ----------

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function hazeTexture(inner: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function numeralTexture(numeral: string, hash: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.fillStyle = 'rgba(240,244,248,0.95)';
  g.font = '300 84px "Cormorant Garamond", Georgia, serif';
  g.fillText(numeral, 128, 88);
  g.fillStyle = 'rgba(209,247,255,0.75)';
  g.font = '400 22px "JetBrains Mono", monospace';
  g.fillText(hash, 128, 136);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

function ringTextTexture(text: string) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(220,228,236,0.55)';
  g.font = '400 28px "JetBrains Mono", monospace';
  let x = 0;
  while (x < c.width) {
    g.fillText(text, x, 42);
    x += g.measureText(text).width + 40;
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// ---------- material registry: every material fades with the pose opacity ----------

type Faded = { mat: THREE.Material; base: number };

function useFader() {
  const list = useRef<Faded[]>([]);
  const reg = <M extends THREE.Material>(mat: M, base: number): M => {
    list.current.push({ mat, base });
    return mat;
  };
  const apply = (k: number) => {
    for (const f of list.current) f.mat.opacity = f.base * k;
  };
  return { reg, apply };
}

function basic(color: THREE.Color, opacity: number, additive = true) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

// ---------- pieces ----------

function Stars({ count }: { count: number }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 30 + Math.random() * 70;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.6;
      pos[i * 3 + 2] = r * Math.cos(ph);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);
  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.22,
        map: dotTexture(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        color: WHITE,
      }),
    [],
  );
  const warp = useRef(0);
  useFrame((_, dt) => {
    if (!ref.current) return;
    warp.current = THREE.MathUtils.damp(warp.current, Math.min(1, Math.abs(chrono.velocity) / 40), 6, dt);
    ref.current.rotation.y += dt * (0.004 + warp.current * 0.05);
    // time-warp: the star field stretches toward the viewer while scrolling fast
    ref.current.scale.z = 1 + warp.current * 0.5;
    mat.size = 0.22 + warp.current * 0.12;
  });
  return <points ref={ref} geometry={geo} material={mat} />;
}

function Haze() {
  const a = useMemo(() => hazeTexture('rgba(150,180,200,0.22)'), []);
  const b = useMemo(() => hazeTexture('rgba(120,120,150,0.18)'), []);
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (ref.current) ref.current.rotation.z = s.clock.elapsedTime * 0.005;
  });
  return (
    <group ref={ref} position={[0, 0, -45]}>
      <mesh position={[18, 6, 0]} scale={44}>
        <planeGeometry />
        <meshBasicMaterial map={a} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position={[-22, -10, -5]} scale={48}>
        <planeGeometry />
        <meshBasicMaterial map={b} transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

/** A ring of short "table rows" (instanced boxes) around the clock. */
function RowRing({ radius, count, depth, reg, onRef, opacity, alt }: { radius: number; count: number; depth: number; reg: ReturnType<typeof useFader>['reg']; onRef: (g: THREE.Object3D | null) => void; opacity: number; alt?: boolean }) {
  const mesh = useMemo(() => {
    const seg = (Math.PI * 2 * radius) / count;
    const geo = new THREE.BoxGeometry(seg * 0.82, depth, 0.02);
    const mat = reg(basic(WHITE, opacity), opacity);
    const m = new THREE.InstancedMesh(geo, mat, count);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      o.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      o.rotation.set(0, 0, a + Math.PI / 2);
      // rows vary like records: some empty, some highlighted
      const r = Math.random();
      const sc = alt && r < 0.25 ? 0.001 : 1;
      o.scale.set(sc, r < 0.5 ? 1 : 0.55, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, col.copy(r > 0.93 ? CYAN : r > 0.5 ? WHITE : GREY));
    }
    return m;
  }, [radius, count, depth, opacity, alt, reg]);
  return <primitive object={mesh} ref={onRef} />;
}

function circleLine(radius: number, segments = 160) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}


// ---------- the clock rebuilds itself each hour ----------
// Layers: 0 face, 1 outer rows, 2 middle rows, 3 inner rows, 4 gear, 5 B-tree core, 6 hands.
// Each hour gives every layer a position, tilt and scale; the clock morphs between them as you scroll.
type LayerPose = [px: number, py: number, pz: number, rx: number, ry: number, s: number];
const HALF_PI = Math.PI / 2;
/** Camera turn around the clock from one project to the next (intro + 5 projects ≈ one full lap). */
const ORBIT_STEP = (Math.PI * 2) / 6;
/** Per hour: outer magic circle tilt [rx, ry], then the big sigil ring tilt [rx, ry]. */
const MAGIC_TILT: [number, number, number, number][] = [
  [0.35, -0.25, -0.5, 0.45], // I
  [0.95, 0.3, -0.7, 0.9], // II
  [-0.55, 0.85, 1.0, 0.2], // III
  [1.15, -0.25, -0.3, -1.1], // IV
  [0.3, -1.0, 1.1, 0.6], // V
  [-1.0, 0.5, 0.5, -0.85], // VI
  [0, 0, 0, 0], // VII: flat and centred on the clock for the closing view
];
const FORMS: LayerPose[][] = [
  // I origin: assembled, with a little depth between layers
  [[0, 0, 0, 0, 0, 1], [0, 0, 0.12, 0, 0, 1], [0, 0, 0.24, 0, 0, 1], [0, 0, 0.36, 0, 0, 1], [0, 0, 0.42, 0, 0, 1], [0, 0, 0.5, 0, 0, 1], [0, 0, 0.6, 0, 0, 1]],
  // II about: exploded into a stack of table layers
  [[0, 0, -2.4, 0, 0, 1.05], [0, 0, -1.2, 0.05, 0, 1], [0, 0, 0, 0, 0.05, 1], [0, 0, 1.1, -0.05, 0, 1], [0, 0, 1.9, 0, 0, 1], [0, 0, 2.7, 0, 0, 1.1], [0, 0, 3.0, 0, 0, 1]],
  // III skills: the B-tree index pops out in front, everything else steps back
  [[0, 0, -3.2, 0, 0, 0.95], [0, 0, -2.4, 0, 0, 1], [0, 0, -1.6, 0, 0, 1], [0, 0, -0.9, 0, 0, 1], [0, 0, -0.4, 0, 0, 1.15], [0.4, 0.3, 2.2, 0, -0.25, 1.6], [0, 0, -0.2, 0, 0, 0.9]],
  // IV projects: rings swing open into an armillary sphere
  [[0, 0, 0, 0, 0, 1], [0, 0, 0, 1.25, 0, 1.08], [0, 0, 0, 0, 1.3, 1.05], [0, 0, 0, -0.85, 0.6, 1.1], [0, 0, 0, 0.5, -0.4, 1], [0, 0, 0, 0, 0, 1], [0, 0, 0.3, 0, 0, 1]],
  // V experience: rings lie flat and descend like a staircase through time
  [[0, 3.0, 0, HALF_PI, 0, 1], [0, 1.8, 0, HALF_PI, 0, 1], [0, 0.6, 0, HALF_PI, 0, 1], [0, -0.6, 0, HALF_PI, 0, 1], [0, -1.6, 0, HALF_PI, 0, 1], [0, -2.6, 0, HALF_PI, 0, 1], [0, 3.3, 0, HALF_PI, 0, 1]],
  // VI education: a second armillary, tipped the other way
  [[0, 0, 0, 0.3, 0, 1], [0, 0, 0, 0.5, 0.9, 1.05], [0, 0, 0, -1.15, 0, 1.08], [0, 0, 0, 0, -1.2, 1.12], [0, 0, 0, 0.9, 0.3, 1], [0, 0, 0, 0, 0, 1], [0, 0, 0.3, 0.3, 0, 1]],
  // VII contact: everything collapses back together at XII
  [[0, 0, 0, 0, 0, 0.8], [0, 0, 0.05, 0, 0, 0.8], [0, 0, 0.1, 0, 0, 0.8], [0, 0, 0.15, 0, 0, 0.8], [0, 0, 0.2, 0, 0, 0.8], [0, 0, 0.25, 0, 0, 0.8], [0, 0, 0.3, 0, 0, 0.8]],
];

/** Small lights that run around a ring, like rows being read. */
function Packets({ radius, count, speed, fader }: { radius: number; count: number; speed: number; fader: ReturnType<typeof useFader> }) {
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const mat = useMemo(() => fader.reg(new THREE.SpriteMaterial({ map: dotTexture(), color: CYAN, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }), 0.85), [fader]);
  const offs = useMemo(() => Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2 + Math.random() * 0.5), [count]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    offs.forEach((o, i) => {
      const sp = refs.current[i];
      if (!sp) return;
      const a = o + t * speed * (1 + (i % 3) * 0.25);
      sp.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0.03);
    });
  });
  return (
    <>
      {offs.map((_, i) => (
        <sprite key={i} ref={(el) => { refs.current[i] = el; }} material={mat} scale={0.16} />
      ))}
    </>
  );
}

function Clock({ fader }: { fader: ReturnType<typeof useFader> }) {
  const { reg } = fader;
  const ringA = useRef<THREE.Object3D | null>(null);
  const ringB = useRef<THREE.Object3D | null>(null);
  const ringC = useRef<THREE.Object3D | null>(null);
  const textRing = useRef<THREE.Mesh>(null);
  const core = useRef<THREE.Group>(null);
  const gear = useRef<THREE.Group>(null);
  const hourHand = useRef<THREE.Group>(null);
  const minuteHand = useRef<THREE.Group>(null);
  const secondHand = useRef<THREE.Group>(null);
  const coreMats = useRef<THREE.MeshBasicMaterial[]>([]);
  const numeralMats = useRef<THREE.MeshBasicMaterial[]>([]);
  const layers = useRef<(THREE.Group | null)[]>([]);
  const magicOuter = useRef<THREE.Mesh>(null);
  const magicInner = useRef<THREE.Mesh>(null);
  const tiltOuter = useRef<THREE.Group>(null);
  const tiltInner = useRef<THREE.Group>(null);
  const magicMats = useMemo(() => {
    const S = chrono.mobile ? 1024 : 2048;
    const outer = magicRimTexture('CHRONO_DB · SELECT * FROM timeline ORDER BY commit_at DESC · BEGIN · COMMIT · ROLLBACK TO SAVEPOINT', 9, S, { nodes: 12, node: 'diamond', ticks: 360, sigilEvery: 6, arcs: 24, star: 12 });
    const inner = magicInnerTexture(chrono.mobile ? 768 : 1024, 31, 24, 48, 12);
    const m = (map: THREE.Texture, o: number) =>
      reg(new THREE.MeshBasicMaterial({ map, color: CYAN, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), o);
    return { outer: m(outer, 0.42), inner: m(inner, 0.25) };
  }, [reg]);

  const circles = useMemo(
    () =>
      [3.0, 3.85, 4.05, 2.35, 1.55].map((r, i) => (
        <lineLoop key={r} geometry={circleLine(r)} material={reg(new THREE.LineBasicMaterial({ color: i === 2 ? CYAN : WHITE, transparent: true, opacity: 0.35, depthWrite: false }), i === 2 ? 0.45 : 0.28)} />
      )),
    [reg],
  );

  // ticks and gear teeth are instanced: one draw call each instead of one per mesh
  const ticks = useMemo(() => {
    const mat = reg(basic(WHITE, 0.6), 0.6);
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.015, 0.14), mat, 60);
    const o = new THREE.Object3D();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      const r = big ? 3.62 : 3.7;
      o.position.set(Math.sin(a) * r, Math.cos(a) * r, 0);
      o.rotation.set(0, 0, -a);
      o.scale.set(big ? 2.3 : 1, big ? 2.3 : 1, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    return <primitive object={m} />;
  }, [reg]);

  const numerals = useMemo(() => {
    const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    return romans.map((n, i) => {
      const a = (i / 12) * Math.PI * 2;
      const r = 4.55;
      const mat = reg(new THREE.MeshBasicMaterial({ map: numeralTexture(n, commitHash(`hour-${n}`)), transparent: true, opacity: 0.9, depthWrite: false }), 0.9);
      numeralMats.current[i] = mat;
      return (
        <mesh key={n} position={[Math.sin(a) * r, Math.cos(a) * r, 0]} material={mat}>
          <planeGeometry args={[0.8, 0.5]} />
        </mesh>
      );
    });
  }, [reg]);

  // B-tree core: root, 3 children, 9 leaves, drawn as small nodes and edges
  const btree = useMemo(() => {
    const nodes: [number, number][] = [[0, 0.95]];
    const edges: [number, number][] = [];
    for (let i = 0; i < 3; i++) {
      nodes.push([(i - 1) * 0.8, 0.15]);
      edges.push([0, nodes.length - 1]);
      const parent = nodes.length - 1;
      for (let j = 0; j < 3; j++) {
        nodes.push([(i - 1) * 0.8 + (j - 1) * 0.26, -0.7]);
        edges.push([parent, nodes.length - 1]);
      }
    }
    const pts: THREE.Vector3[] = [];
    for (const [a, b] of edges) {
      pts.push(new THREE.Vector3(nodes[a][0], nodes[a][1], 0), new THREE.Vector3(nodes[b][0], nodes[b][1], 0));
    }
    const lineMat = reg(new THREE.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.3, depthWrite: false }), 0.3);
    const nodeGeo = new THREE.PlaneGeometry(0.16, 0.07);
    const meshes = nodes.map(([x, y], i) => {
      const m = basic(i === 0 ? CYAN : WHITE, 0.7);
      coreMats.current.push(m);
      reg(m, 0.7);
      return <mesh key={i} geometry={nodeGeo} material={m} position={[x, y, 0.01]} scale={i === 0 ? [1.6, 1.4, 1] : i < 4 ? [1.3, 1.2, 1] : [1, 1, 1]} />;
    });
    return (
      <>
        <lineSegments geometry={new THREE.BufferGeometry().setFromPoints(pts)} material={lineMat} />
        {meshes}
      </>
    );
  }, [reg]);

  const gearTeeth = useMemo(() => {
    const mat = reg(basic(GREY, 0.55), 0.55);
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.16), mat, 48);
    const o = new THREE.Object3D();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      o.position.set(Math.sin(a) * 1.68, Math.cos(a) * 1.68, 0);
      o.rotation.set(0, 0, -a);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    return <primitive object={m} />;
  }, [reg]);

  const textRingMat = useMemo(() => {
    const t = ringTextTexture('SELECT * FROM timeline ORDER BY commit_at DESC;  BEGIN;  UPDATE self SET skill = skill + 1;  COMMIT;');
    t.repeat.set(3, 1);
    return reg(new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }), 0.7);
  }, [reg]);

  const handMat = useMemo(() => reg(basic(WHITE, 0.95), 0.95), [reg]);
  const handAccent = useMemo(() => reg(basic(CYAN, 0.9), 0.9), [reg]);
  const glowMat = useMemo(() => reg(new THREE.SpriteMaterial({ map: dotTexture(), color: CYAN, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), 0.55), [reg]);

  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const h = smoothHour.current;
    if (ringA.current) ringA.current.rotation.z = h * 0.55 + t * 0.015;
    if (ringB.current) ringB.current.rotation.z = -h * 0.8 - t * 0.025;
    if (ringC.current) ringC.current.rotation.z = h * 1.1 + t * 0.01;
    if (textRing.current) (textRing.current.material as THREE.MeshBasicMaterial).map!.offset.x = -h * 0.08 - t * 0.004;
    if (gear.current) gear.current.rotation.z = -h * 1.4 - t * 0.05;
    if (core.current) core.current.rotation.z = Math.sin(t * 0.2) * 0.04;
    const hour = sampleHour(h);
    if (hourHand.current) hourHand.current.rotation.z = -(hour / 12) * Math.PI * 2;
    if (minuteHand.current) minuteHand.current.rotation.z = -h * Math.PI * 2;
    if (secondHand.current) secondHand.current.rotation.z = -t * 0.35 - h * Math.PI * 4;
    // morph every layer toward this hour's form
    const fi = Math.max(0, Math.min(FORMS.length - 1, Math.floor(h)));
    const fj = Math.min(FORMS.length - 1, fi + 1);
    const ff = smoothstep(0, 1, h - fi);
    for (let k = 0; k < 7; k++) {
      const g = layers.current[k];
      if (!g) continue;
      const a = FORMS[fi][k];
      const b = FORMS[fj][k];
      const L = THREE.MathUtils.lerp;
      // layers travel a slightly different path in the middle of a change, so it looks mechanical
      const wob = Math.sin(ff * Math.PI) * (k % 2 ? 0.25 : -0.25);
      g.position.set(L(a[0], b[0], ff) + wob * 0.6, L(a[1], b[1], ff), L(a[2], b[2], ff) + wob);
      g.rotation.set(L(a[3], b[3], ff) + Math.sin(t * 0.3 + k) * 0.015, L(a[4], b[4], ff) + wob * 0.4, 0);
      g.scale.setScalar(L(a[5], b[5], ff));
    }
    // light up the numeral the hour hand is on
    const cur = Math.round(sampleHour(h)) % 12;
    numeralMats.current.forEach((m, i) => {
      const on = i === cur;
      m.color.copy(on ? CYAN : WHITE).multiplyScalar(on ? 1.6 + Math.sin(t * 3) * 0.2 : 0.55);
    });
    // the index tree lights up during the skills hour
    const lit = 1 - Math.min(1, Math.abs(h - 2) * 1.2);
    coreMats.current.forEach((m, i) => {
      m.color.copy(i === 0 ? CYAN : WHITE).multiplyScalar(0.7 + lit * 0.6 + (lit > 0 ? Math.sin(t * 2 + i) * 0.15 * lit : 0));
    });
  });

  const smoothHour = useRef(0);
  useFrame((st, dt) => {
    smoothHour.current = THREE.MathUtils.damp(smoothHour.current, chrono.hour, 4, dt);
    const t = st.clock.elapsedTime;
    // the circle turns slowly on its own and a little more with each hour
    if (magicOuter.current) magicOuter.current.rotation.z = t * 0.025 + smoothHour.current * 0.35;
    if (magicInner.current) magicInner.current.rotation.z = -t * 0.04 - smoothHour.current * 0.5;
    // like the inner row rings, the magic circles swing out of the clock face in 3D, a new angle each hour
    const hh = smoothHour.current;
    const i0 = Math.max(0, Math.min(MAGIC_TILT.length - 1, Math.floor(hh)));
    const i1 = Math.min(MAGIC_TILT.length - 1, i0 + 1);
    const f = smoothstep(0, 1, hh - i0);
    const L = THREE.MathUtils.lerp;
    const [a, b] = [MAGIC_TILT[i0], MAGIC_TILT[i1]];
    const wob = 1 - smoothstep(5.2, 5.9, hh); // settle completely at the last hour
    if (tiltOuter.current) tiltOuter.current.rotation.set(L(a[0], b[0], f) + Math.sin(t * 0.21) * 0.06 * wob, L(a[1], b[1], f) + Math.cos(t * 0.17) * 0.06 * wob, 0);
    if (tiltInner.current) tiltInner.current.rotation.set(L(a[2], b[2], f) + Math.cos(t * 0.15) * 0.05 * wob, L(a[3], b[3], f) + Math.sin(t * 0.19) * 0.05 * wob, 0);
  });

  return (
    <group>
      <group ref={(el) => { layers.current[0] = el; }}>
        {circles}
        <mesh ref={textRing} material={textRingMat}>
          <ringGeometry args={[3.88, 4.02, 128, 1]} />
        </mesh>
        {ticks}
        {numerals}
        {/* magic circle around the clock: an outer rim and a counter-turning sigil ring */}
        <group ref={tiltOuter}>
          <mesh ref={magicOuter} material={magicMats.outer} position={[0, 0, -0.05]}>
            <planeGeometry args={[12.4, 12.4]} />
          </mesh>
        </group>
        <group ref={tiltInner}>
          <mesh ref={magicInner} material={magicMats.inner} position={[0, 0, -0.04]}>
            <planeGeometry args={[17.2, 17.2]} />
          </mesh>
        </group>
      </group>
      <group ref={(el) => { layers.current[1] = el; }}>
        <RowRing radius={3.3} count={120} depth={0.2} opacity={0.26} reg={reg} onRef={(g) => { ringA.current = g; }} />
        <Packets radius={3.3} count={5} speed={0.35} fader={fader} />
      </group>
      <group ref={(el) => { layers.current[2] = el; }}>
        <RowRing radius={2.7} count={90} depth={0.12} opacity={0.2} reg={reg} onRef={(g) => { ringB.current = g; }} alt />
        <Packets radius={2.7} count={4} speed={-0.5} fader={fader} />
      </group>
      <group ref={(el) => { layers.current[3] = el; }}>
        <RowRing radius={2.0} count={64} depth={0.07} opacity={0.24} reg={reg} onRef={(g) => { ringC.current = g; }} alt />
        <Packets radius={2.0} count={3} speed={0.7} fader={fader} />
      </group>
      <group ref={(el) => { layers.current[4] = el; }}>
        <group ref={gear}>{gearTeeth}</group>
      </group>
      <group ref={(el) => { layers.current[5] = el; }}>
        <group ref={core}>{btree}</group>
      </group>
      <group ref={(el) => { layers.current[6] = el; }}>
        <group ref={hourHand} position={[0, 0, 0.05]}>
          <mesh material={handMat} position={[0, 0.95, 0]}>
            <planeGeometry args={[0.07, 1.9]} />
          </mesh>
        </group>
        <group ref={minuteHand} position={[0, 0, 0.06]}>
          <mesh material={handMat} position={[0, 1.5, 0]}>
            <planeGeometry args={[0.035, 3.0]} />
          </mesh>
          <mesh material={handAccent} position={[0, 3.05, 0]}>
            <planeGeometry args={[0.09, 0.09]} />
          </mesh>
        </group>
        <group ref={secondHand} position={[0, 0, 0.07]}>
          <mesh material={handAccent} position={[0, 1.6, 0]}>
            <planeGeometry args={[0.01, 3.6]} />
          </mesh>
        </group>
        <mesh material={handMat} position={[0, 0, 0.08]}>
          <circleGeometry args={[0.09, 24]} />
        </mesh>
        <sprite material={glowMat} scale={1.6} position={[0, 0, 0.09]} />
      </group>
    </group>
  );
}

/** Relics floating around the clock, tied to the outer ring by foreign-key threads with travelling packets. */
function Relics({ fader }: { fader: ReturnType<typeof useFader> }) {
  const { reg } = fader;
  const data = useMemo(() => {
    const out: { pos: THREE.Vector3; anchor: THREE.Vector3; size: number }[] = [];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      const r = 6 + (i % 3) * 0.9;
      const pos = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.75, -1.5 - (i % 4) * 1.2);
      const anchor = new THREE.Vector3(Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0);
      out.push({ pos, anchor, size: 0.28 + (i % 3) * 0.12 });
    }
    return out;
  }, []);
  const lineMat = useMemo(() => reg(new THREE.LineDashedMaterial({ color: WHITE, transparent: true, opacity: 0.18, dashSize: 0.12, gapSize: 0.1, depthWrite: false }), 0.18), [reg]);
  const edgeMat = useMemo(() => reg(new THREE.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.45, depthWrite: false }), 0.45), [reg]);
  const packetMat = useMemo(() => reg(new THREE.SpriteMaterial({ map: dotTexture(), color: CYAN, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }), 0.9), [reg]);
  const boxEdges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1.6, 1)), []);
  const packets = useRef<(THREE.Sprite | null)[]>([]);
  const relics = useRef<(THREE.Group | null)[]>([]);

  const lines = useMemo(
    () =>
      data.map((d) => {
        const g = new THREE.BufferGeometry().setFromPoints([d.anchor, d.pos]);
        const l = new THREE.Line(g, lineMat);
        l.computeLineDistances();
        return l;
      }),
    [data, lineMat],
  );

  useFrame((s) => {
    const t = s.clock.elapsedTime;
    data.forEach((d, i) => {
      const p = packets.current[i];
      if (p) {
        const k = (t * 0.18 + i * 0.37) % 1;
        p.position.lerpVectors(d.anchor, d.pos, k);
      }
      const r = relics.current[i];
      if (r) {
        r.rotation.y = t * 0.15 + i;
        r.position.y = d.pos.y + Math.sin(t * 0.5 + i) * 0.12;
      }
    });
  });

  return (
    <group>
      {lines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      {data.map((d, i) => (
        <group key={i} ref={(g) => { relics.current[i] = g; }} position={d.pos} scale={d.size}>
          <lineSegments geometry={boxEdges} material={edgeMat} />
        </group>
      ))}
      {data.map((_, i) => (
        <sprite key={i} ref={(s) => { packets.current[i] = s; }} material={packetMat} scale={0.22} />
      ))}
    </group>
  );
}

/** Ripple ring that expands from the clock each time a new hour is reached. */
function Ripple({ fader }: { fader: ReturnType<typeof useFader> }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => fader.reg(basic(CYAN, 0.0), 0.0), [fader]);
  const last = useRef(0);
  const start = useRef(-10);
  useFrame((s) => {
    const idx = Math.round(chrono.hour);
    if (idx !== last.current) {
      last.current = idx;
      start.current = s.clock.elapsedTime;
    }
    const k = (s.clock.elapsedTime - start.current) / 1.6;
    if (!ref.current) return;
    if (k > 1) {
      ref.current.visible = false;
      return;
    }
    ref.current.visible = true;
    ref.current.scale.setScalar(1 + k * 1.6);
    mat.opacity = (1 - k) * 0.35;
  });
  return (
    <mesh ref={ref} material={mat} visible={false}>
      <ringGeometry args={[3.9, 4.0, 128]} />
    </mesh>
  );
}

/** Glass "time capsules" orbiting during the projects hour, each showing the project image. */
function Capsules() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const smoothP = useRef(0);
  const smoothH = useRef(0);
  const open = useRef<number[]>([]);

  const items = useMemo(() => {
    const loader = new THREE.TextureLoader();
    return projects.map((p, i) => {
      let tex: THREE.Texture;
      if (p.image) {
        tex = loader.load(p.image);
      } else {
        tex = new THREE.CanvasTexture(projectCover(p, i, projects.length));
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return {
        image: new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }),
        glass: new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
        edge: new THREE.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0, depthWrite: false }),
        base: new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      };
    });
  }, []);
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(4.2, 2.625, 0.12)), []);

  useEffect(() => () => items.forEach((it) => it.image.map?.dispose()), [items]);

  const camLocal = useMemo(() => new THREE.Vector3(), []);
  const holder = useRef<THREE.Group>(null);

  useFrame((st, dt) => {
    // slower easing so you can watch each image swing around the clock to the front
    smoothP.current = THREE.MathUtils.damp(smoothP.current, chrono.project, 1.8, dt);
    smoothH.current = THREE.MathUtils.damp(smoothH.current, chrono.hour, 5, dt);
    const h = smoothH.current;
    const w = chrono.mobile ? 0 : smoothstep(2.45, 2.95, h) * (1 - smoothstep(3.6, 3.95, h));
    // which side of the clock the camera is on (in the clock's own space)
    if (holder.current) {
      camLocal.copy(st.camera.position);
      holder.current.worldToLocal(camLocal);
    }
    const camAz = Math.atan2(camLocal.x, camLocal.z);
    const R = 6.2; // orbit radius: just outside the clock's magic circle
    const baseAz = (chrono.mobile ? MOBILE : DESKTOP)[3].az;
    items.forEach((it, i) => {
      const g = groups.current[i];
      if (!g) return;
      // each image waits at its own stop around the clock; the camera flies round to meet it
      const th = baseAz + (i + 1) * ORBIT_STEP;
      let a = camAz - th;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      g.visible = w > 0.01;
      const rise = (1 - w) * -4;
      // nudged a little to the camera's right so it clears the text column
      const side = chrono.mobile ? 0 : 0.6;
      g.position.set(Math.sin(th) * R + Math.cos(th) * side, 0.9 + rise, Math.cos(th) * R - Math.sin(th) * side);
      // faces outward from the clock, toward the camera stop it belongs to
      g.rotation.set(0, th, 0);
      const front = Math.pow((Math.cos(a) + 1) / 2, 3);
      // step aside while this project's photos are open on the right
      open.current[i] = THREE.MathUtils.damp(open.current[i] ?? 0, chrono.openProjects[i] ? 1 : 0, 6, dt);
      const keep = 1 - open.current[i];
      it.image.opacity = w * (0.1 + 0.9 * front) * keep;
      it.glass.opacity = w * 0.05 * keep;
      it.edge.opacity = w * (0.2 + 0.5 * front) * keep;
      it.base.opacity = w * 0.5 * front * keep;
      g.scale.setScalar(0.5 + 0.14 * front);
    });
  });

  return (
    <group ref={holder}>
      {items.map((it, i) => (
        <group key={projects[i].id} ref={(g) => { groups.current[i] = g; }}>
          <mesh material={it.glass} position={[0, 0, -0.07]}>
            <planeGeometry args={[4.4, 2.825]} />
          </mesh>
          <mesh material={it.image} position={[0, 0, 0.065]}>
            <planeGeometry args={[4.2, 2.625]} />
          </mesh>
          <lineSegments geometry={edges} material={it.edge} />
          <mesh material={it.base} position={[0, -1.5, 0]}>
            <planeGeometry args={[3.6, 0.012]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}


// ---------- magic-circle rims for the project rings ----------

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small made-up glyph: a few strokes on a 3x3 grid, like a sigil. */
function drawGlyph(g: CanvasRenderingContext2D, size: number, rnd: () => number) {
  const pts = Array.from({ length: 9 }, (_, i) => [((i % 3) - 1) * size * 0.5, (Math.floor(i / 3) - 1) * size * 0.5]);
  const n = 2 + Math.floor(rnd() * 3);
  g.beginPath();
  for (let k = 0; k < n; k++) {
    const a = pts[Math.floor(rnd() * 9)];
    const b = pts[Math.floor(rnd() * 9)];
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
  }
  g.stroke();
  if (rnd() < 0.35) {
    g.beginPath();
    g.arc(0, 0, size * 0.18, 0, Math.PI * 2);
    g.stroke();
  }
}

export type RimStyle = {
  nodes: number;
  node: 'circle' | 'diamond' | 'triangle' | 'eye';
  ticks: number;
  /** every n-th letter slot becomes a sigil */
  sigilEvery: number;
  /** extra outer border with broken arcs */
  arcs: number;
  /** star polygon drawn between the nodes (0 = none), e.g. 5 for a pentagram, 6 for a hexagram */
  star: number;
};

export const RIM_STYLES: RimStyle[] = [
  { nodes: 6, node: 'circle', ticks: 180, sigilEvery: 0, arcs: 0, star: 0 },
  { nodes: 8, node: 'diamond', ticks: 120, sigilEvery: 7, arcs: 16, star: 0 },
  { nodes: 5, node: 'eye', ticks: 240, sigilEvery: 4, arcs: 5, star: 5 },
  { nodes: 12, node: 'triangle', ticks: 72, sigilEvery: 0, arcs: 0, star: 0 },
  { nodes: 4, node: 'circle', ticks: 96, sigilEvery: 5, arcs: 8, star: 4 },
];

/** Outer rim: borders, a band of text and sigils written around the circle, a tick scale, nodes. */
function magicRimTexture(text: string, seed: number, S: number, st: RimStyle = RIM_STYLES[0]) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const k = (S / 1024) * 1.5;
  g.translate(S / 2, S / 2);
  g.strokeStyle = g.fillStyle = 'rgba(255,255,255,0.95)';
  const R = S * 0.46;
  const ring = (r: number, w: number) => {
    g.lineWidth = w * k;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  };
  ring(R, 3);
  ring(R - 7 * k, 1.2);
  if (st.arcs) {
    g.lineWidth = 3 * k;
    for (let i = 0; i < st.arcs; i++) {
      const a0 = (i / st.arcs) * Math.PI * 2;
      g.beginPath();
      g.arc(0, 0, R + 9 * k, a0 + 0.05, a0 + (Math.PI * 2) / st.arcs - 0.12);
      g.stroke();
    }
  }
  // text band, written along the circle
  const rText = R - 30 * k;
  g.font = `500 ${Math.round(22 * k)}px "JetBrains Mono", ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const rnd = seeded(seed);
  const chunk = `${text}  ◇  `;
  const charA = (15 * k) / rText;
  let a = 0;
  let idx = 0;
  while (a < Math.PI * 2 - charA) {
    const ci = idx % chunk.length;
    const glyphHere = ci === chunk.length - 1 || (st.sigilEvery > 0 && chunk[ci] === ' ' && idx % st.sigilEvery === 0);
    g.save();
    g.rotate(a);
    g.translate(0, -rText);
    if (glyphHere) {
      g.lineWidth = 1.4 * k;
      drawGlyph(g, 16 * k, rnd);
    } else {
      g.fillText(chunk[ci], 0, 0);
    }
    g.restore();
    a += charA;
    idx++;
  }
  const rTick = R - 52 * k;
  ring(rTick, 1.5);
  for (let i = 0; i < st.ticks; i++) {
    const t = (i / st.ticks) * Math.PI * 2;
    const long = i % Math.max(1, Math.round(st.ticks / 12)) === 0;
    const r1 = rTick - (long ? 18 : 7) * k;
    g.lineWidth = (long ? 2 : 1) * k;
    g.beginPath();
    g.moveTo(Math.cos(t) * rTick, Math.sin(t) * rTick);
    g.lineTo(Math.cos(t) * r1, Math.sin(t) * r1);
    g.stroke();
  }
  // star polygon joining the nodes, drawn only in the outer band so the middle stays clear
  if (st.star) {
    const pts = Array.from({ length: st.star }, (_, i) => (i / st.star) * Math.PI * 2 - Math.PI / 2);
    const skip = st.star === 4 ? 1 : 2;
    g.save();
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.arc(0, 0, rTick - 24 * k, 0, Math.PI * 2, true);
    g.clip();
    g.lineWidth = 1.2 * k;
    g.beginPath();
    pts.forEach((p, i) => {
      const q = pts[(i + skip) % st.star];
      g.moveTo(Math.cos(p) * R, Math.sin(p) * R);
      g.lineTo(Math.cos(q) * R, Math.sin(q) * R);
    });
    g.stroke();
    g.restore();
  }
  // nodes on the outer border
  for (let i = 0; i < st.nodes; i++) {
    const t = (i / st.nodes) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(t) * R;
    const y = Math.sin(t) * R;
    const r = (st.nodes > 8 ? 7 : 11) * k;
    g.save();
    g.translate(x, y);
    g.rotate(t + Math.PI / 2);
    g.beginPath();
    if (st.node === 'circle') g.arc(0, 0, r, 0, Math.PI * 2);
    else if (st.node === 'diamond') {
      g.moveTo(0, -r * 1.4);
      g.lineTo(r, 0);
      g.lineTo(0, r * 1.4);
      g.lineTo(-r, 0);
      g.closePath();
    } else if (st.node === 'triangle') {
      g.moveTo(0, -r * 1.5);
      g.lineTo(r, r * 0.6);
      g.lineTo(-r, r * 0.6);
      g.closePath();
    } else {
      g.ellipse(0, 0, r * 1.6, r * 0.8, 0, 0, Math.PI * 2);
    }
    g.fillStyle = '#000';
    g.fill();
    g.lineWidth = 2 * k;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.arc(0, 0, 3.2 * k, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Inner rim (counter-rotating): broken arcs, sigils between two thin rings, outward notches. */
function magicInnerTexture(S: number, seed = 77, arcs = 12, sigils = 36, notches = 8) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const k = (S / 1024) * 1.5;
  g.translate(S / 2, S / 2);
  g.strokeStyle = g.fillStyle = 'rgba(255,255,255,0.9)';
  const R = S * 0.38;
  g.lineWidth = 1.2 * k;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, R - 34 * k, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 4 * k;
  for (let i = 0; i < arcs; i++) {
    const a0 = (i / arcs) * Math.PI * 2;
    g.beginPath();
    g.arc(0, 0, R + 12 * k, a0 + 0.04, a0 + (i % 3 === 0 ? 0.38 : 0.18) * (12 / arcs));
    g.stroke();
  }
  const rnd = seeded(seed);
  g.lineWidth = 1.5 * k;
  for (let i = 0; i < sigils; i++) {
    const a = (i / sigils) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.translate(0, -(R - 17 * k));
    drawGlyph(g, 15 * k, rnd);
    g.restore();
  }
  for (let i = 0; i < notches; i++) {
    const a = (i / notches) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, -R - 30 * k);
    g.lineTo(-8 * k, -R - 16 * k);
    g.lineTo(8 * k, -R - 16 * k);
    g.closePath();
    g.lineWidth = 1.5 * k;
    g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- project spine: a glowing thread through the project panels, a ring around each title ----------

type RingSpot = { scene: number; project: number; px: number; py: number; rPx: number; bx: number };

/** Where each project title sits inside its panel (px, before the content scroll). */
function measureRingSpots(): RingSpot[] {
  const out: RingSpot[] = [];
  chrono.sceneEls.forEach((el, i) => {
    const pj = chrono.sceneProjects[i];
    if (pj == null) return;
    const h3 = el.querySelector<HTMLElement>('[data-ring]');
    if (!h3) return;
    let x = 0;
    let y = 0;
    let n: HTMLElement | null = h3;
    while (n && n !== el) {
      x += n.offsetLeft;
      y += n.offsetTop;
      n = n.offsetParent as HTMLElement | null;
    }
    const textW = (h3.firstElementChild as HTMLElement | null)?.offsetWidth ?? h3.offsetWidth * 0.5;
    const rPx = Math.max(175, textW * 0.5 + 60) * (RING_SIZE[projects[pj]?.id] ?? 1);
    out.push({ scene: i, project: pj, px: x + textW * 0.5, py: y + h3.offsetHeight * 0.5, rPx, bx: x + Math.min(textW * 0.5, 110) });
  });
  return out;
}

const SPINE_PTS = 240;
/** each project ring has its own size; Akeso gets the big one */
const RING_SIZE: Record<string, number> = { fortress: 1.05, clio: 1.3, akeso: 1.8, nexus: 0.92, civixia: 1.2 };
const GLOW_TEX = hazeTexture('rgba(209,247,255,0.5)');
const PACKETS = 7;

/** Lets the World loop place the project rings right after it moves the camera. */
const spineHook: { fn: null | ((cam: THREE.PerspectiveCamera, sc: number, dt: number, t: number) => void) } = { fn: null };

function ProjectSpine() {
  const { size } = useThree();
  const groups = useRef<(THREE.Group | null)[]>([]);
  const spinners = useRef<(THREE.Group | null)[]>([]);
  const rims = useRef<(THREE.Mesh | null)[]>([]);
  const state = useRef({ key: '', spots: [] as RingSpot[] });
  const smoothH = useRef(0);
  const smoothP = useRef(0);

  const items = useMemo(
    () =>
      projects.map((p, i) => {
        const S = chrono.mobile ? 768 : 1024;
        const tex = magicRimTexture(`${p.name.toUpperCase()} · ${p.status.toUpperCase()} · COMMIT ${commitHash(p.name)} · ${p.badge.toUpperCase()}`, 101 + i * 31, S, RIM_STYLES[i % RIM_STYLES.length]);
        const inner = magicInnerTexture(chrono.mobile ? 512 : 768, 77 + i * 13, [12, 9, 15, 6, 18][i % 5], [36, 28, 44, 24, 40][i % 5], [8, 6, 10, 12, 5][i % 5]);
        const mat = (map: THREE.Texture) =>
          new THREE.MeshBasicMaterial({ map, color: CYAN, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        return { rim: mat(tex), inner: mat(inner), glow: new THREE.MeshBasicMaterial({ map: GLOW_TEX, color: CYAN, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), tex, innerTex: inner };
      }),
    [],
  );
  // a plane 2.1 units across: the rim's outer border lands just outside radius 1
  const geo = useMemo(() => ({ rim: new THREE.PlaneGeometry(2.1, 2.1), inner: new THREE.PlaneGeometry(2.1, 2.1) }), []);
  const beam = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPINE_PTS * 3), 3));
    return g;
  }, []);
  const beamMat = useMemo(() => new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const beamGlow = useMemo(() => new THREE.LineDashedMaterial({ color: WHITE, transparent: true, opacity: 0, depthWrite: false, dashSize: 0.18, gapSize: 0.5, blending: THREE.AdditiveBlending }), []);
  const beamLine = useMemo(() => new THREE.Line(beam, beamMat), [beam, beamMat]);
  const beamDash = useMemo(() => new THREE.Line(beam, beamGlow), [beam, beamGlow]);

  const packets = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PACKETS * 3), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    return g;
  }, []);
  const packetMat = useMemo(() => new THREE.PointsMaterial({ color: WHITE, size: 0.09, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const packetPts = useMemo(() => new THREE.Points(packets, packetMat), [packets, packetMat]);

  useEffect(() => () => items.forEach((it) => { it.tex.dispose(); it.innerTex.dispose(); }), [items]);

  const tmp = useMemo(() => ({ v: new THREE.Vector3(), d: new THREE.Vector3(), f: new THREE.Vector3(), up: new THREE.Vector3(), to: new THREE.Vector3(), N: new THREE.Vector3(), c: new THREE.Vector3(), Z: new THREE.Vector3(0, 0, 1) }), []);
  const pathPts = useMemo(() => [] as THREE.Vector3[], []);

  useEffect(() => {
    // runs from the World loop right after the camera is placed, so rings move in step with the text
    spineHook.fn = (cam, sc, dt, t) => {
      const W = size.width;
      const H = size.height;
      if (state.current.key !== String(chrono.layoutVersion) + W + 'x' + H) {
        state.current = { key: String(chrono.layoutVersion) + W + 'x' + H, spots: measureRingSpots() };
      }
      // a point on the screen (px), at depth D in front of the camera
      const D = 7;
      cam.getWorldDirection(tmp.f);
      const at = (px: number, py: number, out: THREE.Vector3) => {
        tmp.v.set((px / W) * 2 - 1, -((py / H) * 2 - 1), 0.5).unproject(cam);
        tmp.d.copy(tmp.v).sub(cam.position).normalize();
        return out.copy(cam.position).addScaledVector(tmp.d, D / tmp.d.dot(tmp.f));
      };
      const unit = at(W / 2 + 100, H / 2, new THREE.Vector3()).distanceTo(at(W / 2, H / 2, tmp.c)) / 100;
      tmp.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      tmp.to.set(0, 0, 1).applyQuaternion(cam.quaternion);
      // lay each ring almost flat around its title, tipped toward the viewer so it reads as an ellipse
      tmp.N.copy(tmp.up).multiplyScalar(Math.cos(0.55)).addScaledVector(tmp.to, Math.sin(0.55)).normalize();

      smoothH.current = THREE.MathUtils.damp(smoothH.current, chrono.hour, 4, dt);
      smoothP.current = THREE.MathUtils.damp(smoothP.current, chrono.project, 4, dt);
      const h = smoothH.current;
      const w = smoothstep(2.6, 3.0, h) * (1 - smoothstep(3.55, 3.95, h));
      beamMat.opacity = w * 0.45;
      beamGlow.opacity = w * 0.35;
      pathPts.length = 0;
      const spots = state.current.spots;
      spots.forEach((sp, k) => {
        const g = groups.current[sp.project];
        const it = items[sp.project];
        if (!g) return;
        // the panel slides up and down with the scroll; the ring rides with its title
        const y = sp.py + (chrono.sceneTy[sp.scene] ?? 0) + (sp.scene - sc) * H;
        at(sp.px, y, g.position);
        g.quaternion.setFromUnitVectors(tmp.Z, tmp.N);
        g.scale.setScalar(sp.rPx * unit);
        g.visible = w > 0.01;
        if (k === 0) pathPts.push(at(sp.bx, y - H * 3, new THREE.Vector3()));
        pathPts.push(at(sp.bx, y, new THREE.Vector3()));
        if (k === spots.length - 1) pathPts.push(at(sp.bx, y + H * 3, new THREE.Vector3()));
        const near = Math.max(0, 1 - Math.abs(sp.project - smoothP.current));
        const sp1 = spinners.current[sp.project];
        const rim = rims.current[sp.project];
        const dir = k % 2 ? -1 : 1;
        if (rim) rim.rotation.z = t * 0.06 * dir;
        if (sp1) sp1.rotation.z = -t * 0.11 * dir;
        const k2 = w * (0.35 + 0.65 * near);
        it.rim.opacity = Math.min(1, k2 * 1.15);
        it.inner.opacity = k2 * 0.7;
        it.glow.opacity = k2 * 0.12;
      });
      // the thread: straight segments down through every ring, sampled evenly
      if (pathPts.length > 1) {
        const lens = [0];
        for (let i = 1; i < pathPts.length; i++) lens.push(lens[i - 1] + pathPts[i].distanceTo(pathPts[i - 1]));
        const total = lens[lens.length - 1] || 1;
        const sample = (u: number, out: THREE.Vector3) => {
          const L = u * total;
          let i = 1;
          while (i < lens.length - 1 && lens[i] < L) i++;
          const f = (L - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]);
          return out.copy(pathPts[i - 1]).lerp(pathPts[i], Math.min(1, Math.max(0, f)));
        };
        const arr = beam.attributes.position.array as Float32Array;
        for (let i = 0; i < SPINE_PTS; i++) sample(i / (SPINE_PTS - 1), tmp.c).toArray(arr, i * 3);
        beam.attributes.position.needsUpdate = true;
        beam.computeBoundingSphere();
        beamDash.computeLineDistances();
        const pa = packets.attributes.position.array as Float32Array;
        for (let i = 0; i < PACKETS; i++) sample((((t * 0.035 + i / PACKETS) % 1) + 1) % 1, tmp.c).toArray(pa, i * 3);
        packets.attributes.position.needsUpdate = true;
        packetMat.opacity = w * 0.9;
      }
      beamLine.visible = beamDash.visible = packetPts.visible = w > 0.01;
    };
    return () => {
      spineHook.fn = null;
    };
  }, [size, items, beam, beamDash, beamGlow, beamLine, beamMat, packetMat, packetPts, packets, pathPts, tmp]);

  return (
    <group>
      <primitive object={beamLine} />
      <primitive object={beamDash} />
      <primitive object={packetPts} />
      {items.map((it, i) => (
        <group key={projects[i].id} ref={(g) => { groups.current[i] = g; }} visible={false}>
          <mesh geometry={geo.rim} material={it.glow} scale={1.25} />
          <mesh ref={(m) => { rims.current[i] = m; }} geometry={geo.rim} material={it.rim} />
          <group ref={(g) => { spinners.current[i] = g; }}>
            <mesh geometry={geo.inner} material={it.inner} />
          </group>
        </group>
      ))}
    </group>
  );
}

// ---------- travel: scroll distance and speed shared by the scene ----------

const travel = { z: 0, warp: 0 };

/** Updates the shared travel distance once per frame (scroll + a slow idle drift). */
function Travel() {
  useFrame((s, dt) => {
    const target = chrono.scroll * 0.022 + s.clock.elapsedTime * 0.35;
    travel.z = THREE.MathUtils.damp(travel.z, target, 3.5, dt);
    travel.warp = THREE.MathUtils.damp(travel.warp, Math.min(1, Math.abs(chrono.velocity) / 35), 5, dt);
  });
  return null;
}


// ---------- portrait: a halftone manga print in a tilted glass frame ----------

const halftoneShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uMap;
    uniform float uTime, uGlitch, uOpacity;
    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(float n) { return fract(sin(n) * 43758.5453); }
    float ink(vec2 uv) {
      float l = luma(texture2D(uMap, uv).rgb);
      l = clamp((l - 0.02) * 1.75, 0.0, 1.0);
      vec2 g = mat2(0.707, -0.707, 0.707, 0.707) * (uv * vec2(78.0, 104.0));
      vec2 cell = fract(g) - 0.5;
      float dotR = sqrt(1.0 - l) * 0.62;
      float paper = 1.0 - smoothstep(dotR, dotR - 0.08, length(cell));
      paper = l < 0.2 ? 0.0 : paper;
      paper = l > 0.84 ? 1.0 : paper;
      return paper;
    }
    void main() {
      vec2 uv = vUv;
      float band = floor(uv.y * 30.0 + floor(uTime * 12.0));
      uv.x += (hash(band) - 0.5) * 0.07 * uGlitch * step(0.72, hash(band * 3.1));
      float split = 0.004 + 0.018 * uGlitch;
      float r = ink(uv + vec2(split, 0.0));
      float g = ink(uv);
      float b = ink(uv - vec2(split, 0.0));
      vec3 paperCol = vec3(0.95, 0.95, 0.93);
      vec3 inkCol = vec3(0.02, 0.02, 0.03);
      vec3 col = mix(inkCol, paperCol, g);
      col = mix(col, vec3(0.82, 0.97, 1.0), clamp(b - g, 0.0, 1.0) * 0.9);
      col = mix(col, vec3(0.92, 0.3, 0.32), clamp(r - g, 0.0, 1.0) * 0.85);
      gl_FragColor = vec4(col, uOpacity);
    }
  `,
};

function HalftonePortrait() {
  const group = useRef<THREE.Group>(null);
  const smooth = useRef(0);
  const glitch = useRef(0);
  const { mat, frameMat, edgeMat, glassMat } = useMemo(() => {
    const tex = new THREE.TextureLoader().load(portraitImg);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.ShaderMaterial({
      ...halftoneShader,
      uniforms: { uMap: { value: tex }, uTime: { value: 0 }, uGlitch: { value: 0 }, uOpacity: { value: 1 } },
      transparent: true,
      depthWrite: false,
    });
    return {
      mat,
      frameMat: new THREE.MeshBasicMaterial({ color: '#e8eef2', transparent: true, opacity: 0.9, depthWrite: false }),
      edgeMat: new THREE.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.5, depthWrite: false }),
      glassMat: new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    };
  }, []);
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(3.5, 4.5, 0.08)), []);

  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    smooth.current = THREE.MathUtils.damp(smooth.current, chrono.hour, 4, dt);
    // visible during the first hour, slides away as the clock turns to II
    const w = 1 - smoothstep(0.15, 0.7, smooth.current);
    const pulse = Math.max(0, Math.sin(t * 0.8) - 0.97) * 14;
    glitch.current = THREE.MathUtils.damp(glitch.current, Math.min(1, Math.abs(chrono.velocity) / 30 + pulse), 8, dt);
    mat.uniforms.uTime.value = t;
    mat.uniforms.uGlitch.value = glitch.current;
    mat.uniforms.uOpacity.value = w;
    frameMat.opacity = 0.9 * w;
    edgeMat.opacity = 0.5 * w;
    glassMat.opacity = 0.06 * w;
    if (group.current) {
      group.current.visible = w > 0.01;
      group.current.position.set(0, Math.sin(t * 0.6) * 0.08 - (1 - w) * 1.5, 0.9);
      group.current.rotation.set(0.04 + Math.sin(t * 0.35) * 0.02, 0.22 + Math.sin(t * 0.4) * 0.05, -0.05);
    }
  });

  return (
    <group ref={group} scale={0.78}>
      {/* white print frame, offset like a photo mounted in glass */}
      <mesh material={frameMat} position={[0.2, -0.22, -0.06]}>
        <planeGeometry args={[3.25, 4.25]} />
      </mesh>
      <mesh material={mat}>
        <planeGeometry args={[3, 4]} />
      </mesh>
      {/* glass slab */}
      <mesh material={glassMat} position={[0.05, 0.05, 0.12]}>
        <planeGeometry args={[3.5, 4.5]} />
      </mesh>
      <lineSegments geometry={edges} material={edgeMat} position={[0.05, 0.05, 0.12]} />
    </group>
  );
}

// ---------- calm ambient effects ----------

/** A soft light wedge that sweeps around the clock face like a scanner reading the rows. */
function Scanner({ fader }: { fader: ReturnType<typeof useFader> }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 4;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 256, 0);
    grd.addColorStop(0, 'rgba(209,247,255,0)');
    grd.addColorStop(1, 'rgba(209,247,255,1)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 4);
    const tex = new THREE.CanvasTexture(c);
    return fader.reg(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0.09);
  }, [fader]);
  useFrame((s) => {
    if (ref.current) ref.current.rotation.z = -s.clock.elapsedTime * 0.35;
  });
  return (
    <mesh ref={ref} material={mat}>
      <ringGeometry args={[0.4, 4.0, 48, 1, 0, 0.7]} />
    </mesh>
  );
}

/** A few dust motes close to the camera that drift slowly, giving depth without noise. */
function Dust({ count }: { count: number }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 11;
      pos[i * 3 + 2] = 1 + Math.random() * 6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);
  const mat = useMemo(() => new THREE.PointsMaterial({ size: 0.05, map: dotTexture(), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, color: WHITE }), []);
  useFrame((s) => {
    if (!ref.current) return;
    const t = s.clock.elapsedTime;
    ref.current.position.y = Math.sin(t * 0.05) * 0.6 + chrono.scroll * 0.0008;
    ref.current.position.x = Math.sin(t * 0.03) * 0.8;
  });
  return <points ref={ref} geometry={geo} material={mat} />;
}

/** Now and then a thin shooting star crosses far behind the clock. */
function ShootingStar() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const next = useRef(4);
  const from = useRef(new THREE.Vector3());
  const dir = useRef(new THREE.Vector3());
  const start = useRef(-10);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    if (t > next.current) {
      start.current = t;
      next.current = t + 7 + Math.random() * 9;
      from.current.set(-25 + Math.random() * 30, 8 + Math.random() * 8, -35);
      dir.current.set(1, -0.45 - Math.random() * 0.3, 0).normalize();
    }
    const k = (t - start.current) / 1.1;
    if (!ref.current) return;
    if (k < 0 || k > 1) {
      ref.current.visible = false;
      return;
    }
    ref.current.visible = true;
    ref.current.position.copy(from.current).addScaledVector(dir.current, k * 26);
    ref.current.rotation.z = Math.atan2(dir.current.y, dir.current.x);
    mat.opacity = Math.sin(k * Math.PI) * 0.7;
  });
  return (
    <mesh ref={ref} material={mat} visible={false}>
      <planeGeometry args={[4, 0.03]} />
    </mesh>
  );
}

/** Drops the render resolution on slow devices so scrolling stays smooth. */
function AdaptiveQuality() {
  const { setDpr } = useThree();
  const acc = useRef({ t: 0, n: 0, level: 2 });
  const levels = [1, 1.25, Math.min(1.5, window.devicePixelRatio || 1)];
  useFrame((_, dt) => {
    const a = acc.current;
    a.t += dt;
    a.n++;
    if (a.t < 1.5) return;
    const fps = a.n / a.t;
    a.t = 0;
    a.n = 0;
    if (fps < 48 && a.level > 0) {
      a.level--;
      setDpr(levels[a.level]);
    } else if (fps > 58 && a.level < levels.length - 1) {
      a.level++;
      setDpr(levels[a.level]);
    }
  });
  return null;
}


// ---------- text panels live in the world ----------
// Each section's DOM layer is a screen-sized panel anchored in 3D space. At its own camera stop the panel
// fills the screen exactly (flat and readable); as the camera travels, the panel pans, tilts and scales
// with the rest of the world. We project its four world corners each frame and map the layer onto them.

function solveHomography(dst: number[][], W: number, H: number): number[] | null {
  const src = [[0, 0], [W, 0], [W, H], [0, H]];
  const A: number[][] = [];
  const bv: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    bv.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    bv.push(v);
  }
  // Gaussian elimination
  const n = 8;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-12) return null;
    [A[c], A[piv]] = [A[piv], A[c]];
    [bv[c], bv[piv]] = [bv[piv], bv[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      bv[r] -= f * bv[c];
    }
  }
  return bv.map((v, i) => v / A[i][i]);
}

function shotForScene(i: number): Shot {
  const list = chrono.mobile ? MOBILE : DESKTOP;
  const hour = chrono.sceneHours[i] ?? 0;
  const base = { ...list[Math.max(0, Math.min(list.length - 1, hour))] };
  const pj = chrono.sceneProjects[i];
  if (hour === 3) {
    // like a drone circling a church: each project is the next stop on an orbit around the clock
    const step = pj == null ? 0 : pj + 1;
    base.az += step * ORBIT_STEP;
  }
  return base;
}

/** How many rings down the project thread the camera is (fractional while moving). */
function projectStepAt(t: number): number {
  const n = Math.max(1, chrono.sceneHours.length);
  const i = Math.max(0, Math.min(n - 1, Math.floor(t)));
  const j = Math.min(n - 1, i + 1);
  const st = (k: number) => (chrono.sceneHours[k] === 3 && chrono.sceneProjects[k] != null ? (chrono.sceneProjects[k] as number) + 1 : 0);
  const f = smoothstep(0, 1, THREE.MathUtils.clamp(t - i, 0, 1));
  return THREE.MathUtils.lerp(st(i), st(j), f);
}

function lerpShots(t: number): Shot {
  const n = Math.max(1, chrono.sceneHours.length);
  const i = Math.max(0, Math.min(n - 1, Math.floor(t)));
  const j = Math.min(n - 1, i + 1);
  const f = smoothstep(0, 1, THREE.MathUtils.clamp(t - i, 0, 1));
  const a = shotForScene(i);
  const b = shotForScene(j);
  const L = THREE.MathUtils.lerp;
  return { az: L(a.az, b.az, f), el: L(a.el, b.el, f), dist: L(a.dist, b.dist, f), ty: L(a.ty, b.ty, f), shift: L(a.shift, b.shift, f), op: L(a.op, b.op, f) };
}

function placeCamera(cam: THREE.PerspectiveCamera, shot: Shot, W: number, H: number, az: number, el: number, dist: number) {
  cam.position.set(Math.sin(az) * Math.cos(el) * dist, shot.ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  cam.lookAt(0, shot.ty, 0);
  const shiftPx = shot.shift * W;
  if (Math.abs(shiftPx) > 0.5) cam.setViewOffset(W, H, -shiftPx, 0, W, H);
  else if (cam.view) cam.clearViewOffset();
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** World corners of each panel, computed from that scene's resting camera. */
function computeAnchors(W: number, H: number): THREE.Vector3[][] {
  const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 200);
  const out: THREE.Vector3[][] = [];
  const fwd = new THREE.Vector3();
  for (let i = 0; i < chrono.sceneHours.length; i++) {
    const shot = shotForScene(i);
    placeCamera(cam, shot, W, H, shot.az, shot.el, shot.dist);
    cam.getWorldDirection(fwd);
    // panel floats between the camera and the clock
    const D = shot.dist * 0.55;
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => {
      const p = new THREE.Vector3(x, y, 0.5).unproject(cam);
      const dir = p.sub(cam.position).normalize();
      const tt = D / dir.dot(fwd);
      return cam.position.clone().addScaledVector(dir, tt);
    });
    out.push(corners);
  }
  return out;
}

function World() {
  const { size } = useThree();
  const rig = useRef<THREE.Group>(null);
  const fader = useFader();
  const relicFader = useFader();
  const smoothH = useRef(0);
  const pointer = useRef(new THREE.Vector2());
  const target = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => pointer.current.set(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const anchors = useRef<{ key: string; list: THREE.Vector3[][] }>({ key: '', list: [] });
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const smoothScene = useRef(0);
  const clockRig = useRef<THREE.Group>(null);
  const clockDrift = useRef(0);

  useFrame((s, dt) => {
    // the camera glides between scene stops; text panels are attached to the world, so they glide with it
    smoothH.current = THREE.MathUtils.damp(smoothH.current, chrono.hour, 2.4, dt);
    smoothScene.current = THREE.MathUtils.damp(smoothScene.current, chrono.scene, 2.6, dt);
    const sc = smoothScene.current;
    const h = smoothH.current;
    const shot = lerpShots(sc);
    const t = s.clock.elapsedTime;
    const read = chrono.raw - Math.floor(chrono.raw);
    const az = shot.az + (read - 0.5) * 0.08 + pointer.current.x * 0.04 + Math.sin(t * 0.13) * 0.012;
    const el = shot.el - pointer.current.y * 0.03 + Math.sin(t * 0.11) * 0.01;
    // pull back a little mid-move between hours; between projects the camera only slides down the thread
    const si = Math.floor(sc);
    const alongThread = chrono.sceneHours[si] === 3 && chrono.sceneHours[si + 1] === 3;
    const dist = shot.dist + (alongThread ? 0 : Math.sin((sc - si) * Math.PI) * 1.6);
    const cam = s.camera as THREE.PerspectiveCamera;
    const fov = FOV + travel.warp * 2;
    cam.fov = THREE.MathUtils.damp(cam.fov, fov, 6, dt);
    chrono.shift = shot.shift;
    placeCamera(cam, shot, size.width, size.height, az, el, dist);
    void target;

    // place each section's text panel in the world
    const key = `${size.width}x${size.height}:${chrono.layoutVersion}:${chrono.mobile}`;
    if (anchors.current.key !== key) anchors.current = { key, list: computeAnchors(size.width, size.height) };
    const W = size.width;
    const H = size.height;
    chrono.sceneEls.forEach((el, i) => {
      const corners = anchors.current.list[i];
      if (!corners || el.style.visibility === 'hidden') return;
      if (chrono.sceneHours[i] === 3) {
        // projects: the camera orbits the clock while the text slides straight up and down, page by page
        el.style.transform = `translate3d(0, ${((i - sc) * H).toFixed(1)}px, 0)`;
        return;
      }
      const pts: number[][] = [];
      for (const c of corners) {
        tmp.copy(c).applyMatrix4(cam.matrixWorldInverse);
        if (tmp.z > -0.2) {
          el.style.transform = 'scale(0)';
          return;
        }
        tmp.copy(c).project(cam);
        pts.push([(tmp.x + 1) * 0.5 * W, (1 - tmp.y) * 0.5 * H]);
      }
      const m = solveHomography(pts, W, H);
      if (!m) return;
      const [a1, b1, c1, d1, e1, f1, g1, h1] = m;
      el.style.transform = `matrix3d(${a1},${d1},0,${g1},${b1},${e1},0,${h1},0,0,1,0,${c1},${f1},0,1)`;
    });

    spineHook.fn?.(cam, sc, dt, t);

    // camera-attached layers (haze, dust) follow the camera
    if (rig.current) {
      rig.current.position.copy(cam.position);
      rig.current.quaternion.copy(cam.quaternion);
    }
    const collapse = smoothstep(5.4, 6, h);
    fader.apply(shot.op);
    relicFader.apply(shot.op * (1 - collapse));
  });

  return (
    <>
      <AdaptiveQuality />
      <Travel />
      <Stars count={chrono.mobile ? 900 : 1800} />
      <Relics fader={relicFader} />
      <group ref={clockRig}>
        <Clock fader={fader} />
        <Scanner fader={fader} />
        <HalftonePortrait />
        <Ripple fader={fader} />
      </group>
      <ProjectSpine />
      <group ref={rig}>
        <group position={[0, 0, -CAM_Z]}>
          <Haze />
          <ShootingStar />
          <Dust count={chrono.mobile ? 40 : 90} />
        </group>
      </group>
    </>
  );
}

export default function ChronoScene() {
  return (
    <Canvas
      className="!fixed inset-0"
      style={{ position: 'fixed', inset: 0 }}
      dpr={Math.min(1.5, window.devicePixelRatio || 1)}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ position: [0, 0, CAM_Z], fov: FOV, near: 0.1, far: 200 }}
      onCreated={({ gl }) => gl.setClearColor('#050507')}
    >
      <World />
    </Canvas>
  );
}
