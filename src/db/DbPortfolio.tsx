import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  ArrowDown,
  BookOpen,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  FolderGit2,
  Github,
  LayoutList,
  List,
  Mail,
  Table2,
  User,
  X,
} from 'lucide-react';
import Scene from './ChronoScene';
import { DB_SECTIONS } from './sections';
import { buildStops, type Stop } from './stops';
import { scrollState, scrollToY, startScrollTracking, stopScrollTracking } from './scrollState';

const ICONS: Record<string, typeof User> = {
  hero: Database,
  about: User,
  skills: Code2,
  projects: FolderGit2,
  experience: Briefcase,
  education: BookOpen,
  contact: Mail,
};

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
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

const goToStop = (i: number) => scrollToY(i * window.innerHeight);

const HERO_QUERY = "SELECT * FROM developers WHERE name = 'Eijkim Maulit';";

/** Groups stops by section for the explorer menu. */
function useOutline(stops: Stop[]) {
  return useMemo(() => {
    const out: { id: string; num: string; label: string; table: string; first: number; stops: number[] }[] = [
      { id: 'hero', num: '00', label: 'Overview', table: 'developers', first: 0, stops: [0] },
    ];
    for (const sec of DB_SECTIONS) {
      const idx = stops.filter((s) => s.sectionId === sec.id).map((s) => s.index);
      if (idx.length) out.push({ id: sec.id, num: sec.num, label: sec.label, table: sec.table, first: idx[0], stops: idx });
    }
    return out;
  }, [stops]);
}

function HeroCard({ wide }: { wide: boolean }) {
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
            <span className="text-violet-300">sql&gt;</span> {HERO_QUERY}
          </div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-white leading-[0.95]">Eijkim Maulit</h1>
          <p className="mt-3 text-base md:text-lg text-violet-200/90 font-medium">Software Developer · Database Administration & Security</p>
          <p className="mt-5 text-[14px] md:text-[15px] text-slate-300 leading-relaxed max-w-lg">
            Computer Science student at Mapúa MMCM building database-driven applications, with a focus on secure schema design, access control and database administration.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={() => goToStop(1)} className="db-btn-primary">
              Start exploring <ArrowDown size={14} />
            </button>
            <a href="https://github.com/eaua008" target="_blank" rel="noopener noreferrer" className="db-btn-ghost">
              <Github size={14} /> GitHub
            </a>
          </div>
          <p className="mt-6 font-mono text-[11px] text-slate-500">{wide ? 'Scroll to move the clock forward, or pick a section on the left.' : 'Swipe up, or use the arrows below.'}</p>
        </div>
      </div>
    </div>
  );
}

