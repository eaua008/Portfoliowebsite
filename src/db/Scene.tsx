import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import portraitImg from '../assets/images/portrait.jpg';
import { scrollState } from './scrollState';
import { DISTANCE_FACTOR, PX_TO_WORLD, shaft, stopPose, stopSizes, type Stop } from './stops';
import { DB_SECTIONS } from './sections';

const ACCENT = new THREE.Color('#67e8f9');
const BG = '#070b12';
const FOV_WIDE = 46;
const FOV_NARROW = 58;

const rand = (n: number) => {
  const x = Math.sin(n * 91.37) * 10000;
  return x - Math.floor(x);
};

/* ------------------------------------------------------------------ */
/* Camera: drops straight down the shaft. No zoom, no turning.          */
/* ------------------------------------------------------------------ */
function CameraRig({ count, narrow }: { count: number; narrow: boolean }) {
  const { camera } = useThree();
  useFrame(({ clock }) => {
    const cam = camera as THREE.PerspectiveCamera;
    const fov = narrow ? FOV_NARROW : FOV_WIDE;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const s = Math.min(Math.max(scrollState.smoothStop, 0), count - 1);
    const t = clock.elapsedTime;
    const y = -s * shaft.H;
    camera.position.set(Math.sin(t * 0.3) * 0.04 + scrollState.px * 0.12, y + scrollState.py * 0.08, shaft.D);
    camera.lookAt(scrollState.px * 0.04, y, 0);
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* The shaft: walls made of table rows, page boundaries, falling data    */
/* ------------------------------------------------------------------ */
const VALUES = ['NULL', 'true', 'false', '0x3fa1', '0x00c2', '2025-03-11', '2024-08-02', 'res_042', 'req_118', 'usr_07', 'APPROVED', 'PENDING', 'ARCHIVED', '128', '4096', '17', '3.14', 'utf8mb4', 'idx_res', 'fk_user', 'b-tree', 'page 12', 'lsn 8832', 'commit', 'txn 991'];

function makeRowsTexture(seed: number) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#080d15';
  g.fillRect(0, 0, 1024, 1024);
  const rowH = 32;
  const cols = [0, 150, 330, 520, 700, 860, 1024];
  g.font = '15px JetBrains Mono, monospace';
  g.textBaseline = 'middle';
  for (let r = 0; r < 1024 / rowH; r++) {
    const y = r * rowH;
    if (r % 2 === 0) {
      g.fillStyle = 'rgba(148,163,184,0.025)';
      g.fillRect(0, y, 1024, rowH);
    }
    g.fillStyle = 'rgba(148,163,184,0.10)';
    g.fillRect(0, y + rowH - 1, 1024, 1);
    for (let ci = 0; ci < cols.length - 1; ci++) {
      const v = VALUES[Math.floor(rand(seed + r * 7.3 + ci * 1.9) * VALUES.length)];
      const hot = rand(seed * 3 + r + ci * 11) > 0.94;
      g.fillStyle = hot ? 'rgba(103,232,249,0.42)' : ci === 0 ? 'rgba(103,232,249,0.16)' : 'rgba(148,163,184,0.15)';
      g.fillText(v, cols[ci] + 14, y + rowH / 2);
    }
  }
  g.fillStyle = 'rgba(148,163,184,0.10)';
  for (const x of cols) g.fillRect(x, 0, 1, 1024);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function Shaft({ count, narrow }: { count: number; narrow: boolean }) {
  const top = shaft.H * 1.2;
  const bottom = -(count - 1) * shaft.H - shaft.H * 1.2;
  const height = top - bottom;
  const midY = (top + bottom) / 2;
  const halfW = narrow ? 5.2 : 10;
  const backZ = -14;
  const depth = shaft.D - backZ + 2;

  const backTex = useMemo(() => makeRowsTexture(1), []);
  const sideTex = useMemo(() => makeRowsTexture(7), []);
  useMemo(() => {
    backTex.repeat.set((halfW * 2) / 12, height / 12);
    sideTex.repeat.set(depth / 12, height / 12);
  }, [backTex, sideTex, halfW, height, depth]);

  // data keeps streaming slowly up the walls
  useFrame((_, dt) => {
    backTex.offset.y -= dt * 0.012;
    sideTex.offset.y -= dt * 0.012;
  });

  const sideZ = backZ + depth / 2;
  return (
    <group>
      <mesh position={[0, midY, backZ]}>
        <planeGeometry args={[halfW * 2, height]} />
        <meshBasicMaterial map={backTex} />
      </mesh>
      <mesh position={[-halfW, midY, sideZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[depth, height]} />
        <meshBasicMaterial map={sideTex} />
      </mesh>
      <mesh position={[halfW, midY, sideZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[depth, height]} />
        <meshBasicMaterial map={sideTex} />
      </mesh>
      {/* corner edges */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (halfW - 0.02), midY, backZ + 0.02]}>
          <boxGeometry args={[0.04, height, 0.04]} />
          <meshBasicMaterial color="#1e4a5a" />
        </mesh>
      ))}
    </group>
  );
}

/** A glowing frame across the shaft between tables: the page boundary you drop through. */
function PageBoundary({ y, narrow, label }: { y: number; narrow: boolean; label: string | null }) {
  const halfW = narrow ? 5.2 : 10;
  const backZ = -14;
  const front = shaft.D - 3;
  const depth = front - backZ;
  const cz = (front + backZ) / 2;
  const bar = (key: string, pos: [number, number, number], size: [number, number, number], strong = false) => (
    <mesh key={key} position={pos}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={strong ? '#67e8f9' : '#24505f'} transparent opacity={strong ? 0.7 : 0.8} />
    </mesh>
  );
  return (
    <group position={[0, y, 0]}>
      {bar('b', [0, 0, backZ + 0.05], [halfW * 2, 0.05, 0.05], true)}
      {bar('l', [-halfW + 0.05, 0, cz], [0.05, 0.05, depth], true)}
      {bar('r', [halfW - 0.05, 0, cz], [0.05, 0.05, depth], true)}
      {/* faint floor-grid of the boundary */}
      {Array.from({ length: 6 }, (_, i) => bar(`z${i}`, [0, 0, backZ + (i + 1) * (depth / 7)], [halfW * 2, 0.015, 0.015]))}
      {label && (
        <Html transform center distanceFactor={DISTANCE_FACTOR} position={[0, 0.45, backZ + 0.1]} pointerEvents="none" zIndexRange={[1, 0]}>
          <div className="db-level-label select-none" aria-hidden="true">
            {label}
          </div>
        </Html>
      )}
    </group>
  );
}

/** Row records floating at different depths; they slide past as you drop, which gives the depth. */
function FloatingRows({ count, narrow }: { count: number; narrow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const out: { x: number; y: number; z: number; w: number }[] = [];
    const n = count * 7;
    const halfW = narrow ? 4.6 : 9;
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      out.push({
        x: side * (halfW * (0.45 + rand(i * 3.1) * 0.5)),
        y: shaft.H * 1.2 - rand(i * 5.7) * (count * shaft.H + shaft.H),
        z: -12 + rand(i * 2.3) * 9,
        w: 1 + rand(i * 9.1) * 2.4,
      });
    }
    return out;
  }, [count, narrow]);

  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    items.forEach((it, i) => {
      m.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.w, 0.14, 0.02));
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [items]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <boxGeometry />
      <meshBasicMaterial color="#1d4b5c" transparent opacity={0.7} />
    </instancedMesh>
  );
}

