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
    const cx = hs.w * 0.6;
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
      const sc = (0.82 + 0.18 * front) * 0.86;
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
    const swayX = Math.sin(t * 0.21) * 0.15 + (read - 0.5) * 0.4;
    const swayY = Math.sin(t * 0.17 + 1) * 0.1;
    cam.position.x = THREE.MathUtils.damp(cam.position.x, pointer.current.x * 0.5 + swayX, 2, dt);
    cam.position.y = THREE.MathUtils.damp(cam.position.y, -pointer.current.y * 0.3 + swayY, 2, dt);
    cam.lookAt(swayX * 0.4, swayY * 0.3, -6);
    // bank into each hour change, like turning through the corridor
    const turn = smoothH.current - Math.floor(smoothH.current);
    const dir = Math.floor(smoothH.current) % 2 ? -1 : 1;
    cam.rotateZ(Math.sin(turn * Math.PI) * 0.025 * dir);
    const fov = FOV + travel.warp * 2.5;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = THREE.MathUtils.damp(cam.fov, fov, 6, dt);
      cam.updateProjectionMatrix();
    }
  });

  return (
    <>
      <AdaptiveQuality />
      <Haze />
      <ShootingStar />
      <Dust count={chrono.mobile ? 40 : 90} />
      <Travel />
      <Stars count={chrono.mobile ? 900 : 1800} />
      <group ref={relicsGroup}>
        <Relics fader={relicFader} />
      </group>
      <group ref={clockGroup}>
        <Clock fader={fader} />
        <Scanner fader={fader} />
        <HalftonePortrait />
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
      dpr={Math.min(1.5, window.devicePixelRatio || 1)}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ position: [0, 0, CAM_Z], fov: FOV, near: 0.1, far: 200 }}
      onCreated={({ gl }) => gl.setClearColor('#050507')}
    >
      <World />
    </Canvas>
  );
}
