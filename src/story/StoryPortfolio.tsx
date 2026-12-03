import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ArrowDown, Github, LayoutList, Mail } from 'lucide-react';
import Navbar from '../components/Navbar';
import Scene from './Scene';
import { STORY_SECTIONS } from './MangaSections';
import { buildStops } from './stops';
import { scrollState, startScrollTracking, stopScrollTracking } from './scrollState';

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return narrow;
}

/** Which stop the camera is at, updated only when it changes. */
function useActiveStop() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    let raf = 0;
    let current = -1;
    const loop = () => {
      const next = Math.round(scrollState.smoothStop);
      if (next !== current) {
        current = next;
        setActive(next);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return active;
}

const scrollToId = (id: string) => {
  const el = document.getElementById(id);
  if (el) window.scrollTo({ top: el.offsetTop, behavior: 'smooth' });
};

function HeroCard() {
  return (
    <div className="hero-intro w-[340px] md:w-[600px] text-left">
      <div className="font-mono text-[11px] uppercase tracking-[0.4em] text-celestial-cyan mb-5 flex items-center gap-3">
        <span className="w-1.5 h-1.5 bg-celestial-cyan rounded-full animate-pulse" />
        Season 01 // Pilot
      </div>
      <h1 className="glitch font-sans font-black uppercase leading-[0.85] tracking-tighter text-white text-6xl md:text-8xl" data-text="Eijkim Maulit">
        Eijkim Maulit
      </h1>
      <div className="font-sans font-black text-xl md:text-3xl tracking-[0.35em] text-white/70 mt-3">エイジキム・マウリット</div>
      <p className="mt-6 text-sm md:text-base text-slate-300 font-light leading-relaxed max-w-md border-l-2 border-white pl-4 bg-anime-black/70 py-2">
        Software developer and CS student building database-driven systems, with a focus on database administration and security.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => scrollToId('about')}
          className="manga-btn px-6 py-3.5 bg-white text-anime-black font-sans text-xs font-black uppercase tracking-widest flex items-center gap-2"
        >
          Start episode 01 <ArrowDown size={14} />
        </button>
        <a
          href="https://github.com/eaua008"
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-3.5 border border-white/20 bg-anime-black/70 text-slate-200 hover:border-white text-xs font-semibold uppercase tracking-widest flex items-center gap-2"
        >
          <Github size={14} /> GitHub
        </a>
        <button
          type="button"
          onClick={() => scrollToId('contact')}
          className="px-5 py-3.5 border border-dashed border-white/20 bg-anime-black/70 text-slate-300 hover:text-white text-xs font-semibold uppercase tracking-widest flex items-center gap-2"
        >
          <Mail size={14} /> Contact
        </button>
      </div>
    </div>
  );
}

export default function StoryPortfolio({ onExit }: { onExit: () => void }) {
  const narrow = useNarrow();
  const stops = useMemo(() => buildStops(narrow), [narrow]);
  const active = useActiveStop();
  const activeSection = stops[Math.min(active, stops.length - 1)]?.sectionId ?? 'hero';
  const section = STORY_SECTIONS.find((s) => s.id === activeSection);

  useEffect(() => {
    scrollState.maxStop = stops.length - 1;
  }, [stops.length]);

  useEffect(() => {
    startScrollTracking();
    return () => stopScrollTracking();
  }, []);

  return (
    <div className="story-root relative w-full text-slate-100 selection:bg-white/20">
      {/* The 3D world. It ignores the pointer except on the panels themselves, so the page scrolls normally. */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 10], fov: 46, near: 0.1, far: 90 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          style={{ pointerEvents: 'none' }}
        >
          <Suspense fallback={null}>
            <Scene stops={stops} active={active} narrow={narrow} hero={<HeroCard />} />
          </Suspense>
        </Canvas>
      </div>
      <div className="manga-grain pointer-events-none fixed inset-0 z-[1]" />
      <div className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(5,5,7,0.75)_100%)]" />

      <Navbar activeSection={activeSection} />

      {/* Scroll track: one screen of scrolling per camera stop. Section anchors keep the menu working. */}
      <main className="relative z-[2] pointer-events-none" aria-label="Portfolio">
        {stops.map((s) => (
          <div key={s.key} id={s.sectionStart ? (s.sectionId ?? 'hero') : undefined} className="h-[100svh]" aria-hidden="true" />
        ))}
      </main>

      {/* Episode HUD */}
      {section && (
        <div key={section.id} className="episode-hud fixed left-4 md:left-8 bottom-5 z-[40] pointer-events-none select-none">
          <div className="font-mono text-[10px] uppercase tracking-[0.4em] text-celestial-cyan">Episode {section.ep}</div>
          <div className="glitch font-black uppercase tracking-tighter text-2xl md:text-4xl text-white leading-none" data-text={section.title}>
            {section.title}
          </div>
        </div>
      )}

      {/* progress rail */}
      <div className="fixed right-3 md:right-6 top-1/2 -translate-y-1/2 z-[40] hidden sm:flex flex-col gap-2 pointer-events-none">
        {stops.map((s) => (
          <span key={s.key} className={`block w-1 transition-all duration-300 ${s.index === active ? 'h-6 bg-celestial-cyan' : 'h-2 bg-white/25'}`} />
        ))}
      </div>

      <button
        type="button"
        onClick={onExit}
        className="fixed bottom-5 right-5 z-[60] flex items-center gap-2 p-3 md:px-4 border border-white/15 bg-anime-black/80 backdrop-blur-md font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:text-white hover:border-white/50"
        id="exit-3d-button"
      >
        <LayoutList size={14} /> <span className="hidden md:inline">2D view</span>
      </button>
    </div>
  );
}