/** Small packets falling down the shaft, like rows being fetched. */
function Packets({ count, narrow }: { count: number; narrow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const n = 40;
  const span = count * shaft.H + shaft.H * 2;
  const data = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        x: (rand(i * 4.4) * 2 - 1) * (narrow ? 4.4 : 9),
        z: -13 + rand(i * 6.6) * 10,
        o: rand(i * 8.8) * span,
        v: 1.2 + rand(i * 1.3) * 2.2,
      })),
    [span, narrow],
  );
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const sc = useMemo(() => new THREE.Vector3(0.05, 0.5, 0.05), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    data.forEach((d, i) => {
      const y = shaft.H * 1.2 - ((d.o + t * d.v) % span);
      p.set(d.x, y, d.z);
      m.compose(p, q, sc);
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]}>
      <boxGeometry />
      <meshBasicMaterial color={ACCENT} transparent opacity={0.55} />
    </instancedMesh>
  );
}

function Portrait({ position, scale }: { position: [number, number, number]; scale: number }) {
  const tex = useTexture(portraitImg);
  tex.colorSpace = THREE.SRGBColorSpace;
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) {
      group.current.position.y = position[1] + Math.sin(t * 0.6) * 0.06;
      group.current.rotation.y = -0.12 + Math.sin(t * 0.35) * 0.04;
    }
  });
  return (
    <group ref={group} position={position} scale={scale}>
      <mesh position={[0, 0, -0.03]}>
        <planeGeometry args={[3.16, 4.16]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[3.08, 4.08]} />
        <meshBasicMaterial color="#0b1119" />
      </mesh>
      <mesh>
        <planeGeometry args={[3, 4]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* A stop: real HTML cards placed in 3D, scaled to fit, never zoomed     */
/* ------------------------------------------------------------------ */
function StopContent({ stop, active, visible, narrow, hero }: { stop: Stop; active: boolean; visible: boolean; narrow: boolean; hero: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { center } = stopPose(stop.index);
  const isHero = stop.index === 0;
  const { size } = useThree();
  const [fit, setFit] = useState(1);

  // fade as each stop scrolls past (HTML always draws over WebGL)
  const lastOpacity = useRef(-1);
  useFrame(() => {
    const d = Math.abs(stop.index - scrollState.smoothStop);
    const o = 1 - Math.max(0, d - 0.3) * 1.7;
    const op = Math.round(Math.min(1, Math.max(0, o)) * 50) / 50;
    if (op === lastOpacity.current || !ref.current) return;
    lastOpacity.current = op;
    ref.current.style.opacity = String(op);
    ref.current.style.visibility = op === 0 ? 'hidden' : 'visible';
  });

  // drei renders Html children into their own root, so track the element with a callback ref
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
      // the camera never moves closer or further, so big stops shrink to fit the view instead
      const fov = narrow ? FOV_NARROW : FOV_WIDE;
      const vh = 2 * shaft.D * Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      const vw = vh * (size.width / size.height);
      setFit(Math.min(1, (vh * (narrow ? 0.78 : 0.84)) / h, (vw * 0.9) / w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, stop.index, isHero, narrow, size.width, size.height]);

  const textOffset: [number, number, number] = isHero ? (narrow ? [0, -2.0, 0] : [-2.1, 0, 0]) : [0, 0, 0];

  return (
    <group position={center} scale={fit}>
      {isHero && <Portrait position={narrow ? [0, 2.6, 0.2] : [3.4, 0, 0.2]} scale={narrow ? 0.78 : 1} />}
      {visible && (
        <Html
          transform
          center
          distanceFactor={DISTANCE_FACTOR}
          position={textOffset}
          pointerEvents={active ? 'auto' : 'none'}
          zIndexRange={[active ? 100 : 50, 10]}
          style={{ willChange: 'transform' }}
        >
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

export default function Scene({ stops, active, narrow, hero }: { stops: Stop[]; active: number; narrow: boolean; hero: ReactNode }) {
  shaft.H = narrow ? 13 : 10.5;
  return (
    <>
      <color attach="background" args={[BG]} />
      <fog attach="fog" args={[BG, 14, 34]} />
      <CameraRig count={stops.length} narrow={narrow} />
      <Shaft count={stops.length} narrow={narrow} />
      <FloatingRows count={stops.length} narrow={narrow} />
      <Packets count={stops.length} narrow={narrow} />
      {stops.slice(1).map((s) => {
        const section = DB_SECTIONS.find((sec) => sec.id === s.sectionId);
        const label = s.sectionStart && section ? `LEVEL ${String(section.num).padStart(2, '0')} · public.${section.table}` : null;
        return <PageBoundary key={s.key} y={-(s.index - 0.5) * shaft.H} narrow={narrow} label={Math.abs(s.index - 0.5 - active) <= 1 ? label : null} />;
      })}
      {stops.map((s) => (
        <StopContent key={s.key} stop={s} active={s.index === active} visible={Math.abs(s.index - active) <= 1} narrow={narrow} hero={s.index === 0 ? hero : null} />
      ))}
    </>
  );
}