export default function DbPortfolio({ onExit }: { onExit: () => void }) {
  const narrow = useMedia('(max-width: 767px)');
  const wide = useMedia('(min-width: 1024px)');
  const stops = useMemo(() => buildStops(narrow), [narrow]);
  const outline = useOutline(stops);
  const active = Math.min(useActiveStop(), stops.length - 1);
  const activeSectionId = stops[active]?.sectionId ?? 'hero';
  const section = DB_SECTIONS.find((s) => s.id === activeSectionId);
  const typed = useTyped(section?.query ?? HERO_QUERY);
  const [menuOpen, setMenuOpen] = useState(false);

  const step = useCallback((dir: 1 | -1) => goToStop(Math.min(stops.length - 1, Math.max(0, active + dir))), [active, stops.length]);

  useEffect(() => {
    scrollState.maxStop = stops.length - 1;
  }, [stops.length]);

  useEffect(() => {
    startScrollTracking();
    return () => stopScrollTracking();
  }, []);

  // keyboard navigation between stops
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        step(1);
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'Home') goToStop(0);
      else if (e.key === 'End') goToStop(stops.length - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, stops.length]);

  const current = outline.find((o) => o.id === activeSectionId) ?? outline[0];
  const CurrentIcon = ICONS[current.id] ?? Table2;

  const explorerList = (onPick?: () => void) => (
    <nav aria-label="Sections" className="space-y-0.5">
      {outline.map((o) => {
        const Icon = ICONS[o.id] ?? Table2;
        const isActive = o.id === activeSectionId;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => {
              goToStop(o.first);
              onPick?.();
            }}
            aria-current={isActive ? 'true' : undefined}
            className={`db-nav-item ${isActive ? 'is-active' : ''}`}
          >
            <Icon size={15} className={isActive ? 'text-violet-300' : 'text-slate-500'} />
            <span className="flex-1 text-left">
              <span className="block text-[13px] font-medium">{o.label}</span>
              <span className="block font-mono text-[10.5px] text-slate-500">{o.table}</span>
            </span>
            {o.stops.length > 1 && (
              <span className="flex gap-1">
                {o.stops.map((i) => (
                  <span key={i} className={`w-1.5 h-1.5 rounded-full ${i === active ? 'bg-violet-300' : 'bg-white/15'}`} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="db-root relative w-full text-slate-100 selection:bg-violet-300/20">
      {/* The 3D world. It ignores the pointer except on the cards themselves, so the page scrolls normally. */}
      <div className="fixed inset-0 lg:left-[272px] z-0 pointer-events-none">
        <Canvas
          dpr={[1, 1.25]}
          camera={{ position: [0, 0, 10], fov: 46, near: 0.1, far: 120 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          style={{ pointerEvents: 'none' }}
        >
          <Suspense fallback={null}>
            <Scene stops={stops} active={active} narrow={narrow} hero={<HeroCard wide={wide} />} />
          </Suspense>
        </Canvas>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(7,11,18,0.85)_100%)]" />
      </div>

      {/* Scroll track: one screen of scrolling per camera stop. Section anchors keep #links working. */}
      <main className="relative z-[2] pointer-events-none" aria-label="Portfolio">
        {stops.map((s) => (
          <div key={s.key} id={s.sectionStart ? (s.sectionId ?? 'hero') : undefined} className="h-[100svh]" aria-hidden="true" />
        ))}
      </main>

      {/* Desktop: schema explorer sidebar */}
      {wide && (
        <aside className="db-explorer fixed inset-y-0 left-0 z-[40] w-[272px] flex flex-col">
          <div className="px-5 pt-6 pb-5 border-b border-white/[0.06]">
            <button type="button" onClick={() => goToStop(0)} className="flex items-center gap-3 text-left">
              <span className="w-9 h-9 rounded-lg bg-violet-300/10 border border-violet-300/30 flex items-center justify-center text-violet-200">
                <Database size={17} />
              </span>
              <span>
                <span className="block text-[14px] font-semibold text-white">Eijkim Maulit</span>
                <span className="block font-mono text-[11px] text-slate-500">portfolio_db</span>
              </span>
            </button>
          </div>
          <div className="px-3 py-4 flex-1 overflow-y-auto">
            <div className="px-2 mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-600">Tables</div>
            {explorerList()}
          </div>
          <div className="px-4 pb-4 space-y-3">
            <div className="db-console">
              <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 mb-1">
                <span>query</span>
                <span className="text-emerald-300/80">{section ? section.result : '1 row'}</span>
              </div>
              <div className="font-mono text-[11px] text-slate-300 leading-relaxed min-h-[34px]">
                <span className="text-violet-300">sql&gt;</span> {typed}
                <span className="db-caret" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => step(-1)} disabled={active === 0} className="db-icon-btn" aria-label="Previous">
                <ChevronLeft size={16} />
              </button>
              <div className="flex-1 text-center font-mono text-[11px] text-slate-500">
                {active + 1} / {stops.length}
              </div>
              <button type="button" onClick={() => step(1)} disabled={active === stops.length - 1} className="db-icon-btn" aria-label="Next">
                <ChevronRight size={16} />
              </button>
            </div>
            <button type="button" onClick={onExit} className="db-btn-ghost w-full justify-center !py-2 !text-[12px]" id="exit-3d-button">
              <LayoutList size={14} /> Switch to 2D view
            </button>
          </div>
        </aside>
      )}

      {/* Phones and tablets: top bar + bottom controls + menu sheet */}
      {!wide && (
        <>
          <header className="fixed top-0 inset-x-0 z-[40] flex items-center justify-between px-4 py-3 bg-gradient-to-b from-[#070917] to-transparent">
            <button type="button" onClick={() => goToStop(0)} className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-violet-300/10 border border-violet-300/30 flex items-center justify-center text-violet-200">
                <Database size={15} />
              </span>
              <span className="text-[14px] font-semibold text-white">Eijkim Maulit</span>
            </button>
            <button type="button" onClick={() => setMenuOpen(true)} className="db-icon-btn" aria-label="Open sections menu">
              <List size={17} />
            </button>
          </header>

          <div className="fixed bottom-3 inset-x-3 z-[40] db-bottom-bar flex items-center gap-2 p-2">
            <button type="button" onClick={() => step(-1)} disabled={active === 0} className="db-icon-btn" aria-label="Previous">
              <ChevronLeft size={18} />
            </button>
            <button type="button" onClick={() => setMenuOpen(true)} className="flex-1 flex items-center justify-center gap-2 min-w-0">
              <CurrentIcon size={14} className="text-violet-300 shrink-0" />
              <span className="text-[13px] font-medium text-white truncate">{current.label}</span>
              <span className="font-mono text-[11px] text-slate-500 shrink-0">
                {active + 1}/{stops.length}
              </span>
            </button>
            <button type="button" onClick={() => step(1)} disabled={active === stops.length - 1} className="db-icon-btn" aria-label="Next">
              <ChevronRight size={18} />
            </button>
          </div>

          {menuOpen && (
            <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-end" onClick={() => setMenuOpen(false)}>
              <div className="db-sheet w-full p-4 pb-6" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-3 px-1">
                  <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-500">Tables</span>
                  <button type="button" onClick={() => setMenuOpen(false)} className="db-icon-btn" aria-label="Close menu">
                    <X size={16} />
                  </button>
                </div>
                {explorerList(() => setMenuOpen(false))}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onExit();
                  }}
                  className="db-btn-ghost w-full justify-center mt-4"
                  id="exit-3d-button"
                >
                  <LayoutList size={14} /> Switch to 2D view
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
