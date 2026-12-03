import { useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Edges, Grid, Html, Sparkles, useCursor, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import portraitImg from '../assets/images/portrait.jpg';
import { SECTIONS, monolithPlacement, type RoomSection } from './sections';

const CYAN = new THREE.Color('#d1f7ff');

interface RoomProps {
  activeId: string | null;
  onSelect: (id: string) => void;
  panelOpen: boolean;
}

/* ------------------------------------------------------------------ */
/* Camera: intro descent, mouse parallax, fly-to-monolith on select     */
/* ------------------------------------------------------------------ */
function CameraRig({ activeId, panelOpen }: { activeId: string | null; panelOpen: boolean }) {
  const { camera, size, pointer } = useThree();
  const lookAt = useRef(new THREE.Vector3(0, 6, 0));
  const portrait = size.width < size.height;

  useFrame((_, delta) => {
    const idx = SECTIONS.findIndex((s) => s.id === activeId);
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    // Narrow screens get a wider lens so the whole arc fits.
    const cam = camera as THREE.PerspectiveCamera;
    const fov = portrait ? 70 : 50;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    if (idx >= 0) {
      const { x, z, angle } = monolithPlacement(idx);
      const h = SECTIONS[idx].height;
      const toCentre = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
      const right = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      // On wide screens the panel covers the right side, so keep the monolith on the left.
      const shift = panelOpen && !portrait ? 2.4 : 0;
      targetPos
        .set(x, h * 0.55 + 0.6, z)
        .addScaledVector(toCentre, portrait ? 8 : 7.5)
        .addScaledVector(right, shift);
      targetLook.set(x, h * 0.5, z).addScaledVector(right, shift);
    } else {
      const dist = portrait ? 16.5 : 11;
      targetPos.set(pointer.x * 1.4, (portrait ? 3.2 : 2.4) + pointer.y * 0.6, dist);
      targetLook.set(pointer.x * 0.6, portrait ? 3.4 : 2.8, -2);
    }

    const k = 1 - Math.exp(-delta * 2.2);
    camera.position.lerp(targetPos, k);
    lookAt.current.lerp(targetLook, k);
    camera.lookAt(lookAt.current);
  });

  return null;
}

/* ------------------------------------------------------------------ */
/* Giant astronomical clock standing behind everything                  */
/* ------------------------------------------------------------------ */
function CelestialClock() {
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const hand = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (outer.current) outer.current.rotation.z += delta * 0.04;
    if (inner.current) inner.current.rotation.z -= delta * 0.09;
    if (hand.current) hand.current.rotation.z -= delta * 0.25;
  });

  const ticks = useMemo(() => Array.from({ length: 60 }, (_, i) => i), []);

  return (
    <group position={[0, 6.5, -11]}>
      <group ref={outer}>
        <mesh>
          <torusGeometry args={[8, 0.05, 8, 160]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.35} />
        </mesh>
        <mesh>
          <torusGeometry args={[7.4, 0.015, 6, 160]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.18} />
        </mesh>
        {ticks.map((i) => {
          const a = (i / 60) * Math.PI * 2;
          const major = i % 5 === 0;
          return (
            <mesh key={i} position={[Math.cos(a) * 7.7, Math.sin(a) * 7.7, 0]} rotation={[0, 0, a]}>
              <boxGeometry args={[major ? 0.45 : 0.18, major ? 0.06 : 0.025, 0.02]} />
              <meshBasicMaterial color={major ? CYAN : '#ffffff'} transparent opacity={major ? 0.7 : 0.25} />
            </mesh>
          );
        })}
      </group>

      <group ref={inner}>
        <mesh>
          <torusGeometry args={[5.2, 0.03, 6, 120]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.22} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 4]}>
            <boxGeometry args={[10.4, 0.012, 0.01]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.08} />
          </mesh>
        ))}
        <mesh position={[5.2, 0, 0]}>
          <sphereGeometry args={[0.14, 16, 16]} />
          <meshBasicMaterial color={CYAN} />
        </mesh>
      </group>

      <mesh>
        <torusGeometry args={[2.6, 0.02, 6, 96]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.3} />
      </mesh>
      <mesh ref={hand}>
        <boxGeometry args={[0.04, 5, 0.01]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Swaying chains hanging from the darkness above                        */
/* ------------------------------------------------------------------ */
const linkGeometry = new THREE.TorusGeometry(0.11, 0.028, 8, 20);
linkGeometry.scale(1, 1.6, 1);
const linkMaterial = new THREE.MeshStandardMaterial({ color: '#9aa3b2', metalness: 0.9, roughness: 0.35 });

function Chain({ position, links, phase }: { position: [number, number, number]; links: number; phase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime * 0.5 + phase;
    ref.current.rotation.z = Math.sin(t) * 0.035;
    ref.current.rotation.x = Math.cos(t * 0.8) * 0.025;
  });
  return (
    <group ref={ref} position={position}>
      {Array.from({ length: links }, (_, i) => (
        <mesh
          key={i}
          geometry={linkGeometry}
          material={linkMaterial}
          position={[0, -i * 0.3, 0]}
          rotation={[0, i % 2 === 0 ? 0 : Math.PI / 2, 0]}
        />
      ))}
      <mesh position={[0, -links * 0.3 - 0.25, 0]} material={linkMaterial}>
        <octahedronGeometry args={[0.22]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Monoliths: one per portfolio section                                  */
/* ------------------------------------------------------------------ */
function Monolith({
  section,
  index,
  active,
  dimmed,
  onSelect,
}: {
  section: RoomSection;
  index: number;
  active: boolean;
  dimmed: boolean;
  onSelect: (id: string) => void;
}) {
  const { x, z, angle } = monolithPlacement(index);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  const group = useRef<THREE.Group>(null);
  const strip = useRef<THREE.MeshBasicMaterial>(null);
  const body = useRef<THREE.MeshStandardMaterial>(null);
  const h = section.height;

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    if (group.current) {
      const lift = hovered || active ? 0.35 : 0;
      const bob = Math.sin(t * 0.8 + index) * 0.08;
      group.current.position.y = THREE.MathUtils.damp(group.current.position.y, lift + bob, 4, delta);
    }
    if (strip.current) {
      const target = hovered || active ? 1 : 0.35 + Math.sin(t * 2 + index) * 0.1;
      strip.current.opacity = THREE.MathUtils.damp(strip.current.opacity, dimmed ? 0.1 : target, 6, delta);
    }
    if (body.current) {
      const glow = hovered && !active ? 0.15 : active ? 0.03 : 0;
      body.current.emissiveIntensity = THREE.MathUtils.damp(body.current.emissiveIntensity, glow, 6, delta);
    }
  });

  return (
    <group position={[x, 0, z]} rotation={[0, -angle, 0]}>
      <group ref={group}>
        <mesh
          position={[0, h / 2, 0]}
          castShadow
          onClick={(e) => {
            e.stopPropagation();
            onSelect(section.id);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <boxGeometry args={[1.1, h, 0.55]} />
          <meshStandardMaterial
            ref={body}
            color="#0c0d12"
            metalness={0.6}
            roughness={0.35}
            emissive={CYAN}
            emissiveIntensity={0}
          />
          <Edges color={hovered || active ? '#d1f7ff' : '#ffffff'} threshold={15} />
        </mesh>
        {/* glowing indicator strip on the front face */}
        <mesh position={[0, h * 0.55, 0.281]}>
          <planeGeometry args={[0.05, h * 0.6]} />
          <meshBasicMaterial ref={strip} color={CYAN} transparent opacity={0.35} />
        </mesh>
        <mesh position={[0, h - 0.25, 0.281]}>
          <planeGeometry args={[0.7, 0.012]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.4} />
        </mesh>

        <Html position={[0, h + 0.7, 0]} center distanceFactor={9} zIndexRange={[20, 0]}>
          <button
            type="button"
            onClick={() => onSelect(section.id)}
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            className={`select-none whitespace-nowrap font-mono uppercase tracking-[0.25em] text-center transition-all duration-300 ${
              active ? 'opacity-0 pointer-events-none' : dimmed ? 'opacity-20' : 'opacity-100'
            }`}
          >
            <span className={`block text-[22px] ${hovered || active ? 'text-celestial-cyan' : 'text-slate-500'}`}>
              {section.num}
            </span>
            <span className={`block text-[30px] font-bold ${hovered || active ? 'text-white' : 'text-slate-300'}`}>
              {section.label}
            </span>
            <span className="block text-[18px] text-slate-600 tracking-[0.6em] mt-1">{section.kanji}</span>
          </button>
        </Html>
      </group>

      {/* base plinth ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[0.9, 0.94, 48]} />
        <meshBasicMaterial color={hovered || active ? CYAN : '#ffffff'} transparent opacity={hovered || active ? 0.8 : 0.15} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Floating portrait at the heart of the chamber                         */
/* ------------------------------------------------------------------ */
function PortraitShrine() {
  const tex = useTexture(portraitImg);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ref = useRef<THREE.Group>(null);
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    if (ref.current) {
      ref.current.position.y = Math.sin(t * 0.6) * 0.12;
      ref.current.rotation.y = Math.sin(t * 0.3) * 0.12;
    }
    if (ringA.current) ringA.current.rotation.z += delta * 0.3;
    if (ringB.current) ringB.current.rotation.z -= delta * 0.5;
  });

  const w = 1.8;
  const h = w * (4 / 3);
  return (
    <group position={[0, 6.4, -3.6]}>
      <group ref={ref} position={[0, 0, 0]}>
        <mesh>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[w + 0.12, h + 0.12]} />
          <meshBasicMaterial color="#0c0d12" />
          <Edges color="#d1f7ff" />
        </mesh>
      </group>
      <mesh ref={ringA} position={[0, 0, -0.4]}>
        <ringGeometry args={[2.05, 2.08, 96, 1, 0, Math.PI * 1.6]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={ringB} position={[0, 0, -0.5]}>
        <ringGeometry args={[2.4, 2.41, 96, 1, 0, Math.PI * 1.2]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.25} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The chamber                                                           */
/* ------------------------------------------------------------------ */
export default function Room({ activeId, onSelect, panelOpen }: RoomProps) {
  const chains = useMemo(
    () => [
      { position: [-8.5, 13, -6] as [number, number, number], links: 30, phase: 0 },
      { position: [-4.2, 13, -8] as [number, number, number], links: 22, phase: 1.3 },
      { position: [4.6, 13, -8.5] as [number, number, number], links: 26, phase: 2.1 },
      { position: [8.8, 13, -5.5] as [number, number, number], links: 34, phase: 0.7 },
      { position: [-11, 13, -1] as [number, number, number], links: 24, phase: 1.9 },
      { position: [11, 13, -1.5] as [number, number, number], links: 20, phase: 2.6 },
    ],
    [],
  );

  return (
    <>
      <color attach="background" args={['#050507']} />
      <fog attach="fog" args={['#050507', 10, 30]} />

      <ambientLight intensity={0.35} />
      <spotLight position={[0, 14, 4]} angle={0.6} penumbra={0.8} intensity={120} color="#ffffff" castShadow />
      <pointLight position={[0, 3, -1]} intensity={14} distance={12} color="#d1f7ff" />
      <directionalLight position={[-6, 8, 6]} intensity={0.6} />

      <CameraRig activeId={activeId} panelOpen={panelOpen} />
      <CelestialClock />
      <PortraitShrine />

      {chains.map((c, i) => (
        <Chain key={i} {...c} />
      ))}

      {SECTIONS.map((s, i) => (
        <Monolith
          key={s.id}
          section={s}
          index={i}
          active={activeId === s.id}
          dimmed={activeId !== null && activeId !== s.id}
          onSelect={onSelect}
        />
      ))}

      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[30, 64]} />
        <meshStandardMaterial color="#07080c" metalness={0.4} roughness={0.8} />
      </mesh>
      <Grid
        position={[0, 0.005, 0]}
        args={[60, 60]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#1a1d26"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#2a3140"
        fadeDistance={28}
        fadeStrength={1.5}
        infiniteGrid
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 1]}>
        <ringGeometry args={[6.15, 6.2, 128]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.12} />
      </mesh>

      <Sparkles count={120} scale={[22, 12, 18]} position={[0, 5, -2]} size={2.2} speed={0.25} opacity={0.5} color="#d1f7ff" />
    </>
  );
}
