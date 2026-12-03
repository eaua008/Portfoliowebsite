import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Grid, Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import portraitImg from '../assets/images/portrait.jpg';
import { scrollState } from './scrollState';
import { DISTANCE_FACTOR, PX_TO_WORLD, stopNormal, stopPose, stopSizes, type Stop } from './stops';
import { DB_SECTIONS } from './sections';

const ACCENT = new THREE.Color('#67e8f9');
const BG = '#070b12';

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const rand = (n: number) => {
  const x = Math.sin(n * 91.37) * 10000;
  return x - Math.floor(x);
};

/* ------------------------------------------------------------------ */
/* Camera: rests facing each table, glides along the graph between them  */
/* ------------------------------------------------------------------ */
function restPoint(k: number, aspect: number, fov: number, narrow: boolean) {
  const { center, yaw } = stopPose(k);
  const size = stopSizes[k] ?? { w: 10, h: 6 };
  const t = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const margin = narrow ? 1.14 : 1.2;
  const d = Math.max(size.h / (2 * t), size.w / (2 * t * aspect)) * margin + 0.2;
  return center.clone().addScaledVector(stopNormal(yaw), Math.max(d, 4));
}

function CameraRig({ count, narrow }: { count: number; narrow: boolean }) {
  const { camera, size } = useThree();
  const curve = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const cam = camera as THREE.PerspectiveCamera;
    const fov = narrow ? 58 : 46;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const aspect = size.width / size.height;
    const s = Math.min(Math.max(scrollState.smoothStop, 0), count - 1);
    const k = Math.min(Math.floor(s), Math.max(count - 2, 0));
    const e = count > 1 ? smoothstep(0, 1, s - k) : 0;

    const idx = [k - 1, k, k + 1, k + 2].map((i) => Math.min(Math.max(i, 0), count - 1));
    idx.forEach((i, j) => curve.points[j].copy(restPoint(i, aspect, fov, narrow)));
    const pos = curve.getPoint((1 + e) / 3);

    const a = stopPose(idx[1]);
    const b = stopPose(idx[2]);
    const swing = Math.sin(e * Math.PI);
    pos.y += swing * 0.9; // rise slightly over the graph while moving
    look.copy(a.center).lerp(b.center, smoothstep(0.1, 0.9, e));

    const t = clock.elapsedTime;
    pos.x += Math.sin(t * 0.4) * 0.05 + scrollState.px * 0.25;
    pos.y += Math.cos(t * 0.35) * 0.04 + scrollState.py * 0.15;

    camera.position.copy(pos);
    camera.lookAt(look);
    const turn = Math.sign(b.yaw - a.yaw || 1);
    camera.rotateZ(-turn * swing * 0.05);
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Relationship edges between tables, with data packets flowing          */
/* ------------------------------------------------------------------ */
function buildEdge(from: number, to: number, lift: number) {
  const a = stopPose(from);
  const b = stopPose(to);
  const back = (yaw: number) => stopNormal(yaw).multiplyScalar(-4.5);
  const p0 = a.center.clone().add(back(a.yaw)).add(new THREE.Vector3(0, -2.4, 0));
  const p3 = b.center.clone().add(back(b.yaw)).add(new THREE.Vector3(0, -2.4, 0));
  const mid = p0.clone().lerp(p3, 0.5).add(new THREE.Vector3(0, lift, -2));
  return new THREE.CatmullRomCurve3([p0, p0.clone().lerp(mid, 0.5), mid, mid.clone().lerp(p3, 0.5), p3]);
}

function Edges({ count }: { count: number }) {
  const edges = useMemo(() => {
    const list: { curve: THREE.CatmullRomCurve3; strong: boolean }[] = [];
    for (let k = 0; k < count - 1; k++) list.push({ curve: buildEdge(k, k + 1, -1.5), strong: true });
    // a few foreign-key style links that skip ahead
    for (let k = 0; k < count - 2; k += 2) list.push({ curve: buildEdge(k, k + 2, -4.5 - rand(k) * 2), strong: false });
    return list;
  }, [count]);

  const packets = useRef<THREE.Group>(null);
  const packetData = useMemo(
    () => edges.flatMap((e, i) => Array.from({ length: e.strong ? 3 : 1 }, (_, j) => ({ edge: i, offset: j / 3 + rand(i * 7 + j) * 0.2, speed: 0.06 + rand(i + j) * 0.05 }))),
    [edges],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    packets.current?.children.forEach((m, i) => {
      const p = packetData[i];
      const u = (t * p.speed + p.offset) % 1;
      m.position.copy(edges[p.edge].curve.getPoint(u));
    });
  });

  return (
    <group>
      {edges.map((e, i) => (
        <mesh key={i}>
          <tubeGeometry args={[e.curve, 64, e.strong ? 0.025 : 0.012, 6, false]} />
          <meshBasicMaterial color={e.strong ? '#2b5d70' : '#1b3442'} transparent opacity={e.strong ? 0.9 : 0.7} />
        </mesh>
      ))}
      <group ref={packets}>
        {packetData.map((_, i) => (
          <mesh key={i}>
            <boxGeometry args={[0.14, 0.14, 0.14]} />
            <meshBasicMaterial color={ACCENT} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Ghost schema tables floating around the route (instanced rows)        */
/* ------------------------------------------------------------------ */
function SchemaGhosts({ count }: { count: number }) {
  const ghosts = useMemo(() => {
    const out: { pos: THREE.Vector3; yaw: number; rows: number; w: number }[] = [];
    for (let k = 0; k < count; k++) {
      const { center, yaw } = stopPose(k);
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const back = stopNormal(yaw).multiplyScalar(-1);
      for (let j = 0; j < 3; j++) {
        const n = k * 10 + j;
        const side = j % 2 === 0 ? -1 : 1;
        out.push({
          pos: center
            .clone()
            .addScaledVector(right, side * (8 + rand(n + 1) * 6))
            .addScaledVector(back, 4 + rand(n + 2) * 10)
            .add(new THREE.Vector3(0, (rand(n + 3) - 0.5) * 8, 0)),
          yaw: yaw - side * 0.35,
          rows: 4 + Math.floor(rand(n + 4) * 5),
          w: 2.2 + rand(n + 5) * 1.6,
        });
      }
    }
    return out;
  }, [count]);

  const header = useRef<THREE.InstancedMesh>(null);
  const rows = useRef<THREE.InstancedMesh>(null);
  const totalRows = ghosts.reduce((n, g) => n + g.rows, 0);

  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    let r = 0;
    ghosts.forEach((g, i) => {
      q.setFromEuler(new THREE.Euler(0, g.yaw, 0));
      s.set(g.w, 0.32, 0.04);
      m.compose(g.pos, q, s);
      header.current?.setMatrixAt(i, m);
      for (let j = 0; j < g.rows; j++) {
        const offset = new THREE.Vector3(0, -0.42 - j * 0.3, 0).applyQuaternion(q);
        s.set(g.w * (0.75 + rand(i * 13 + j) * 0.25), 0.16, 0.02);
        m.compose(g.pos.clone().add(offset), q, s);
        rows.current?.setMatrixAt(r++, m);
      }
    });
    if (header.current) header.current.instanceMatrix.needsUpdate = true;
    if (rows.current) rows.current.instanceMatrix.needsUpdate = true;
  }, [ghosts]);

  return (
    <group>
      <instancedMesh ref={header} args={[undefined, undefined, ghosts.length]}>
        <boxGeometry />
        <meshBasicMaterial color="#235a70" transparent opacity={0.9} />
      </instancedMesh>
      <instancedMesh ref={rows} args={[undefined, undefined, totalRows]}>
        <boxGeometry />
        <meshBasicMaterial color="#1a3040" transparent opacity={0.9} />
      </instancedMesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Hero: database cylinder + portrait                                    */
/* ------------------------------------------------------------------ */
function DatabaseCore({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.15;
  });
  const discs = [-1.6, 0, 1.6];
  return (
    <group ref={ref} position={position}>
      {discs.map((y, i) => (
        <group key={i} position={[0, y, 0]}>
          <mesh>
            <cylinderGeometry args={[3.2, 3.2, 1.1, 64, 1, true]} />
            <meshBasicMaterial color="#0d1a24" transparent opacity={0.55} side={THREE.DoubleSide} />
          </mesh>
          {[0.55, -0.55].map((yy) => (
            <mesh key={yy} position={[0, yy, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[3.2, 0.018, 6, 128]} />
              <meshBasicMaterial color={ACCENT} transparent opacity={0.45} />
            </mesh>
          ))}
        </group>
      ))}
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 3.21, 0, Math.sin(a) * 3.21]}>
            <boxGeometry args={[0.012, 4.3, 0.012]} />
            <meshBasicMaterial color="#2b5d70" transparent opacity={0.5} />
          </mesh>
        );
      })}
    </group>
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
/* A stop: real HTML cards placed in 3D with CSS transforms               */
/* ------------------------------------------------------------------ */
function StopContent({ stop, active, visible, narrow, hero }: { stop: Stop; active: boolean; visible: boolean; narrow: boolean; hero: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const { center, yaw } = stopPose(stop.index);
  const section = DB_SECTIONS.find((sec) => sec.id === stop.sectionId);
  const isHero = stop.index === 0;

  // fade stops in as the camera arrives and out as it leaves (HTML always draws over WebGL)
  const lastOpacity = useRef(-1);
  useFrame(() => {
    const d = stop.index - scrollState.smoothStop;
    const o = d <= 0 ? 1 + d * 1.6 : 1 - (d - 0.15) * 1.6;
    const op = Math.round(Math.min(1, Math.max(0, o)) * 50) / 50;
    if (op === lastOpacity.current) return;
    lastOpacity.current = op;
    for (const node of [ref.current, titleRef.current]) {
      if (!node) continue;
      node.style.opacity = String(op);
      node.style.visibility = op === 0 ? 'hidden' : 'visible';
    }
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
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, stop.index, isHero, narrow]);

  const textOffset: [number, number, number] = isHero ? (narrow ? [0, -2.0, 0] : [-2.1, 0, 0]) : [0, 0, 0];

  return (
    <group position={center} rotation={[0, yaw, 0]}>
      {isHero && <Portrait position={narrow ? [0, 2.6, 0.2] : [3.4, 0, 0.2]} scale={narrow ? 0.78 : 1} />}

      {visible && section && stop.sectionStart && (
        <Html transform center distanceFactor={DISTANCE_FACTOR * 2} position={[0, 0, -6]} pointerEvents="none" zIndexRange={[1, 0]} style={{ willChange: 'transform' }}>
          <div ref={titleRef} className="db-world-title select-none" aria-hidden="true">
            <div className="db-world-title-schema">public.</div>
            <div className="db-world-title-text">{section.table}</div>
          </div>
        </Html>
      )}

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
  const last = stopPose(stops.length - 1).center;
  return (
    <>
      <color attach="background" args={[BG]} />
      <fog attach="fog" args={[BG, 16, 52]} />
      <CameraRig count={stops.length} narrow={narrow} />
      <DatabaseCore position={[1.5, 0, -12]} />
      <DatabaseCore position={[last.x, last.y, last.z - 14]} />
      <Edges count={stops.length} />
      <SchemaGhosts count={stops.length} />
      <Grid
        position={[0, -7, -100]}
        args={[300, 300]}
        cellSize={2}
        cellThickness={0.6}
        cellColor="#0f1d29"
        sectionSize={10}
        sectionThickness={1}
        sectionColor="#16324a"
        fadeDistance={60}
        fadeStrength={1.2}
        followCamera
        infiniteGrid
      />
      {stops.map((s) => (
        <StopContent key={s.key} stop={s} active={s.index === active} visible={Math.abs(s.index - active) <= 1} narrow={narrow} hero={s.index === 0 ? hero : null} />
      ))}
    </>
  );
}
