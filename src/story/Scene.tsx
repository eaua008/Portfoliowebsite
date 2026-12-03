import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import portraitImg from '../assets/images/portrait.jpg';
import { scrollState } from './scrollState';

const TRAVEL = 120; // how far the camera flies through the panel stream over the whole page

/* ------------------------------------------------------------------ */
/* Scroll-driven camera with a little handheld drift                     */
/* ------------------------------------------------------------------ */
function CameraRig() {
  const { camera, pointer, size } = useThree();
  const narrow = size.width < 768;
  useFrame(({ clock }, delta) => {
    const p = scrollState.smooth;
    const t = clock.elapsedTime;
    const targetZ = 8 - p * TRAVEL;
    const sway = Math.sin(p * Math.PI * 6) * (narrow ? 0.6 : 1.4);
    const k = 1 - Math.exp(-delta * 4);
    camera.position.x += (sway + pointer.x * 0.4 - camera.position.x) * k;
    camera.position.y += (Math.cos(t * 0.4) * 0.15 + pointer.y * 0.25 - camera.position.y) * k;
    camera.position.z += (targetZ - camera.position.z) * k;
    // bank into the turns like an anime camera
    camera.rotation.set(0, 0, Math.cos(p * Math.PI * 6) * 0.06 + scrollState.velocity * 0.04);
    const cam = camera as THREE.PerspectiveCamera;
    const fov = (narrow ? 70 : 55) + Math.min(Math.abs(scrollState.velocity) * 18, 14);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * k;
      cam.updateProjectionMatrix();
    }
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Manga speed lines: screen-space radial streaks driven by scroll speed */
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
      float slices = 220.0;
      float id = floor((a + 3.14159) / 6.28318 * slices);
      float frame = floor(uTime * 14.0);
      float rnd = hash(id * 13.7 + frame * 0.71);
      float line = step(1.0 - uIntensity * 0.9, rnd);
      float inner = mix(0.62, 0.28, clamp(uIntensity, 0.0, 1.0)) + hash(id + frame) * 0.12;
      float fade = smoothstep(inner, inner + 0.25, r);
      float alpha = line * fade * clamp(uIntensity * 1.4, 0.0, 0.85);
      gl_FragColor = vec4(vec3(0.95), alpha);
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
    const target = 0.12 + Math.min(Math.abs(scrollState.velocity) * 2.2, 0.85);
    const u = mat.current.uniforms.uIntensity;
    u.value += (target - u.value) * 0.12;
  });
  return (
    <mesh frustumCulled={false} renderOrder={999}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={mat}
        args={[speedLinesShader]}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* The portrait rendered as a manga panel: ink threshold + halftone      */
/* ------------------------------------------------------------------ */
const mangaPortraitShader = {
  uniforms: { uMap: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uGlitch: { value: 0 } },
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
      // rotated halftone grid
      vec2 g = mat2(0.707, -0.707, 0.707, 0.707) * (uv * vec2(90.0, 120.0));
      vec2 cell = fract(g) - 0.5;
      float dotR = sqrt(1.0 - l) * 0.62;
      float tone = smoothstep(dotR, dotR - 0.08, length(cell)); // 1 inside dot
      float paper = 1.0 - tone;
      // hard ink for deep shadows, clean paper for highlights
      paper = l < 0.22 ? 0.0 : paper;
      paper = l > 0.82 ? 1.0 : paper;
      return paper;
    }
    void main() {
      vec2 uv = vUv;
      // horizontal glitch slices when scrolling fast
      float band = floor(uv.y * 28.0 + floor(uTime * 10.0));
      uv.x += (hash(band) - 0.5) * 0.08 * uGlitch * step(0.7, hash(band * 3.1));
      float split = 0.0015 + 0.02 * uGlitch;
      float r = ink(uv + vec2(split, 0.0));
      float g = ink(uv);
      float b = ink(uv - vec2(split, 0.0));
      vec3 paperCol = vec3(0.96, 0.96, 0.94);
      vec3 inkCol = vec3(0.02, 0.02, 0.03);
      vec3 col = mix(inkCol, paperCol, g);
      // chromatic fringes in the accent colours
      col = mix(col, vec3(0.82, 0.97, 1.0), clamp(b - g, 0.0, 1.0) * 0.9);
      col = mix(col, vec3(0.94, 0.27, 0.27), clamp(r - g, 0.0, 1.0) * 0.8);
      // panel border
      float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      col = mix(inkCol, col, step(0.018, edge));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function MangaPortrait() {
  const tex = useTexture(portraitImg);
  const mat = useRef<THREE.ShaderMaterial>(null);
  const group = useRef<THREE.Group>(null);
  const { size } = useThree();
  const narrow = size.width < 768;
  const uniforms = useMemo(
    () => ({ uMap: { value: tex }, uTime: { value: 0 }, uGlitch: { value: 0 } }),
    [tex],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (mat.current) {
      mat.current.uniforms.uTime.value = t;
      const g = mat.current.uniforms.uGlitch;
      const pulse = Math.max(0, Math.sin(t * 0.9) - 0.96) * 12; // occasional idle glitch
      g.value += (Math.min(Math.abs(scrollState.velocity) * 4 + pulse, 1) - g.value) * 0.2;
    }
    if (group.current) {
      group.current.position.y = (narrow ? 2.1 : 0) + Math.sin(t * 0.7) * 0.08;
      group.current.rotation.y = (narrow ? 0 : -0.28) + Math.sin(t * 0.4) * 0.05;
    }
  });

  return (
    <group ref={group} position={[narrow ? 0 : 2.3, 0, 0]} scale={narrow ? 0.78 : 1}>
      {/* drop shadow panel offset, manga style */}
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
/* Stream of floating manga panels the camera flies through             */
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
        // gradient screentone
        vec2 g = mat2(0.707, -0.707, 0.707, 0.707) * (uv * vec2(40.0 * uAspect, 40.0));
        float r = mix(0.05, 0.55, uv.y);
        v = step(r, length(fract(g) - 0.5));
      } else if (kind == 1) {
        // diagonal hatching
        v = step(0.35, fract((uv.x * uAspect + uv.y) * 26.0));
        v = mix(1.0, v, smoothstep(0.2, 0.9, uv.x));
      } else if (kind == 2) {
        // focus lines toward a point
        vec2 c = uv - vec2(0.3 + 0.4 * hash(vec2(uSeed)), 0.5);
        float a = atan(c.y, c.x);
        float id = floor(a * 40.0);
        v = 1.0 - step(0.55, hash(vec2(id, uSeed))) * smoothstep(0.15, 0.6, length(c));
      } else {
        // solid ink with a cut of paper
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

function PanelStream() {
  const panels = useMemo(() => {
    const rand = (i: number) => {
      const x = Math.sin(i * 91.37) * 10000;
      return x - Math.floor(x);
    };
    return Array.from({ length: 34 }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const w = 1.6 + rand(i) * 2.6;
      const h = 1.4 + rand(i + 7) * 2.8;
      return {
        key: i,
        position: [side * (2.8 + rand(i + 3) * 3.6), (rand(i + 5) - 0.5) * 5, -14 - i * 3.2] as [number, number, number],
        rotation: [(rand(i + 9) - 0.5) * 0.4, -side * (0.25 + rand(i + 11) * 0.4), (rand(i + 13) - 0.5) * 0.3] as [
          number,
          number,
          number,
        ],
        w,
        h,
        seed: Math.floor(rand(i + 17) * 100),
      };
    });
  }, []);

  return (
    <group>
      {panels.map((p) => (
        <mesh key={p.key} position={p.position} rotation={p.rotation}>
          <planeGeometry args={[p.w, p.h]} />
          <shaderMaterial
            args={[{ ...panelShader, uniforms: { uSeed: { value: p.seed }, uAspect: { value: p.w / p.h } } }]}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Cel-shaded ink shards with a back-face outline                        */
/* ------------------------------------------------------------------ */
const shardGeo = new THREE.TetrahedronGeometry(0.35);
const shardFill = new THREE.MeshBasicMaterial({ color: '#f2f2ee' });
const shardAccent = new THREE.MeshBasicMaterial({ color: '#d1f7ff' });
const shardOutline = new THREE.MeshBasicMaterial({ color: '#050507', side: THREE.BackSide });

function Shards() {
  const group = useRef<THREE.Group>(null);
  const shards = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => {
        const r = (n: number) => {
          const x = Math.sin((i + 1) * n * 12.9898) * 43758.5453;
          return x - Math.floor(x);
        };
        return {
          key: i,
          pos: [(r(1) - 0.5) * 16, (r(2) - 0.5) * 9, 4 - r(3) * (TRAVEL + 10)] as [number, number, number],
          scale: 0.3 + r(4) * 0.9,
          speed: 0.2 + r(5),
          accent: r(6) > 0.85,
        };
      }),
    [],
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

/* ------------------------------------------------------------------ */
/* Giant ink sun / clock ring that hangs at the far end                  */
/* ------------------------------------------------------------------ */
function InkRings() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * 0.05;
  });
  return (
    <group ref={ref} position={[0, 0, -18]}>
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

export default function Scene() {
  return (
    <>
      <color attach="background" args={['#050507']} />
      <fog attach="fog" args={['#050507', 8, 34]} />
      <CameraRig />
      <MangaPortrait />
      <InkRings />
      <PanelStream />
      <Shards />
      <SpeedLines />
    </>
  );
}
