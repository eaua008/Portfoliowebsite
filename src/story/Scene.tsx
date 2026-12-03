import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import portraitImg from '../assets/images/portrait.jpg';
import { scrollState } from './scrollState';
import { DISTANCE_FACTOR, PX_TO_WORLD, stopNormal, stopPose, stopSizes, type Stop } from './stops';
import { STORY_SECTIONS } from './MangaSections';

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ------------------------------------------------------------------ */
/* Camera: rests at each stop, swings left/right along a curve between   */
/* ------------------------------------------------------------------ */
function restPoint(k: number, aspect: number, fov: number, narrow: boolean) {
  const { center, yaw } = stopPose(k);
  const size = stopSizes[k] ?? { w: 10, h: 6 };
  const t = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const margin = narrow ? 1.14 : 1.18;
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
    const f = s - k;
    const e = count > 1 ? smoothstep(0, 1, f) : 0;

    const idx = [k - 1, k, k + 1, k + 2].map((i) => Math.min(Math.max(i, 0), count - 1));
    idx.forEach((i, j) => curve.points[j].copy(restPoint(i, aspect, fov, narrow)));
    const pos = curve.getPoint((1 + e) / 3);

    const a = stopPose(idx[1]);
    const b = stopPose(idx[2]);
    // swing out sideways in the middle of a move, like a dolly arc
    const swing = Math.sin(e * Math.PI);
    pos.y += swing * 1.6;
    look.copy(a.center).lerp(b.center, smoothstep(0.1, 0.9, e));

    // handheld drift + pointer parallax, weakest while reading
    const t = clock.elapsedTime;
    pos.x += Math.sin(t * 0.5) * 0.08 + scrollState.px * 0.35;
    pos.y += Math.cos(t * 0.4) * 0.06 + scrollState.py * 0.2;

    camera.position.copy(pos);
    camera.lookAt(look);
    // bank into the turn
    const turn = Math.sign(b.yaw - a.yaw || 1);
    camera.rotateZ(-turn * swing * 0.14 + scrollState.velocity * 0.03);
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Manga speed lines: screen-space streaks driven by scroll speed        */
/* ------------------------------------------------------------------ */
const speedLinesShader = {
  uniforms: { uTime: { value: 0 }, uIntensity: { value: 0.2 }, uAspect: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform float uTime, uIntensity, uAspect;
    float hash(float n) { return fract(sin(n) * 43758.5453123); }
    void main() {
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
      float r = length(p);
      float a = atan(p.y, p.x);
      float id = floor((a + 3.14159) / 6.28318 * 220.0);
      float frame = floor(uTime * 14.0);
      float rnd = hash(id * 13.7 + frame * 0.71);
      float line = step(1.0 - uIntensity * 0.9, rnd);
      float inner = mix(0.62, 0.3, clamp(uIntensity, 0.0, 1.0)) + hash(id + frame) * 0.12;
      float fade = smoothstep(inner, inner + 0.25, r);
      gl_FragColor = vec4(vec3(0.95), line * fade * clamp(uIntensity * 1.3, 0.0, 0.8));
    }
  `,
};

function SpeedLines() {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const { size } = useThree();
  useFrame(({ clock }) => {
    if (!mat.current) return;
    mat.current.uniforms.uTime.value = clock.elapsedTime;
    mat.current.uniforms.uAspect.value = size.width / size.height;
    // streak while travelling between stops, calm while reading
    const f = scrollState.smoothStop % 1;
    const travelling = Math.sin(smoothstep(0.15, 0.85, f) * Math.PI);
    const target = 0.06 + travelling * 0.45 + Math.min(Math.abs(scrollState.velocity) * 1.5, 0.4);
    const u = mat.current.uniforms.uIntensity;
    u.value += (target - u.value) * 0.12;
  });
  return (
    <mesh frustumCulled={false} renderOrder={999}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial ref={mat} args={[speedLinesShader]} transparent depthTest={false} depthWrite={false} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Portrait as a manga panel: ink threshold + halftone + glitch          */
/* ------------------------------------------------------------------ */
const mangaPortraitShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uMap;
    uniform float uTime, uGlitch;
    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(float n) { return fract(sin(n) * 43758.5453); }
    float ink(vec2 uv) {
      float l = luma(texture2D(uMap, uv).rgb);
      l = clamp((l - 0.12) * 1.45, 0.0, 1.0);
      vec2 g = mat2(0.707, -0.707, 0.707, 0.707) * (uv * vec2(90.0, 120.0));
      vec2 cell = fract(g) - 0.5;
      float dotR = sqrt(1.0 - l) * 0.62;
      float paper = 1.0 - smoothstep(dotR, dotR - 0.08, length(cell));
      paper = l < 0.22 ? 0.0 : paper;
      paper = l > 0.82 ? 1.0 : paper;
      return paper;
    }
    void main() {
      vec2 uv = vUv;
      float band = floor(uv.y * 28.0 + floor(uTime * 10.0));
      uv.x += (hash(band) - 0.5) * 0.08 * uGlitch * step(0.7, hash(band * 3.1));
      float split = 0.0015 + 0.02 * uGlitch;
      float r = ink(uv + vec2(split, 0.0));
      float g = ink(uv);
      float b = ink(uv - vec2(split, 0.0));
      vec3 paperCol = vec3(0.96, 0.96, 0.94);
      vec3 inkCol = vec3(0.02, 0.02, 0.03);
      vec3 col = mix(inkCol, paperCol, g);
      col = mix(col, vec3(0.82, 0.97, 1.0), clamp(b - g, 0.0, 1.0) * 0.9);
      col = mix(col, vec3(0.94, 0.27, 0.27), clamp(r - g, 0.0, 1.0) * 0.8);
      float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      col = mix(inkCol, col, step(0.018, edge));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function MangaPortrait({ position, scale }: { position: [number, number, number]; scale: number }) {
  const tex = useTexture(portraitImg);
  const mat = useRef<THREE.ShaderMaterial>(null);
  const group = useRef<THREE.Group>(null);
  const uniforms = useMemo(() => ({ uMap: { value: tex }, uTime: { value: 0 }, uGlitch: { value: 0 } }), [tex]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (mat.current) {
      mat.current.uniforms.uTime.value = t;
      const g = mat.current.uniforms.uGlitch;
      const pulse = Math.max(0, Math.sin(t * 0.9) - 0.96) * 12;
      g.value += (Math.min(Math.abs(scrollState.velocity) * 4 + pulse, 1) - g.value) * 0.2;
    }
    if (group.current) {
      group.current.position.y = position[1] + Math.sin(t * 0.7) * 0.08;
      group.current.rotation.y = -0.18 + Math.sin(t * 0.4) * 0.05;
    }
  });

  return (
    <group ref={group} position={position} scale={scale}>
      <mesh position={[0.18, -0.18, -0.05]}>
        <planeGeometry args={[3.1, 4.13]} />
        <meshBasicMaterial color="#d1f7ff" />
      </mesh>
      <mesh>
        <planeGeometry args={[3, 4]} />
        <shaderMaterial ref={mat} args={[{ ...mangaPortraitShader, uniforms }]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Decorative manga panels scattered around each stop                    */
/* ------------------------------------------------------------------ */
const panelShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform float uSeed, uAspect;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      vec3 paper = vec3(0.95, 0.95, 0.93);
      vec3 ink = vec3(0.03, 0.03, 0.04);
      int kind = int(mod(uSeed, 4.0));
      float v = 1.0;
      if (kind == 0) {
        vec2 g = mat2(0.707, -0.707, 0.707, 0.707) * (uv * vec2(40.0 * uAspect, 40.0));
        v = step(mix(0.05, 0.55, uv.y), length(fract(g) - 0.5));
      } else if (kind == 1) {
        v = step(0.35, fract((uv.x * uAspect + uv.y) * 26.0));
        v = mix(1.0, v, smoothstep(0.2, 0.9, uv.x));
      } else if (kind == 2) {
        vec2 c = uv - vec2(0.3 + 0.4 * hash(vec2(uSeed)), 0.5);
        float id = floor(atan(c.y, c.x) * 40.0);
        v = 1.0 - step(0.55, hash(vec2(id, uSeed))) * smoothstep(0.15, 0.6, length(c));
      } else {
        v = step(0.62 + 0.2 * hash(vec2(uSeed, 1.0)), uv.y + uv.x * 0.25);
      }
      vec3 col = mix(ink, paper, v);
      float edge = min(min(uv.x, 1.0 - uv.x) * uAspect, min(uv.y, 1.0 - uv.y));
      col = mix(ink, col, step(0.03, edge));
      col = mix(paper, col, step(0.012, edge));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const rand = (n: number) => {
  const x = Math.sin(n * 91.37) * 10000;
  return x - Math.floor(x);
};

function DecorPanels({ count }: { count: number }) {
  const panels = useMemo(() => {
    const out: { key: string; pos: THREE.Vector3; rot: THREE.Euler; w: number; h: number; seed: number }[] = [];
    for (let k = 0; k < count; k++) {
      const { center, yaw } = stopPose(k);
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const back = stopNormal(yaw).multiplyScalar(-1);
      for (let j = 0; j < 3; j++) {
        const n = k * 10 + j;
        const side = j % 2 === 0 ? -1 : 1;
        const w = 1.8 + rand(n) * 3;
        const h = 1.6 + rand(n + 3) * 3.2;
        const pos = center
          .clone()
          .addScaledVector(right, side * (7 + rand(n + 5) * 5))
          .addScaledVector(back, 3 + rand(n + 7) * 8)
          .add(new THREE.Vector3(0, (rand(n + 9) - 0.5) * 9, 0));
        const rot = new THREE.Euler((rand(n + 11) - 0.5) * 0.4, yaw - side * (0.3 + rand(n + 13) * 0.4), (rand(n + 15) - 0.5) * 0.3);
        out.push({ key: `${k}-${j}`, pos, rot, w, h, seed: Math.floor(rand(n + 17) * 100) });
      }
    }
    return out;
  }, [count]);

  return (
    <group>
      {panels.map((p) => (
        <mesh key={p.key} position={p.pos} rotation={p.rot}>
          <planeGeometry args={[p.w, p.h]} />
          <shaderMaterial args={[{ ...panelShader, uniforms: { uSeed: { value: p.seed }, uAspect: { value: p.w / p.h } } }]} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Outlined ink shards drifting along the route                          */
/* ------------------------------------------------------------------ */
const shardGeo = new THREE.TetrahedronGeometry(0.35);
const shardFill = new THREE.MeshBasicMaterial({ color: '#f2f2ee' });
const shardAccent = new THREE.MeshBasicMaterial({ color: '#d1f7ff' });
const shardOutline = new THREE.MeshBasicMaterial({ color: '#050507', side: THREE.BackSide });

function Shards({ count }: { count: number }) {
  const group = useRef<THREE.Group>(null);
  const shards = useMemo(
    () =>
      Array.from({ length: count * 5 }, (_, i) => {
        const k = Math.floor(i / 5);
        const { center } = stopPose(k);
        return {
          key: i,
          pos: [center.x + (rand(i + 1) - 0.5) * 30, center.y + (rand(i + 2) - 0.5) * 14, center.z + 10 - rand(i + 3) * 22] as [number, number, number],
          scale: 0.3 + rand(i + 4) * 0.9,
          speed: 0.2 + rand(i + 5),
          accent: rand(i + 6) > 0.85,
        };
      }),
    [count],
  );
  useFrame((_, delta) => {
    group.current?.children.forEach((c, i) => {
      const s = shards[i];
      c.rotation.x += delta * s.speed;
      c.rotation.y += delta * s.speed * 0.7;
    });
  });
  return (
    <group ref={group}>
      {shards.map((s) => (
        <group key={s.key} position={s.pos} scale={s.scale}>
          <mesh geometry={shardGeo} material={s.accent ? shardAccent : shardFill} />
          <mesh geometry={shardGeo} material={shardOutline} scale={1.18} />
        </group>
      ))}
    </group>
  );
}

function InkRings({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * 0.05;
  });
  return (
    <group ref={ref} position={position}>
      {[7, 7.4, 9.5].map((r, i) => (
        <mesh key={r}>
          <torusGeometry args={[r, i === 2 ? 0.02 : 0.06, 6, 160]} />
          <meshBasicMaterial color={i === 1 ? '#d1f7ff' : '#f2f2ee'} transparent opacity={i === 1 ? 0.5 : 0.35} />
        </mesh>
      ))}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 8.3, Math.sin(a) * 8.3, 0]} rotation={[0, 0, a]}>
            <boxGeometry args={[0.9, 0.08, 0.02]} />
            <meshBasicMaterial color="#f2f2ee" transparent opacity={0.5} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* A stop: real HTML panels placed in 3D with CSS transforms              */
/* ------------------------------------------------------------------ */
function StopContent({
  stop,
  active,
  visible,
  narrow,
  hero,
}: {
  stop: Stop;
  active: boolean;
  visible: boolean;
  narrow: boolean;
  hero: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const { center, yaw } = stopPose(stop.index);

  // fade stops in as the camera arrives and out as it leaves (HTML always draws over WebGL)
  const lastOpacity = useRef(-1);
  useFrame(() => {
    const d = stop.index - scrollState.smoothStop;
    const o = d <= 0 ? 1 + d * 1.6 : 1 - (d - 0.15) * 1.6;
    const op = Math.round(Math.min(1, Math.max(0, o)) * 50) / 50;
    if (op === lastOpacity.current) return; // only touch the DOM when it changes
    lastOpacity.current = op;
    for (const node of [ref.current, titleRef.current]) {
      if (!node) continue;
      node.style.opacity = String(op);
      node.style.visibility = op === 0 ? 'hidden' : 'visible';
    }
  });

  const section = STORY_SECTIONS.find((sec) => sec.id === stop.sectionId);
  const isHero = stop.index === 0;

  // measure the rendered panels so the camera can frame them
  // drei renders Html children into their own root, so track the element with a callback ref
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => {
    ref.current = node;
    setEl(node);
  }, []);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      let w = el.offsetWidth * PX_TO_WORLD;
      let h = el.offsetHeight * PX_TO_WORLD;
      if (isHero) {
        // the 3D portrait sits beside (desktop) or above (phone) the hero text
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

  // hero text block offset so text and portrait are framed together
  const textOffset: [number, number, number] = isHero ? (narrow ? [0, -2.0, 0] : [-2.1, 0, 0]) : [0, 0, 0];

  return (
    <group position={center} rotation={[0, yaw, 0]}>
      {isHero && <MangaPortrait position={narrow ? [0, 2.6, 0.2] : [3.4, 0, 0.2]} scale={narrow ? 0.78 : 1} />}

      {visible && section && stop.sectionStart && (
        <Html transform center distanceFactor={DISTANCE_FACTOR * 2.2} position={[0, 0, -6]} pointerEvents="none" zIndexRange={[1, 0]} style={{ willChange: 'transform' }}>
          <div ref={titleRef} className="world-title select-none" aria-hidden="true">
            <div className="world-title-ep">Episode {section.ep}</div>
            <div className="world-title-text">{section.title}</div>
            <div className="world-title-kana">{section.kana}</div>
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
        <div
          ref={attach}
          className={`world-stop w-max ${active ? 'stop-active' : ''} ${isHero ? '' : narrow ? 'flex flex-col gap-8' : 'flex items-start gap-8'}`}>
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
      <color attach="background" args={['#050507']} />
      <fog attach="fog" args={['#050507', 14, 48]} />
      <CameraRig count={stops.length} narrow={narrow} />
      <InkRings position={[0, 0, -16]} />
      <InkRings position={[last.x, last.y, last.z - 14]} />
      <DecorPanels count={stops.length} />
      <Shards count={stops.length} />
      {stops.map((s) => (
        <StopContent key={s.key} stop={s} active={s.index === active} visible={Math.abs(s.index - active) <= 1} narrow={narrow} hero={s.index === 0 ? hero : null} />
      ))}
      <SpeedLines />
    </>
  );
}
