import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ArrowLeft, ArrowRight, Github, LayoutList, Mail, MousePointerClick, X } from 'lucide-react';
import Room from './Room';
import { SECTIONS } from './sections';

interface Props {
  onExit: () => void;
}

export default function ImmersivePortfolio({ onExit }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [introDone, setIntroDone] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const activeIndex = SECTIONS.findIndex((s) => s.id === activeId);
  const active = activeIndex >= 0 ? SECTIONS[activeIndex] : null;

  const open = useCallback((id: string) => {
    setActiveId(id);
    setIntroDone(true);
  }, []);
  const close = useCallback(() => setActiveId(null), []);
  const step = useCallback(
    (dir: 1 | -1) => {
      const base = activeIndex < 0 ? 0 : activeIndex;
      const next = (base + dir + SECTIONS.length) % SECTIONS.length;
      setActiveId(SECTIONS[next].id);
    },
    [activeIndex],
  );

  // Keyboard: Esc closes, arrows move between monoliths.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, step]);

  // Reset panel scroll on section change.
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [activeId]);

  // Hash deep links: #projects opens that monolith.
  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace('#', '');
      if (SECTIONS.some((s) => s.id === id)) open(id);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [open]);

  useEffect(() => {
    const t = setTimeout(() => setIntroDone(true), 6000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  const ActiveComponent = active?.Component;

  return (
    <div className="fixed inset-0 bg-anime-black text-slate-100 overflow-hidden" id="immersive-root">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [0, 9, 22], fov: 50, near: 0.1, far: 80 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={close}
        className="!absolute inset-0"
      >
        <Suspense fallback={null}>
          <Room activeId={activeId} onSelect={open} panelOpen={!!active} />
        </Suspense>
      </Canvas>

      {/* Vignette over the scene */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(5,5,7,0.85)_100%)]" />

      {/* Top HUD */}
      <header
        className={`absolute top-0 inset-x-0 z-20 flex items-start justify-between gap-4 p-4 md:p-8 transition-opacity duration-500 ${
          active ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <button type="button" onClick={close} className="text-left select-none group">
          <p className="font-mono text-[9px] md:text-[10px] uppercase tracking-[0.3em] text-slate-500 mb-2 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-celestial-cyan" />
            Software Developer // CS Student
          </p>
          <h1 className="font-sans text-2xl md:text-5xl font-black tracking-tighter uppercase leading-none text-white">
            Eijkim Maulit
          </h1>
          <p className="hidden md:block mt-3 max-w-sm text-xs text-slate-400 font-light leading-relaxed">
            Database-driven applications and software systems, with a focus on database administration and security.
          </p>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="https://github.com/eaua008"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            className="hidden sm:flex p-3 border border-white/10 bg-anime-black/60 backdrop-blur-md text-slate-300 hover:text-white hover:border-white/40 transition-colors"
          >
            <Github size={14} />
          </a>
          <button
            type="button"
            onClick={() => open('contact')}
            aria-label="Contact"
            className="hidden sm:flex p-3 border border-white/10 bg-anime-black/60 backdrop-blur-md text-slate-300 hover:text-white hover:border-white/40 transition-colors"
          >
            <Mail size={14} />
          </button>
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-2 px-3 md:px-4 py-3 border border-white/10 bg-anime-black/60 backdrop-blur-md font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:text-white hover:border-white/40 transition-colors"
            id="exit-3d-button"
          >
            <LayoutList size={14} />
            2D view
          </button>
        </div>
      </header>

      {/* Hint */}
      <div
        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-24 md:bottom-28 z-10 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-400 transition-opacity duration-1000 ${
          introDone || active ? 'opacity-0' : 'opacity-100 animate-pulse'
        }`}
      >
        <MousePointerClick size={14} className="text-celestial-cyan" />
        Select a monolith to enter
      </div>

      {/* Bottom section rail */}
      <nav
        aria-label="Sections"
        className={`absolute bottom-0 inset-x-0 z-20 p-3 md:p-6 transition-opacity duration-500 ${
          active ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <ul className="flex md:justify-center gap-1 overflow-x-auto no-scrollbar">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => open(s.id)}
                className={`flex items-baseline gap-2 px-3 py-2.5 border font-mono text-[10px] uppercase tracking-widest whitespace-nowrap transition-colors ${
                  activeId === s.id
                    ? 'border-celestial-cyan/60 text-white bg-celestial-cyan/10'
                    : 'border-white/5 text-slate-400 bg-anime-black/60 hover:text-white hover:border-white/30'
                } backdrop-blur-md`}
              >
                <span className={activeId === s.id ? 'text-celestial-cyan' : 'text-slate-600'}>{s.num}</span>
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Section panel */}
      <aside
        aria-hidden={!active}
        aria-label={active ? `${active.label} section` : undefined}
        className={`absolute top-0 right-0 bottom-0 z-30 w-full md:w-[62vw] lg:w-[56vw] max-w-[980px] flex flex-col bg-anime-black/95 md:bg-anime-black/90 backdrop-blur-xl border-l border-white/10 shadow-[-30px_0_80px_rgba(0,0,0,0.6)] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          active ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-4 md:px-6 py-3 border-b border-white/10 font-mono text-[10px] uppercase tracking-widest">
          <div className="flex items-center gap-3 text-slate-400 min-w-0">
            <span className="text-celestial-cyan">{active?.num}</span>
            <span className="text-white truncate">{active?.label}</span>
            <span className="hidden sm:inline text-slate-600 tracking-[0.5em]">{active?.kanji}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous section"
              className="p-2.5 border border-white/10 text-slate-400 hover:text-white hover:border-white/30"
            >
              <ArrowLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next section"
              className="p-2.5 border border-white/10 text-slate-400 hover:text-white hover:border-white/30"
            >
              <ArrowRight size={14} />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Back to the room"
              className="ml-2 flex items-center gap-2 px-3 py-2.5 border border-white/10 text-slate-300 hover:text-white hover:border-white/30"
            >
              <X size={14} />
              <span className="hidden sm:inline">Room</span>
            </button>
          </div>
        </div>
        <div ref={panelRef} className="immersive-panel flex-1 overflow-y-auto overscroll-contain">
          {ActiveComponent && <ActiveComponent />}
        </div>
      </aside>
    </div>
  );
}
