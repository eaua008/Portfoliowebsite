import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, MeshReflectorMaterial, Stars, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import portraitImg from '../assets/images/portrait.jpg';
import { scrollState } from './scrollState';
import { DISTANCE_FACTOR, PX_TO_WORLD, stopSizes, type Stop } from './stops';

/*
 * "Clock hall": a still, night-blue hall of monoliths on a mirror floor, with a
 * giant clock behind. The camera never zooms or turns. Scrolling moves time:
 * each section is an hour on the clock and the hands sweep to it.
 */

const BG = '#070917';
const FOV_WIDE = 46;
const FOV_NARROW = 58;
const CAM_D = 11;
const FLOOR_Y = -5;
const GLOW = '#e4dcff';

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
        <meshBasicMaterial color={GLOW} toneMapped={false} transparent opacity={0.9} />
      </mesh>
      <mesh ref={b} scale={0.72}>
        <torusGeometry args={[13, 0.04, 8, 200, Math.PI * 0.9]} />
        <meshBasicMaterial color={GLOW} toneMapped={false} transparent opacity={0.5} />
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
      <meshBasicMaterial color={GLOW} toneMapped={false} transparent opacity={o} />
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
          <meshBasicMaterial map={runes} transparent opacity={0.28} toneMapped={false} depthWrite={false} />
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
    grad.addColorStop(0, 'rgba(120,118,220,0.85)');
    grad.addColorStop(0.45, 'rgba(60,62,150,0.45)');
    grad.addColorStop(1, 'rgba(7,9,23,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <mesh position={[0, 4, -95]}>
      <planeGeometry args={[260, 150]} />
      <meshBasicMaterial map={tex} transparent fog={false} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

function Pedestal() {
  return (
    <group position={[0, FLOOR_Y, -12]}>
      <mesh position={[0, 2.2, 0]}>
        <boxGeometry args={[1.8, 4.4, 1.8]} />
        <meshStandardMaterial color="#3a3d66" emissive="#1a1b38" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, 4.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.8, 1.8]} />
        <meshBasicMaterial color={GLOW} toneMapped={false} transparent opacity={0.6} />
      </mesh>
      <pointLight position={[0, 5.5, 0]} color="#cbbcff" intensity={14} distance={14} />
    </group>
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
        <meshBasicMaterial color={GLOW} transparent opacity={0.45} toneMapped={false} />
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

function StopContent({ stop, active, visible, narrow, hero }: { stop: Stop; active: boolean; visible: boolean; narrow: boolean; hero: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const group = useRef<THREE.Group>(null);
  const isHero = stop.index === 0;
  const { size } = useThree();
  const [fit, setFit] = useState(1);
  const baseY = narrow ? 0.3 : 0.45;

  // each stop drifts up and fades as the next hour arrives; no zoom, no sideways motion
  const lastOpacity = useRef(-1);
  useFrame(() => {
    const d = stop.index - scrollState.smoothStop;
    if (group.current) group.current.position.y = baseY - d * 1.6;
    const op = Math.round(Math.min(1, Math.max(0, 1 - Math.max(0, Math.abs(d) - 0.08) * 1.9)) * 50) / 50;
    if (op === lastOpacity.current || !ref.current) return;
    lastOpacity.current = op;
    ref.current.style.opacity = String(op);
    ref.current.style.visibility = op === 0 ? 'hidden' : 'visible';
    if (group.current) group.current.visible = op > 0;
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
      const fov = narrow ? FOV_NARROW : FOV_WIDE;
      const vh = 2 * CAM_D * Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      const vw = vh * (size.width / size.height);
      setFit(Math.min(1, (vh * (narrow ? 0.76 : 0.84)) / h, (vw * 0.9) / w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, stop.index, isHero, narrow, size.width, size.height]);

  const textOffset: [number, number, number] = isHero ? (narrow ? [0, -2.0, 0] : [-2.1, 0, 0]) : [0, 0, 0];

  return (
    <group ref={group} position={[0, baseY, 0]} scale={fit}>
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

export default function ChronoScene({ stops, active, narrow, hero }: { stops: Stop[]; active: number; narrow: boolean; hero: ReactNode }) {
  const { size } = useThree();
  const aspect = size.width / size.height;

  // two big chains framing the view in the foreground, the rest hanging in the hall
  const chains = useMemo<ChainDef[]>(() => {
    const t = Math.tan(THREE.MathUtils.degToRad(narrow ? FOV_NARROW : FOV_WIDE) / 2);
    const edge = (z: number) => (CAM_D - z) * t * aspect;
    return [
      { from: new THREE.Vector3(-edge(3) * 0.98, 7, 3), to: new THREE.Vector3(-edge(5) * 0.86, -7, 5), size: 0.55 },
      { from: new THREE.Vector3(edge(3) * 0.98, 7, 3), to: new THREE.Vector3(edge(5) * 0.86, -7, 5), size: 0.55 },
      { from: new THREE.Vector3(-20, 26, -22), to: new THREE.Vector3(-6, FLOOR_Y, -14), size: 0.32 },
      { from: new THREE.Vector3(22, 26, -24), to: new THREE.Vector3(7, FLOOR_Y, -13), size: 0.32 },
      { from: new THREE.Vector3(-5, 28, -30), to: new THREE.Vector3(-1.5, 14, -33), size: 0.28 },
      { from: new THREE.Vector3(12, 28, -30), to: new THREE.Vector3(8.5, 12, -33), size: 0.28 },
    ];
  }, [aspect, narrow]);

  return (
    <>
      <color attach="background" args={[BG]} />
      <fog attach="fog" args={['#12163a', 34, 110]} />
      <ambientLight intensity={0.5} color="#8a90c8" />
      <hemisphereLight args={['#9aa0e0', '#0a0b1a', 0.6]} />
      <directionalLight position={[-10, 20, 10]} intensity={0.8} color="#c8c4ff" />
      <pointLight position={[0, 6, -26]} intensity={90} distance={60} color="#b9aaff" />
      <pointLight position={[0, 2, -60]} intensity={120} distance={70} color="#8f9cff" />
      <CameraRig narrow={narrow} />
      <SkyGlow />
      <Stars radius={90} depth={40} count={2500} factor={3} saturation={0} fade speed={0.4} />
      <Clock count={stops.length} position={[0, narrow ? 7 : 5.5, -46]} radius={narrow ? 11 : 13} />
      <mesh position={[-15, 13, -40]}>
        <sphereGeometry args={[2.6, 48, 48]} />
        <meshStandardMaterial color="#3b3e68" metalness={0.6} roughness={0.25} />
      </mesh>
      <Monoliths />
      <FloatingBlocks />
      <Chains chains={chains} />
      <OrbitRings />
      <FloorCircles />
      <Pedestal />
      <Floor />
      {stops.map((s) => (
        <StopContent key={s.key} stop={s} active={s.index === active} visible={Math.abs(s.index - active) <= 1} narrow={narrow} hero={s.index === 0 ? hero : null} />
      ))}
    </>
  );
}
