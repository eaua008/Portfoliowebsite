import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { chrono, smoothstep } from './state';
import { projects, commitHash } from './content';
import { projectCover } from './covers';

// CHRONO_DB: a database built like an astronomical clock, floating in a monochrome void.
// Rings are table rows, numerals carry commit hashes, the core is a B-tree, and thin
// foreign-key threads tie the clock to relics drifting around it. Scrolling turns the clock.

const CAM_Z = 10;
const FOV = 40;
const WHITE = new THREE.Color('#eef2f6');
const CYAN = new THREE.Color('#d1f7ff');
const GREY = new THREE.Color('#8b93a1');

type Pose = { x: number; y: number; z: number; s: number; rx: number; ry: number; op: number };

// One pose per hour (section). x/y are fractions of the visible half-width/height at the clock's depth.
const DESKTOP: Pose[] = [
  { x: 0.55, y: 0, z: -1, s: 0.85, rx: 0, ry: -0.35, op: 1 }, // I origin
  { x: 0.66, y: -0.05, z: -2, s: 1.05, rx: 0.12, ry: -0.75, op: 0.8 }, // II about
  { x: 0.8, y: 0.05, z: -6, s: 1, rx: 0, ry: -0.6, op: 0.4 }, // III skills
  { x: 0.78, y: 0, z: -9, s: 1.2, rx: 0, ry: -0.55, op: 0.45 }, // IV projects
  { x: 0.64, y: 0.1, z: -3, s: 1, rx: 1.12, ry: 0, op: 0.75 }, // V experience
  { x: 0.64, y: -0.1, z: -3, s: 1, rx: 1.25, ry: 0.35, op: 0.75 }, // VI education
  { x: 0, y: 0.6, z: -7, s: 0.42, rx: 0, ry: 0, op: 0.9 }, // VII contact
];
const MOBILE: Pose[] = DESKTOP.map((p, i) => ({
  ...p,
  x: 0,
  y: i === 6 ? 0.62 : 0.38,
  z: p.z - 3,
  s: 0.8,
  op: p.op * 0.45,
}));

// Hour hand positions for each section: I..VI, then it strikes XII at contact.
const HOUR_HAND = [1, 2, 3, 4, 5, 6, 12];

function halfSize(depth: number, aspect: number) {
  const h = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (CAM_Z - depth);
  return { w: h * aspect, h };
}

