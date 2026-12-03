import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ArrowDown, Database, Github, LayoutList, Mail } from 'lucide-react';
import Navbar from '../components/Navbar';
import Scene from './Scene';
import { DB_SECTIONS } from './sections';
import { buildStops } from './stops';
import { scrollState, scrollToY, startScrollTracking, stopScrollTracking } from './scrollState';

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

/** Types the query out like a SQL console. */
function useTyped(text: string) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = window.setInterval(() => setN((v) => (v >= text.length ? v : v + 2)), 18);
    return () => window.clearInterval(id);
  }, [text]);
  return text.slice(0, n);
}

const scrollToId = (id: string) => {
  const el = document.getElementById(id);
  if (el) scrollToY(el.offsetTop);
};

const HERO_QUERY = "SELECT * FROM developers WHERE name = 'Eijkim Maulit';";

function HeroCard() {
  return (
    <div className="w-[340px] md:w-[600px] text-left">
      <div className="db-card db-hero-card">
        <div className="db-card-head">
          <span className="db-dot" />
          <span className="db-table">developers</span>
          <span className="db-meta">1 row · 0.4 ms</span>
        </div>
        <div className="db-card-body">
          <div className="font-mono text-[11px] md:text-[12px] text-slate-500 mb-5 break-words">
            <span className="text-cyan-300">sql&gt;</span> {HERO_QUERY}
          </div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-white leading-[0.95]">Eijkim Maulit</h1>
          <p className="mt-3 text-base md:text-lg text-cyan-200/90 font-medium">Software Developer · Database Administration & Security</p>
          <p className="mt-5 text-[14px] md:text-[15px] text-slate-300 leading-relaxed max-w-lg">
            Computer Science student at Mapúa MMCM building database-driven applications, with a focus on secure schema design, access control and database administration.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={() => scrollToId('about')} className="db-btn-primary">
              Explore the schema <ArrowDown size={14} />
            </button>
            <a href="https://github.com/eaua008" target="_blank" rel="noopener noreferrer" className="db-btn-ghost">
              <Github size={14} /> GitHub
            </a>
            <button type="button" onClick={() => scrollToId('contact')} className="db-btn-ghost">
              <Mail size={14} /> Contact
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DbPortfolio({ onExit }: { onExit: () => void }) {
  const narrow = useNarrow();
  const stops = useMemo(() => buildStops(narrow), [narrow]);
  const active = useActiveStop();
  const activeSection = stops[Math.min(active, stops.length - 1)]?.sectionId ?? 'hero';
  const section = DB_SECTIONS.find((s) => s.id === activeSection);
  const query = section?.query ?? HERO_QUERY;
  const typed = useTyped(query);

  useEffect(() => {
    scrollState.maxStop = stops.length - 1;
  }, [stops.length]);

  useEffect(() => {
    startScrollTracking();
    return () => stopScrollTracking();
  }, []);

  return (
    <div className="db-root relative w-full text-slate-100 selection:bg-cyan-300/20">
      {/* The 3D world. It ignores the pointer except on the cards themselves, so the page scrolls normally. */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <Canvas
          dpr={[1, 1.25]}
          camera={{ position: [0, 0, 10], fov: 46, near: 0.1, far: 120 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          style={{ pointerEvents: 'none' }}
        >
          <Suspense fallback={null}>
            <Scene stops={stops} active={active} narrow={narrow} hero={<HeroCard />} />
          </Suspense>
        </Canvas>
      </div>
      <div className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(7,11,18,0.85)_100%)]" />

      <Navbar activeSection={activeSection} />

      {/* Scroll track: one screen of scrolling per camera stop. Section anchors keep the menu working. */}
      <main className="relative z-[2] pointer-events-none" aria-label="Portfolio">
        {stops.map((s) => (
          <div key={s.key} id={s.sectionStart ? (s.sectionId ?? 'hero') : undefined} className="h-[100svh]" aria-hidden="true" />
        ))}
      </main>

      {/* Query console */}
      <div className={`db-console fixed left-3 md:left-6 bottom-4 md:bottom-6 z-[40] pointer-events-none select-none max-w-[calc(100vw-90px)] md:max-w-[560px] ${!section && narrow ? 'hidden' : ''}`}>
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 mb-1.5">
          <Database size={12} className="text-cyan-300" />
          <span>{section ? `${section.num} · ${section.label}` : 'Connected · portfolio_db'}</span>
          <span className="text-slate-600">·</span>
          <span className="text-emerald-300/80">{section ? section.result : '1 row'}</span>
        </div>
        <div className="font-mono text-[11px] md:text-[12.5px] text-slate-300 leading-relaxed">
          <span className="text-cyan-300">sql&gt;</span> {typed}
          <span className="db-caret" />
        </div>
      </div>

      {/* progress rail */}
      <div className="fixed right-3 md:right-6 top-1/2 -translate-y-1/2 z-[40] hidden sm:flex flex-col gap-2 pointer-events-none">
        {stops.map((s) => (
          <span key={s.key} className={`block w-1 rounded-full transition-all duration-300 ${s.index === active ? 'h-6 bg-cyan-300' : 'h-2 bg-white/20'}`} />
        ))}
      </div>

      <button
        type="button"
        onClick={onExit}
        className="fixed bottom-4 right-4 md:bottom-5 md:right-5 z-[60] flex items-center gap-2 p-3 md:px-4 rounded-lg border border-white/10 bg-[#0b1119]/85 backdrop-blur-md font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:text-white hover:border-cyan-300/50"
        id="exit-3d-button"
      >
        <LayoutList size={14} /> <span className="hidden md:inline">2D view</span>
      </button>
    </div>
  );
}