function lerpPose(list: Pose[], t: number): Pose {
  const i = Math.max(0, Math.min(list.length - 1, Math.floor(t)));
  const j = Math.min(list.length - 1, i + 1);
  const f = THREE.MathUtils.clamp(t - i, 0, 1);
  const a = list[i];
  const b = list[j];
  const L = THREE.MathUtils.lerp;
  return { x: L(a.x, b.x, f), y: L(a.y, b.y, f), z: L(a.z, b.z, f), s: L(a.s, b.s, f), rx: L(a.rx, b.rx, f), ry: L(a.ry, b.ry, f), op: L(a.op, b.op, f) };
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
      pos[i * 3 + 2] = -Math.abs(r * Math.cos(ph)) - 5;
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
    ref.current.scale.z = 1 + warp.current * 1.6;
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
      <mesh position={[18, 6, 0]} scale={60}>
        <planeGeometry />
        <meshBasicMaterial map={a} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position={[-22, -10, -5]} scale={70}>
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

  const circles = useMemo(
    () =>
      [3.0, 3.85, 4.05, 2.35, 1.55].map((r, i) => (
        <lineLoop key={r} geometry={circleLine(r)} material={reg(new THREE.LineBasicMaterial({ color: i === 2 ? CYAN : WHITE, transparent: true, opacity: 0.35, depthWrite: false }), i === 2 ? 0.45 : 0.28)} />
      )),
    [reg],
  );

  const ticks = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.015, 0.14);
    const geoBig = new THREE.PlaneGeometry(0.035, 0.32);
    const mat = reg(basic(WHITE, 0.6), 0.6);
    const out: ReactElement[] = [];
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      const r = big ? 3.62 : 3.7;
      out.push(<mesh key={i} geometry={big ? geoBig : geo} material={mat} position={[Math.sin(a) * r, Math.cos(a) * r, 0]} rotation={[0, 0, -a]} />);
    }
    return out;
  }, [reg]);

  const numerals = useMemo(() => {
    const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    return romans.map((n, i) => {
      const a = (i / 12) * Math.PI * 2;
      const r = 4.55;
      const mat = reg(new THREE.MeshBasicMaterial({ map: numeralTexture(n, commitHash(`hour-${n}`)), transparent: true, opacity: 0.9, depthWrite: false }), 0.9);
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
    const geo = new THREE.PlaneGeometry(0.06, 0.16);
    const mat = reg(basic(GREY, 0.55), 0.55);
    const out: ReactElement[] = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      out.push(<mesh key={i} geometry={geo} material={mat} position={[Math.sin(a) * 1.68, Math.cos(a) * 1.68, 0]} rotation={[0, 0, -a]} />);
    }
    return out;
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
    // the index tree lights up during the skills hour
    const lit = 1 - Math.min(1, Math.abs(h - 2) * 1.2);
    coreMats.current.forEach((m, i) => {
      m.color.copy(i === 0 ? CYAN : WHITE).multiplyScalar(0.7 + lit * 0.6 + (lit > 0 ? Math.sin(t * 2 + i) * 0.15 * lit : 0));
    });
  });

  const smoothHour = useRef(0);
  useFrame((_, dt) => {
    smoothHour.current = THREE.MathUtils.damp(smoothHour.current, chrono.hour, 4, dt);
  });

  return (
    <group>
      {circles}
      <RowRing radius={3.3} count={120} depth={0.2} opacity={0.26} reg={reg} onRef={(g) => { ringA.current = g; }} />
      <RowRing radius={2.7} count={90} depth={0.12} opacity={0.2} reg={reg} onRef={(g) => { ringB.current = g; }} alt />
      <RowRing radius={2.0} count={64} depth={0.07} opacity={0.24} reg={reg} onRef={(g) => { ringC.current = g; }} alt />
      <mesh ref={textRing} material={textRingMat}>
        <ringGeometry args={[3.88, 4.02, 128, 1]} />
      </mesh>
      {ticks}
      {numerals}
      <group ref={gear}>{gearTeeth}</group>
      <group ref={core}>{btree}</group>
      {/* hands */}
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

/** Descending rings for the experience and education hours: a spiral timeline into the void. */
function TimelineRings({ fader }: { fader: ReturnType<typeof useFader> }) {
  const ref = useRef<THREE.Group>(null);
  const mats = useMemo(() => Array.from({ length: 9 }, (_, i) => basic(i % 3 === 0 ? CYAN : WHITE, 0)), []);
  const smooth = useRef(0);
  void fader;
  useFrame((s, dt) => {
    smooth.current = THREE.MathUtils.damp(smooth.current, chrono.hour, 4, dt);
    const h = smooth.current;
    const w = smoothstep(3.4, 4, h) * (1 - smoothstep(5.4, 5.9, h));
    if (!ref.current) return;
    ref.current.visible = w > 0.01;
    ref.current.position.y = (h - 4) * 3.2;
    ref.current.rotation.y = s.clock.elapsedTime * 0.05;
    mats.forEach((m, i) => (m.opacity = w * (0.22 + (i % 3 === 0 ? 0.2 : 0))));
  });
  return (
    <group ref={ref}>
      {mats.map((m, i) => (
        <mesh key={i} material={m} position={[0, -i * 1.4, 0]} rotation={[Math.PI / 2 - 0.25, 0, i * 0.4]}>
          <ringGeometry args={[2.2 + i * 0.08, 2.24 + i * 0.08, 96]} />
        </mesh>
      ))}
    </group>
  );
}

/** Glass "time capsules" orbiting during the projects hour, each showing the project image. */
function Capsules() {
  const { size } = useThree();
  const groups = useRef<(THREE.Group | null)[]>([]);
  const smoothP = useRef(0);
  const smoothH = useRef(0);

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

  useFrame((_, dt) => {
    smoothP.current = THREE.MathUtils.damp(smoothP.current, chrono.project, 5, dt);
    smoothH.current = THREE.MathUtils.damp(smoothH.current, chrono.hour, 5, dt);
    const h = smoothH.current;
    const w = chrono.mobile ? 0 : smoothstep(2.45, 2.95, h) * (1 - smoothstep(3.6, 3.95, h));
    const aspect = size.width / size.height;
    const zf = 2;
    const hs = halfSize(zf, aspect);
    const r = 3.4;
    const cx = hs.w * 0.58;
    const n = projects.length;
    items.forEach((it, i) => {
      const g = groups.current[i];
      if (!g) return;
      const a = ((i - smoothP.current) / n) * Math.PI * 2;
      g.visible = w > 0.01;
      // enter from below as the hour arrives
      const rise = (1 - w) * -3;
      g.position.set(cx + Math.sin(a) * r, rise + Math.sin(a * 2) * 0.12, zf - r + Math.cos(a) * r);
      g.rotation.set(0, a * 0.9, 0);
      const front = Math.pow((Math.cos(a) + 1) / 2, 4);
      const k = w * (0.12 + 0.88 * front);
      it.image.opacity = k;
      it.glass.opacity = w * 0.05;
      it.edge.opacity = w * (0.15 + 0.45 * front);
      it.base.opacity = w * 0.5 * front;
      const sc = 0.82 + 0.18 * front;
      g.scale.setScalar(sc);
    });
  });

  return (
    <group>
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


// ---------- fly-through: you travel forward through the database as you scroll ----------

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

const GATES = 11;
const GATE_GAP = 10;
const GATE_LEN = GATES * GATE_GAP;

/** Ring gates (index pages) spaced along the path; the camera flies through them. */
function Gates() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const gates = useMemo(
    () =>
      Array.from({ length: GATES }, (_, i) => {
        const r = 7.5 + (i % 3) * 1.6;
        const solid = basic(WHITE, 0);
        const arc = basic(i % 4 === 0 ? CYAN : WHITE, 0);
        const ticks = basic(WHITE, 0);
        const label = new THREE.MeshBasicMaterial({
          map: numeralTexture(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][i], commitHash(`gate-${i}`)),
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const tickGeo = new THREE.PlaneGeometry(0.03, 0.35);
        const tickList: [number, number, number][] = [];
        for (let k = 0; k < 36; k++) {
          const a = (k / 36) * Math.PI * 2;
          tickList.push([Math.cos(a) * (r - 0.35), Math.sin(a) * (r - 0.35), a]);
        }
        return { r, solid, arc, ticks, label, tickGeo, tickList, x: ((i * 37) % 5) - 2, y: ((i * 53) % 3) - 1, spin: (i % 2 ? 1 : -1) * (0.03 + (i % 3) * 0.015), arcLen: 0.6 + (i % 4) * 0.35 };
      }),
    [],
  );
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    gates.forEach((g, i) => {
      const grp = groups.current[i];
      if (!grp) return;
      // distance ahead of the camera, wrapping so gates keep coming
      const d = (((i * GATE_GAP - travel.z) % GATE_LEN) + GATE_LEN) % GATE_LEN;
      grp.position.set(g.x, g.y, CAM_Z - 1 - d);
      grp.rotation.z = t * g.spin + i;
      const fadeFar = 1 - smoothstep(GATE_LEN * 0.55, GATE_LEN * 0.95, d);
      const fadeNear = smoothstep(0.5, 6, d);
      const k = fadeFar * fadeNear * (chrono.mobile ? 0.6 : 1);
      g.solid.opacity = k * 0.16;
      g.arc.opacity = k * 0.5;
      g.ticks.opacity = k * 0.3;
      g.label.opacity = k * 0.55;
    });
  });
  return (
    <group>
      {gates.map((g, i) => (
        <group key={i} ref={(el) => { groups.current[i] = el; }}>
          <mesh material={g.solid}>
            <ringGeometry args={[g.r, g.r + 0.025, 160]} />
          </mesh>
          <mesh material={g.arc}>
            <ringGeometry args={[g.r + 0.12, g.r + 0.2, 64, 1, 0, g.arcLen]} />
          </mesh>
          <mesh material={g.arc} rotation={[0, 0, Math.PI]}>
            <ringGeometry args={[g.r + 0.12, g.r + 0.2, 32, 1, 0, g.arcLen * 0.4]} />
          </mesh>
          {g.tickList.map(([x, y, a], k) => (
            <mesh key={k} geometry={g.tickGeo} material={g.ticks} position={[x, y, 0]} rotation={[0, 0, a + Math.PI / 2]} scale={k % 9 === 0 ? [2, 1.6, 1] : 1} />
          ))}
          <mesh material={g.label} position={[0, g.r + 0.75, 0]}>
            <planeGeometry args={[1.2, 0.75]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Drifting table-row fragments around the camera; they stretch into streaks when you scroll fast. */
function Debris({ count }: { count: number }) {
  const LEN = 70;
  const mesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.03, 0.03, 0.5);
    const mat = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.InstancedMesh(geo, mat, count);
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) m.setColorAt(i, col.copy(Math.random() > 0.9 ? CYAN : Math.random() > 0.5 ? WHITE : GREY));
    return m;
  }, [count]);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, () => {
        // keep a clear tunnel along the view axis so nothing flies through the text
        const a = Math.random() * Math.PI * 2;
        const r = 2.5 + Math.pow(Math.random(), 0.7) * 13;
        return { x: Math.cos(a) * r * 1.3, y: Math.sin(a) * r * 0.75, d: Math.random() * LEN, w: 0.6 + Math.random() * 2.2, sp: 0.6 + Math.random() * 0.8 };
      }),
    [count],
  );
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const warp = travel.warp;
    for (let i = 0; i < count; i++) {
      const sd = seeds[i];
      const d = (((sd.d - travel.z * sd.sp) % LEN) + LEN) % LEN;
      o.position.set(sd.x, sd.y, CAM_Z - 0.5 - d);
      const fade = smoothstep(0, 4, d) * (1 - smoothstep(LEN * 0.6, LEN, d));
      o.scale.set(sd.w * fade + 0.001, 1 * fade + 0.001, (1 + warp * 14) * fade + 0.001);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

function World() {
  const { size } = useThree();
  const clockGroup = useRef<THREE.Group>(null);
  const relicsGroup = useRef<THREE.Group>(null);
  const timeline = useRef<THREE.Group>(null);
  const fader = useFader();
  const relicFader = useFader();
  const smoothH = useRef(0);
  const pointer = useRef(new THREE.Vector2());

  useEffect(() => {
    const onMove = (e: PointerEvent) => pointer.current.set(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useFrame((s, dt) => {
    smoothH.current = THREE.MathUtils.damp(smoothH.current, chrono.hour, 3.2, dt);
    const poses = chrono.mobile ? MOBILE : DESKTOP;
    const p = lerpPose(poses, smoothH.current);
    const aspect = size.width / size.height;
    const hs = halfSize(p.z, aspect);
    const g = clockGroup.current;
    if (g) {
      g.position.set(p.x * hs.w, p.y * hs.h, p.z);
      g.scale.setScalar(p.s);
      g.rotation.set(p.rx + pointer.current.y * 0.05, p.ry + pointer.current.x * 0.08 + (chrono.raw - smoothH.current) * 0.45 + Math.sin(s.clock.elapsedTime * 0.1) * 0.06, 0);
    }
    if (relicsGroup.current && g) {
      relicsGroup.current.position.copy(g.position);
      relicsGroup.current.rotation.copy(g.rotation);
      relicsGroup.current.scale.copy(g.scale);
    }
    if (timeline.current && g) {
      timeline.current.position.set(g.position.x, 0, g.position.z - 1);
    }
    // the light collapses into a point at contact
    const collapse = smoothstep(5.4, 6, smoothH.current);
    fader.apply(p.op);
    relicFader.apply(p.op * (1 - collapse));
    const cam = s.camera as THREE.PerspectiveCamera;
    const t = s.clock.elapsedTime;
    // a slow floating sway so the view is never frozen, plus a gentle orbit as you read through a section
    const read = chrono.raw - Math.floor(chrono.raw);
    const swayX = Math.sin(t * 0.21) * 0.35 + (read - 0.5) * 0.9;
    const swayY = Math.sin(t * 0.17 + 1) * 0.22;
    cam.position.x = THREE.MathUtils.damp(cam.position.x, pointer.current.x * 0.5 + swayX, 2, dt);
    cam.position.y = THREE.MathUtils.damp(cam.position.y, -pointer.current.y * 0.3 + swayY, 2, dt);
    cam.lookAt(swayX * 0.4, swayY * 0.3, -6);
    // bank into each hour change, like turning through the corridor
    const turn = smoothH.current - Math.floor(smoothH.current);
    const dir = Math.floor(smoothH.current) % 2 ? -1 : 1;
    cam.rotateZ(Math.sin(turn * Math.PI) * 0.07 * dir + Math.sin(t * 0.13) * 0.012);
    const fov = FOV + travel.warp * 9;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = THREE.MathUtils.damp(cam.fov, fov, 6, dt);
      cam.updateProjectionMatrix();
    }
  });

  return (
    <>
      <Haze />
      <Travel />
      <Stars count={chrono.mobile ? 900 : 1800} />
      <Gates />
      <Debris count={chrono.mobile ? 220 : 520} />
      <group ref={relicsGroup}>
        <Relics fader={relicFader} />
      </group>
      <group ref={clockGroup}>
        <Clock fader={fader} />
        <Ripple fader={fader} />
      </group>
      <group ref={timeline}>
        <TimelineRings fader={fader} />
      </group>
      <Capsules />
    </>
  );
}

export default function ChronoScene() {
  return (
    <Canvas
      className="!fixed inset-0"
      style={{ position: 'fixed', inset: 0 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      camera={{ position: [0, 0, CAM_Z], fov: FOV, near: 0.1, far: 200 }}
      onCreated={({ gl }) => gl.setClearColor('#050507')}
    >
      <World />
    </Canvas>
  );
}
