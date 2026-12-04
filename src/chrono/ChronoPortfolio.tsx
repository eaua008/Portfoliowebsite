import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Lenis from 'lenis';
import { ArrowDown, ArrowUpRight, Mail, Send } from 'lucide-react';
import { chrono, smoothstep } from './state';
import { about, commitHash, contact, credentials, education, experiences, hero, hours, projects, skillCategories } from './content';
import { projectCoverUrl } from './covers';
import { VerticalJapaneseText } from '../components/AbstractElements';

const ChronoScene = lazy(() => import('./ChronoScene'));

type Props = { onSwitch2D: () => void };

export default function ChronoPortfolio({ onSwitch2D }: Props) {
  const [active, setActive] = useState(0);
  const [activeProject, setActiveProject] = useState(0);
  const lenisRef = useRef<Lenis | null>(null);
  const activeRef = useRef(0);
  const projectRef = useRef(0);
  const spacerRef = useRef<HTMLDivElement>(null);
  const scenesRef = useRef<() => { id: string; y: number }[]>(() => []);

  // Smooth scrolling drives a timeline of scenes. Every section is a layer in 3D space:
  // it flies in from deep in the void, glides while you read, then swings past toward the clock.
  useEffect(() => {
    const html = document.documentElement;
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    // Paged scrolling: Lenis only animates; we turn every wheel flick, swipe or key press
    // (light or long) into exactly one step to the next resting point.
    const lenis = new Lenis({ autoRaf: true, lerp: 0.085, virtualScroll: () => false });
    lenisRef.current = lenis;

    type Sc = { el: HTMLElement; content: HTMLElement; hour: number; project: number | null; id: string; center: boolean; start: number; L: number; read: number; baseY: number; entered: boolean };
    let scenes: Sc[] = [];
    let stops: number[] = [];
    let ranges: [number, number][] = [];
    let animating = false;
    let following = -1; // stop index we are holding on to while content resizes
    let ENTER = 0;
    let HOLD = 0;
    let EXIT = 0;
    const spacer = spacerRef.current!;

    const measure = () => {
      const vh = window.innerHeight;
      chrono.mobile = window.innerWidth < 1024;
      ENTER = vh * 0.75;
      HOLD = vh * 0.25;
      EXIT = vh * 0.75;
      const OVER = vh * 0.6;
      scenes = Array.from(document.querySelectorAll<HTMLElement>('[data-scene]')).map((el) => {
        const content = el.querySelector<HTMLElement>('[data-content]')!;
        content.querySelectorAll<HTMLElement>('.reveal').forEach((r, i) => r.style.setProperty('--i', String(Math.min(i, 12))));
        return {
          el,
          content,
          hour: Number(el.dataset.hour),
          project: el.dataset.project != null ? Number(el.dataset.project) : null,
          id: el.dataset.id ?? '',
          center: el.dataset.align === 'center',
          start: 0,
          L: 0,
          read: 0,
          baseY: 0,
          entered: false,
        };
      });
      let pos = 0;
      scenes.forEach((sc, k) => {
        const h = sc.content.offsetHeight;
        sc.read = Math.max(0, h - vh);
        sc.baseY = h < vh ? (vh - h) / 2 : 0;
        const last = k === scenes.length - 1;
        sc.L = ENTER + sc.read + HOLD + (last ? 0 : EXIT);
        sc.start = k === 0 ? -ENTER : pos;
        pos = sc.start + sc.L - OVER;
      });
      // resting points: where each scene has fully arrived, plus extra stops inside tall content
      stops = [];
      ranges = [];
      scenes.forEach((sc) => {
        const a = Math.max(0, sc.start + ENTER);
        // a sliver of overflow gets no extra stop: rest where all of it is in view
        if (sc.read < vh * 0.35) {
          stops.push(a + sc.read);
          return;
        }
        // tall content (e.g. an opened project) scrolls normally between its top and bottom stop
        stops.push(a, a + sc.read);
        ranges.push([a, a + sc.read]);
      });
      if (stops.length && stops[0] < vh * 0.2) stops[0] = 0; // the page opens on the first stop
      chrono.sceneEls = scenes.map((sc) => sc.el);
      chrono.sceneHours = scenes.map((sc) => sc.hour);
      chrono.sceneProjects = scenes.map((sc) => sc.project);
      chrono.layoutVersion++;
      const lastSc = scenes[scenes.length - 1];
      spacer.style.height = `${lastSc.start + lastSc.L + vh}px`;
    };

    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const easeIn = (t: number) => t * t * t;
    const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

    const update = () => {
      const y = window.scrollY;
      chrono.velocity = lenis.velocity;
      chrono.scroll = y;
      let cur = 0;
      const ex: number[] = [];
      scenes.forEach((sc, k) => {
        const s = y - sc.start;
        const last = k === scenes.length - 1;
        const e = clamp01(s / ENTER);
        const x = last ? 0 : clamp01((s - ENTER - sc.read - HOLD) / EXIT);
        ex[k] = x;
        if (s >= ENTER * 0.5) cur = k;
        const r = Math.min(Math.max(s - ENTER, 0), sc.read);
        chrono.sceneTy[k] = sc.baseY - r;
        const ee = easeOut(e);
        const xx = easeIn(x);
        const op = Math.min(1, e * 2.2) * (1 - Math.max(0, (x - 0.45) / 0.55));
        const visible = op > 0.01;
        sc.el.style.visibility = visible ? 'visible' : 'hidden';
        sc.el.style.pointerEvents = op > 0.6 ? 'auto' : 'none';
        if (!visible) {
          if (sc.entered && e < 0.05) {
            sc.entered = false;
            sc.content.classList.remove('is-in');
          }
          return;
        }
        if (!sc.entered && e > 0.25) {
          sc.entered = true;
          sc.content.classList.add('is-in');
        }
        // drive the line-by-line slide from the scroll position (inherited by every .reveal)
        sc.content.style.setProperty('--e', ee.toFixed(3));
        sc.content.style.setProperty('--x', xx.toFixed(3));
        // The panel itself is placed in the 3D world by the scene (it pans with the camera);
        // here we only scroll long content inside it and fade it at the ends.
        const ty = sc.baseY - r;
        sc.content.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0)`;
        sc.content.style.opacity = (Math.min(1, e * 2.2) * (1 - Math.max(0, (x - 0.45) / 0.55))).toFixed(3);
      });

      // clock time follows the scenes: it turns as one scene leaves and the next arrives
      const sc = scenes[cur];
      const nx = scenes[cur + 1];
      const x = smoothstep(0, 1, ex[cur] ?? 0);
      chrono.hour = sc.hour + (nx ? (nx.hour - sc.hour) * x : 0);
      chrono.scene = cur + (nx ? x : 0);
      chrono.raw = sc.hour + clamp01((y - sc.start) / sc.L);
      let pf = 0;
      if (sc.project != null) pf = sc.project + (nx?.project != null ? (nx.project - sc.project) * x : 0);
      else if (sc.hour > 3) pf = projects.length - 1;
      chrono.project = pf;
      const act = x > 0.5 && nx ? nx.hour : sc.hour;
      if (activeRef.current !== act) {
        activeRef.current = act;
        setActive(act);
      }
      const pi = Math.round(pf);
      if (projectRef.current !== pi) {
        projectRef.current = pi;
        setActiveProject(pi);
      }
    };

    // when content grows or shrinks (e.g. "See more"), keep the reader on the same resting point
    const refresh = () => {
      const y = window.scrollY;
      let at = -1;
      stops.forEach((st, i) => {
        if (at < 0 || Math.abs(st - y) < Math.abs(stops[at] - y)) at = i;
      });
      if (following >= 0) at = following;
      measure();
      update();
      if (at >= 0 && !animating) {
        const target = stops[Math.min(at, stops.length - 1)];
        if (Math.abs(target - y) > 2) {
          following = Math.min(at, stops.length - 1);
          lenis.scrollTo(target, {
            duration: 0.6,
            force: true,
            onComplete: () => {
              following = -1;
            },
          });
        }
      }
    };
    // ---- paging input ----
    const STEP_DURATION = 1.5;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let lastWheel = 0;
    const nearest = (y: number) => {
      let best = 0;
      stops.forEach((s, i) => {
        if (Math.abs(s - y) < Math.abs(stops[best] - y)) best = i;
      });
      return best;
    };
    // normal scrolling inside tall content
    let freeTarget: number | null = null;
    const rangeAt = (y: number) => ranges.find(([a, b]) => y >= a - 2 && y <= b + 2);
    const freeScroll = (base: number, d: number, immediate = false) => {
      const r = rangeAt(base);
      if (!r) return false;
      if ((d > 0 && base >= r[1] - 1) || (d < 0 && base <= r[0] + 1)) return false; // at the edge: page on
      freeTarget = Math.min(r[1], Math.max(r[0], base + d));
      lenis.scrollTo(freeTarget, immediate ? { immediate: true, force: true } : { lerp: 0.12, force: true });
      return true;
    };
    const glide = (y: number) => {
      freeTarget = null;
      animating = true;
      lenis.scrollTo(y, {
        duration: STEP_DURATION,
        easing: ease,
        force: true,
        onComplete: () => {
          animating = false;
        },
      });
    };
    const step = (dir: 1 | -1) => {
      if (animating || following >= 0 || !stops.length) return;
      const y = window.scrollY;
      let target: number | undefined;
      if (dir > 0) target = stops.find((s) => s > y + 4);
      else target = [...stops].reverse().find((s) => s < y - 4);
      if (target != null) glide(target);
    };
    const onWheel = (ev: WheelEvent) => {
      if (ev.ctrlKey) return;
      ev.preventDefault();
      const now = performance.now();
      const gap = now - lastWheel;
      lastWheel = now;
      if (animating) return;
      let d = Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
      if (ev.deltaMode === 1) d *= 32;
      else if (ev.deltaMode === 2) d *= window.innerHeight;
      // inside tall content the wheel scrolls normally
      const y = window.scrollY;
      const base = freeTarget != null && Math.abs(freeTarget - y) < window.innerHeight ? freeTarget : y;
      if (freeScroll(base, d)) return;
      // one gesture = one step: ignore the trailing inertia of a trackpad/mouse flick
      if (gap < 180) return;
      if (Math.abs(d) < 2) return;
      step(d > 0 ? 1 : -1);
    };
    let touchY: number | null = null;
    let touchLast = 0;
    let touchFree = false;
    const onTouchStart = (ev: TouchEvent) => {
      touchY = ev.touches[0]?.clientY ?? null;
      touchLast = touchY ?? 0;
      touchFree = false;
    };
    const onTouchMove = (ev: TouchEvent) => {
      const t = ev.target as HTMLElement | null;
      if (t?.closest('input, textarea, select')) return;
      ev.preventDefault();
      const cy = ev.touches[0]?.clientY;
      if (cy == null || animating) return;
      const d = touchLast - cy;
      touchLast = cy;
      // drag through tall content like a normal page
      if (freeScroll(window.scrollY, d, true)) touchFree = true;
    };
    const onTouchEnd = (ev: TouchEvent) => {
      if (touchY == null) return;
      const dy = touchY - (ev.changedTouches[0]?.clientY ?? touchY);
      touchY = null;
      if (touchFree) return;
      if (Math.abs(dy) > 30) step(dy > 0 ? 1 : -1);
    };
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable]')) return;
      const k = ev.key;
      if (k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !ev.shiftKey)) {
        ev.preventDefault();
        step(1);
      } else if (k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && ev.shiftKey)) {
        ev.preventDefault();
        step(-1);
      } else if (k === 'Home') {
        ev.preventDefault();
        if (!animating) glide(stops[0] ?? 0);
      } else if (k === 'End') {
        ev.preventDefault();
        if (!animating) glide(stops[stops.length - 1] ?? 0);
      }
    };
    // dragging the scrollbar still works; when it stops between pages we settle on the nearest one
    let settleT = 0;
    const settle = () => {
      window.clearTimeout(settleT);
      if (animating) return;
      settleT = window.setTimeout(() => {
        if (animating || !stops.length || rangeAt(window.scrollY)) return;
        const s = stops[nearest(window.scrollY)];
        if (Math.abs(s - window.scrollY) > 2) glide(s);
      }, 220);
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKey);
    lenis.on('scroll', settle);

    scenesRef.current = () => scenes.map((s) => ({ id: s.id, y: Math.max(0, s.start + ENTER) }));
    lenis.on('scroll', update);
    window.addEventListener('resize', refresh);
    const ro = new ResizeObserver(refresh);
    document.querySelectorAll('[data-content]').forEach((c) => ro.observe(c));
    refresh();

    return () => {
      lenis.destroy();
      window.clearTimeout(settleT);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKey);
      ro.disconnect();
      window.removeEventListener('resize', refresh);
      html.style.scrollBehavior = prevBehavior;
    };
  }, []);

  const goTo = useCallback((id: string) => {
    const target = scenesRef.current().find((s) => s.id === id);
    if (!target) return;
    if (lenisRef.current) lenisRef.current.scrollTo(target.y, { duration: 1.8, force: true });
    else window.scrollTo({ top: target.y, behavior: 'smooth' });
  }, []);

  const next = hours[Math.min(active + 1, hours.length - 1)];

  return (
    <div className="chrono relative min-h-screen bg-anime-black text-slate-100">
      <Suspense fallback={null}>
        <ChronoScene />
      </Suspense>
      {/* Soft shading so text stays readable over the scene. No panels, just light falloff. */}
      <div className="chrono-shade pointer-events-none fixed inset-0 z-[1]" />
      <div className="chrono-grain pointer-events-none fixed inset-0 z-[2]" />
      {/* soft edges so moving text fades under the top bar and above the bottom HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-28 bg-gradient-to-b from-anime-black via-anime-black/80 to-transparent" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-28 bg-gradient-to-t from-anime-black via-anime-black/80 to-transparent" />

      <Hud active={active} goTo={goTo} onSwitch2D={onSwitch2D} />

      <Sections goTo={goTo} activeProject={activeProject} />
      <div ref={spacerRef} aria-hidden="true" />

      {active < hours.length - 1 && (
        <button
          onClick={() => goTo(next.id)}
          className="fixed bottom-6 left-5 md:left-1/2 z-30 md:-translate-x-1/2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-slate-400 hover:text-white transition-colors"
        >
          <span className="hidden sm:inline">Next hour</span>
          <span className="text-celestial-cyan">{next.numeral}</span>
          <span>{next.label}</span>
          <ArrowDown size={12} className="animate-bounce" />
        </button>
      )}
    </div>
  );
}

// Sections re-render only when the front project changes, never on hour changes.
const Sections = memo(function Sections({ goTo, activeProject }: { goTo: (id: string) => void; activeProject: number }) {
  return (
    <main className="relative z-10">
      <HeroHour goTo={goTo} />
      <AboutHour />
      <SkillsHour />
      <ProjectsHour active={activeProject} />
      <ExperienceHour />
      <EducationHour />
      <ContactHour />
    </main>
  );
});

// ---------------- HUD ----------------

function useClockText() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
}

function Hud({ active, goTo, onSwitch2D }: { active: number; goTo: (id: string) => void; onSwitch2D: () => void }) {
  const stamp = useClockText();
  return (
    <>
      <header className="fixed top-0 inset-x-0 z-30 flex items-center justify-between gap-4 px-5 md:px-10 h-16 bg-gradient-to-b from-anime-black via-anime-black/85 to-transparent">
        <button onClick={() => goTo('hero')} className="font-mono text-[11px] tracking-[0.35em] text-white whitespace-nowrap">
          CHRONO<span className="text-celestial-cyan">_</span>DB
        </button>
        <nav className="flex items-center gap-1 md:gap-2" aria-label="Sections">
          {hours.map((h, i) => (
            <button
              key={h.id}
              onClick={() => goTo(h.id)}
              aria-current={active === i ? 'true' : undefined}
              className={`group relative px-1.5 md:px-2 py-1 font-mono text-[10px] md:text-[11px] tracking-[0.15em] transition-colors ${
                active === i ? 'text-white' : 'text-slate-500 hover:text-slate-200'
              }`}
            >
              <span className={active === i ? 'text-celestial-cyan' : ''}>{h.numeral}</span>
              <span className={`ml-1.5 hidden xl:inline uppercase ${active === i ? '' : 'opacity-70'}`}>{h.label}</span>
              <span className={`absolute left-1/2 -bottom-0.5 h-px -translate-x-1/2 bg-celestial-cyan transition-all ${active === i ? 'w-4' : 'w-0'}`} />
            </button>
          ))}
        </nav>
        <div className="hidden md:flex items-center gap-4 font-mono text-[10px] tracking-[0.15em] text-slate-500 whitespace-nowrap">
          <span>{stamp}</span>
          <span className="text-slate-300">
            SNAPSHOT {String(active + 1).padStart(2, '0')}/{String(hours.length).padStart(2, '0')}
          </span>
        </div>
      </header>

      <div className="fixed bottom-5 right-5 z-30 flex items-center gap-3">
        <button
          onClick={onSwitch2D}
          className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500 hover:text-white transition-colors"
          title="Switch to the simple 2D page"
        >
          2D view
        </button>
        <MiniDial active={active} />
      </div>

      <div className="fixed bottom-6 left-5 md:left-10 z-30 hidden md:block font-mono text-[10px] uppercase tracking-[0.25em] text-slate-500">
        Hour <span className="text-white">{hours[active].numeral}</span> · {hours[active].label}
      </div>
    </>
  );
}

function MiniDial({ active }: { active: number }) {
  const hourTo = [1, 2, 3, 4, 5, 6, 12][active];
  const angle = (hourTo / 12) * 360;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-label={`Hour ${active + 1} of 7`} className="text-white">
      <circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" strokeOpacity="0.2" />
      {Array.from({ length: 7 }, (_, i) => {
        const a = (([1, 2, 3, 4, 5, 6, 12][i] / 12) * Math.PI * 2);
        return <circle key={i} cx={22 + Math.sin(a) * 16} cy={22 - Math.cos(a) * 16} r={i <= active ? 1.6 : 1} fill={i === active ? '#d1f7ff' : 'currentColor'} fillOpacity={i <= active ? 0.9 : 0.3} />;
      })}
      <line x1="22" y1="22" x2="22" y2="9" stroke="#d1f7ff" strokeWidth="1.2" style={{ transform: `rotate(${angle}deg)`, transformOrigin: '22px 22px', transition: 'transform 0.8s cubic-bezier(.2,.7,.2,1)' }} />
      <circle cx="22" cy="22" r="1.8" fill="currentColor" />
    </svg>
  );
}

// ---------------- shared bits ----------------

function HourLabel({ index, extra }: { index: number; extra?: string }) {
  const h = hours[index];
  return (
    <div className="reveal flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] md:text-[11px] uppercase tracking-[0.3em] text-slate-500 mb-6">
      <span className="text-celestial-cyan">Hour {h.numeral}</span>
      <span className="h-px w-8 bg-white/20" />
      <span>{h.label}</span>
      <span className="text-slate-600 normal-case tracking-[0.1em]">commit {commitHash(h.id)}</span>
      {extra && <span className="text-slate-600">{extra}</span>}
    </div>
  );
}

/** One layer of the timeline. It is fixed to the screen and moved in 3D by the scroll engine. */
function Scene({ id, hour, project, center, children, className = '' }: { id?: string; hour: number; project?: number; center?: boolean; children: ReactNode; className?: string }) {
  return (
    <section
      data-scene
      data-hour={hour}
      data-project={project}
      data-id={id}
      data-align={center ? 'center' : 'left'}
      className="chrono-scene fixed inset-0 z-10 overflow-hidden"
      style={{ visibility: 'hidden', transformOrigin: '0 0' }}
    >
      <div data-content className={`absolute inset-x-0 top-0 px-6 md:px-12 lg:px-20 py-28 ${className}`} style={{ willChange: 'transform, opacity' }}>
        {children}
      </div>
    </section>
  );
}

function Hour({ id, index, children, className = '' }: { id: string; index: number; children: ReactNode; className?: string }) {
  return (
    <Scene id={id} hour={index} className={className} center={id === 'contact'}>
      {children}
    </Scene>
  );
}

const col = 'w-full lg:max-w-[min(46vw,640px)]';


/** Glass panels and labels that float over the halftone portrait (the portrait itself is drawn in 3D). */
function PortraitOverlay() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden lg:block select-none">
      <div className="absolute top-[22%] left-[calc(77.5%+10px)] font-mono text-[15px] tracking-[0.6em] text-white/70">CODE 01</div>
      <div className="absolute top-[50%] left-[calc(77.5%-270px)] w-[230px] border border-white/15 bg-white/[0.05] p-3 shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
        <div className="mb-2 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.2em] text-slate-400">
          <span>profile_row // 01</span>
          <span className="text-celestial-cyan">● live</span>
        </div>
        <p className="font-sans text-[13px] font-bold leading-snug text-white">{hero.name}</p>
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.15em] text-slate-300">
          {hero.role} · {hero.sub}
        </p>
        <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.15em] text-slate-500">focus: {hero.focus}</p>
      </div>
      <div className="absolute top-[64%] left-[calc(77.5%+70px)] w-[170px] border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[8px] uppercase leading-relaxed tracking-[0.15em] text-slate-400">
        portrait_stage // 0xAF
        <br />
        <span className="text-slate-600">halftone · 3:4 · {commitHash('portrait')}</span>
      </div>
      <VerticalJapaneseText text="データベース構造" className="absolute top-[18%] left-[calc(77.5%+190px)] text-[34px]" opacity="opacity-[0.07]" />
    </div>
  );
}

// ---------------- I · Origin ----------------

function HeroHour({ goTo }: { goTo: (id: string) => void }) {
  return (
    <Hour id="hero" index={0}>
      <PortraitOverlay />
      <div className={col}>
        {/* on phones the 3D portrait sits above the name */}
        <div className="h-[34vh] lg:hidden" aria-hidden="true" />
        <HourLabel index={0} />
        <p className="reveal font-mono text-[11px] uppercase tracking-[0.3em] text-slate-400 mb-5">
          {hero.tag} <span className="text-slate-600 mx-2">/</span> {hero.focus}
        </p>
        <h1 className="reveal font-sans font-black uppercase tracking-tighter leading-[0.9] text-white text-[clamp(3rem,8vw,7rem)]">
          {hero.name.split(' ').map((w) => (
            <span key={w} className="block">
              {w}
            </span>
          ))}
        </h1>
        <p className="reveal mt-6 font-mono text-xs uppercase tracking-[0.25em] text-celestial-cyan">
          {hero.role} <span className="text-slate-600 mx-2">//</span> <span className="text-slate-400">{hero.sub}</span>
        </p>
        <p className="reveal mt-8 text-lg md:text-xl font-light leading-relaxed text-white border-l border-celestial-cyan/60 pl-5">{hero.pitch}</p>
        <p className="reveal mt-4 text-sm md:text-base font-light leading-relaxed text-slate-400 pl-5">{hero.detail}</p>
        <div className="reveal mt-10 flex flex-wrap gap-3">
          <button onClick={() => goTo('projects')} className="px-6 py-3 bg-white text-anime-black font-mono text-[11px] uppercase tracking-[0.2em] hover:bg-celestial-cyan transition-colors">
            View projects
          </button>
          <button onClick={() => goTo('about')} className="px-6 py-3 border border-white/20 text-slate-200 font-mono text-[11px] uppercase tracking-[0.2em] hover:border-white/60 transition-colors">
            Start at hour II
          </button>
        </div>
        <p className="reveal mt-12 max-w-md font-mono text-[11px] leading-relaxed text-slate-500">
          Scroll to turn the clock. Each hour opens one part of the record: about me, skills, projects, experience, education, and finally a way to reach me.
        </p>
      </div>
    </Hour>
  );
}

// ---------------- II · About ----------------

function AboutHour() {
  return (
    <Hour id="about" index={1}>
      <div className={col}>
        <HourLabel index={1} extra={about.location} />
        <h2 className="reveal font-sans font-black uppercase tracking-tight text-white text-4xl md:text-6xl">About me</h2>
        <div className="mt-8 space-y-5">
          {about.paragraphs.map((p, i) => (
            <p key={i} className="reveal text-[15px] md:text-base font-light leading-relaxed text-slate-300">
              {p}
            </p>
          ))}
        </div>
        <div className="mt-12 grid sm:grid-cols-2 gap-8">
          {about.highlights.map((h) => (
            <div key={h.title} className="reveal border-l border-white/15 pl-4">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-white mb-2">{h.title}</h3>
              <p className="text-sm font-light leading-relaxed text-slate-400">{h.desc}</p>
            </div>
          ))}
        </div>
        <dl className="reveal mt-12 grid grid-cols-1 sm:grid-cols-3 gap-6 font-mono text-[11px]">
          <Fact k="based_in" v={about.location} />
          <Fact k="studying" v="BS Computer Science, MMCM" />
          <Fact k="direction" v={about.direction} />
        </dl>
      </div>
    </Hour>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="border-t border-white/10 pt-3">
      <dt className="text-slate-500 tracking-[0.15em] uppercase text-[10px]">{k}</dt>
      <dd className="mt-1 text-slate-200 leading-relaxed">{v}</dd>
    </div>
  );
}

// ---------------- III · Skills ----------------

function SkillsHour() {
  return (
    <Hour id="skills" index={2}>
      <div className="w-full lg:max-w-[min(60vw,860px)]">
        <HourLabel index={2} extra="index: b-tree" />
        <h2 className="reveal font-sans font-black uppercase tracking-tight text-white text-4xl md:text-6xl">Skills index</h2>
        <p className="reveal mt-4 max-w-xl text-sm md:text-base font-light leading-relaxed text-slate-400">
          The languages, databases, frameworks and tools I work with, and what I have used each one for.
        </p>
        <div className="mt-12 grid md:grid-cols-2 gap-x-12 gap-y-12">
          {skillCategories.map((c, ci) => (
            <div key={c.title} className="reveal">
              <div className="flex items-baseline justify-between border-b border-white/15 pb-2 mb-5">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.25em] text-white">
                  <span className="text-celestial-cyan mr-2">{String(ci + 1).padStart(2, '0')}</span>
                  {c.title}
                </h3>
                <span className="text-slate-600 text-sm">{c.kana}</span>
              </div>
              <ul className="space-y-4">
                {c.skills.map((s) => (
                  <li key={s.name} className="grid grid-cols-[7.5rem_1fr] gap-3">
                    <span className="font-mono text-[12px] text-slate-100">{s.name}</span>
                    <span className="text-[13px] font-light leading-relaxed text-slate-400">{s.desc}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </Hour>
  );
}

// ---------------- IV · Projects ----------------

function ProjectsHour({ active }: { active: number }) {
  return (
    <>
    <Scene id="projects" hour={3}>
      <div className={col}>
        <HourLabel index={3} extra={`${projects.length} time capsules`} />
        <h2 className="reveal font-sans font-black uppercase tracking-tight text-white text-4xl md:text-6xl">Projects</h2>
        <p className="reveal mt-4 text-sm md:text-base font-light leading-relaxed text-slate-400">
          Each project is a capsule in orbit around the clock, newest first. Keep scrolling and the next one swings to the front.
        </p>
        <ol className="reveal mt-8 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-[0.15em]">
          {projects.map((p, i) => (
            <li key={p.id} className={i === active ? 'text-white' : 'text-slate-600'}>
              <span className={i === active ? 'text-celestial-cyan' : ''}>{String(i + 1).padStart(2, '0')}</span> {p.name}
            </li>
          ))}
        </ol>
      </div>
    </Scene>
      {projects.map((p, i) => (
        <ProjectCapsule key={p.id} index={i} />
      ))}
    </>
  );
}

function ProjectCapsule({ index }: { index: number }) {
  const p = projects[index];
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // tell the 3D scene to fade this project's floating image while its photos are shown
    chrono.openProjects[index] = open;
  }, [open, index]);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    // only the small-screen layout shows the image in the page; desktop shows it on the 3D capsule
    if (window.innerWidth < 1024) setSrc(projectCoverUrl(p, index, projects.length));
  }, [p, index]);
  return (
    <Scene hour={3} project={index}>
      <div className={col}>
        <div className="reveal flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.25em] text-slate-500">
          <span className="text-celestial-cyan">
            {String(index + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
          </span>
          <span>{p.badge}</span>
          <span className="text-slate-300">● {p.status}</span>
        </div>
        {src && (
          <img src={src} alt={`${p.name} preview`} loading="lazy" className="mt-6 w-full aspect-[16/10] object-cover border border-white/15 lg:hidden" />
        )}
        <h3 data-ring className="reveal mt-5 font-sans font-black uppercase tracking-tight text-white text-4xl md:text-5xl leading-[0.95]"><span>{p.name}</span></h3>
        <p className="reveal mt-3 font-mono text-[12px] tracking-[0.05em] text-slate-400">{p.type}</p>
        <p className="reveal mt-6 text-[15px] md:text-base font-light leading-relaxed text-slate-200">{p.desc}</p>
        <p className="reveal mt-6 font-mono text-[11px] leading-loose text-slate-500">
          <span className="text-slate-600 uppercase tracking-[0.2em] mr-2">stack</span>
          {p.tech.map((t, i) => (
            <span key={t}>
              <span className="text-slate-300">{t}</span>
              {i < p.tech.length - 1 && <span className="mx-2 text-slate-700">·</span>}
            </span>
          ))}
        </p>
        {/* "See more" opens the details right here in the page, never as a pop-up */}
        <div className="reveal mt-7">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={`more-${p.id}`}
            className="group inline-flex items-center gap-3 border border-white/20 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.25em] text-slate-200 transition-colors hover:border-celestial-cyan hover:text-white"
          >
            <span className="text-celestial-cyan">{open ? '−' : '+'}</span>
            {open ? 'See less' : 'See more'}
          </button>
        </div>
        <div
          id={`more-${p.id}`}
          className="grid transition-[grid-template-rows,opacity] duration-500 ease-out"
          style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}
          aria-hidden={!open}
        >
          <div className="overflow-hidden">
            <div className="lg:hidden">
              <ProjectGallery index={index} />
            </div>
            <div className="mt-6 border-l border-white/15 pl-4">
              <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-slate-500">The problem</span>
              <p className="mt-1 text-sm font-light leading-relaxed text-slate-400">{p.problem}</p>
            </div>
            <span className="mt-6 block font-mono text-[10px] uppercase tracking-[0.25em] text-slate-500">What it does</span>
            <ul className="mt-3 space-y-2.5">
              {p.features.map((f) => (
                <li key={f} className="flex gap-3 text-sm font-light leading-relaxed text-slate-300">
                  <span className="mt-2 h-px w-3 shrink-0 bg-celestial-cyan" />
                  {f}
                </li>
              ))}
            </ul>
            <dl className="mt-8 grid grid-cols-2 gap-6 font-mono text-[11px]">
              <Fact k="role" v={p.role} />
              <Fact k="built_for" v={p.scope} />
            </dl>
          </div>
        </div>
      </div>
      {/* desktop: the photos open on the right, taking the place of the floating project image */}
      <div
        className="pointer-events-none absolute right-[4vw] top-[30vh] hidden w-[min(40vw,600px)] transition-[opacity,transform] duration-700 ease-out lg:block"
        style={{ opacity: open ? 1 : 0, transform: open ? 'none' : 'translate3d(0, -18px, 0)' }}
        aria-hidden={!open}
      >
        <div className={open ? 'pointer-events-auto' : ''}>
          <ProjectGallery index={index} />
        </div>
      </div>
    </Scene>
  );
}

/** "See more" gallery: one wide shot and two smaller frames. Empty frames wait for a screenshot. */
function ProjectGallery({ index }: { index: number }) {
  const p = projects[index];
  const shots: ({ src: string; caption: string } | null)[] = [
    { src: projectCoverUrl(p, index, projects.length), caption: p.image ? 'Main screen' : 'Cover' },
    ...p.gallery,
  ];
  while (shots.length < 3) shots.push(null);
  return (
    <div className="mt-6 grid grid-cols-2 gap-3">
      {shots.map((sh, i) => (
        <figure
          key={i}
          className={`relative overflow-hidden border border-white/15 bg-white/[0.02] ${i === 0 ? 'col-span-2 aspect-[16/9]' : 'aspect-[4/3]'}`}
        >
          {sh ? (
            <img src={sh.src} alt={`${p.name}: ${sh.caption}`} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-slate-600">
              <span className="h-6 w-6 border border-dashed border-white/20" />
              <span>Photo {String(i + 1).padStart(2, '0')}</span>
            </div>
          )}
          {/* corner brackets */}
          <span className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 border-l border-t border-celestial-cyan/60" />
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b border-r border-celestial-cyan/60" />
          <figcaption className="absolute bottom-0 left-0 bg-anime-black/80 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.2em] text-slate-400">
            {String(i + 1).padStart(2, '0')} · {sh ? sh.caption : 'add screenshot'}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

// ---------------- V · Experience ----------------

function Timeline({ children }: { children: ReactNode }) {
  return <ol className="relative mt-12 space-y-14 border-l border-white/10 pl-8">{children}</ol>;
}

function Entry({ hash, kind, time, title, org, children }: { hash: string; kind: string; time: string; title: string; org: string; children?: ReactNode }) {
  return (
    <li className="reveal relative">
      <span className="absolute -left-[37px] top-1 h-2.5 w-2.5 rounded-full border border-celestial-cyan bg-anime-black" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
        <span className="normal-case tracking-[0.1em] text-celestial-cyan">commit {hash}</span>
        <span>{kind}</span>
        <span className="text-slate-300">{time}</span>
      </div>
      <h3 className="mt-2 font-sans text-xl md:text-2xl font-bold text-white">{title}</h3>
      <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.15em] text-slate-400">{org}</p>
      {children}
    </li>
  );
}

function ExperienceHour() {
  return (
    <Hour id="experience" index={4}>
      <div className={col}>
        <HourLabel index={4} extra="transaction log" />
        <h2 className="reveal font-sans font-black uppercase tracking-tight text-white text-4xl md:text-6xl">Experience</h2>
        <p className="reveal mt-4 text-sm md:text-base font-light leading-relaxed text-slate-400">Development work and leadership, newest commit first.</p>
        <Timeline>
          {experiences.map((e) => (
            <Entry key={e.role} hash={commitHash(e.role + e.org)} kind={e.kind} time={e.time} title={e.role} org={e.org}>
              <p className="mt-3 text-sm md:text-[15px] font-light leading-relaxed text-slate-300">{e.desc}</p>
              <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.15em] text-slate-500">{e.tags.join('  ·  ')}</p>
            </Entry>
          ))}
        </Timeline>
      </div>
    </Hour>
  );
}

// ---------------- VI · Education ----------------

function EducationHour() {
  return (
    <Hour id="education" index={5}>
      <div className={col}>
        <HourLabel index={5} extra="schema history" />
        <h2 className="reveal font-sans font-black uppercase tracking-tight text-white text-4xl md:text-6xl">Education</h2>
        <p className="reveal mt-4 text-sm md:text-base font-light leading-relaxed text-slate-400">Where I studied, what I focused on, and credentials earned.</p>
        <Timeline>
          {education.map((e) => (
            <Entry key={e.school} hash={commitHash(e.degree)} kind="education" time={e.time} title={e.degree} org={e.school}>
              <p className="mt-3 text-sm md:text-[15px] font-light leading-relaxed text-slate-300">Focus: {e.focus}</p>
              <p className="mt-3 font-mono text-[11px] leading-loose text-slate-400">
                {e.items.map((it, i) => (
                  <span key={it}>
                    {it}
                    {i < e.items.length - 1 && <span className="mx-2 text-slate-700">·</span>}
                  </span>
                ))}
              </p>
            </Entry>
          ))}
          {credentials.map((c) => (
            <Entry key={c.name} hash={commitHash(c.name)} kind="credential" time="Verified" title={c.name} org={c.issuer}>
              <p className="mt-3 text-sm md:text-[15px] font-light leading-relaxed text-slate-300">{c.desc}</p>
            </Entry>
          ))}
        </Timeline>
      </div>
    </Hour>
  );
}

// ---------------- VII · Contact ----------------

function ContactHour() {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setStatus('sending');
    try {
      const res = await fetch(contact.formEndpoint, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      setStatus(res.ok ? 'sent' : 'error');
      if (res.ok) form.reset();
    } catch {
      setStatus('error');
    }
  };
  const field = 'w-full bg-transparent border-0 border-b border-white/15 focus:border-celestial-cyan focus:outline-none py-3 text-sm text-white placeholder:text-slate-600 transition-colors';
  return (
    <Hour id="contact" index={6} className="pt-[30vh] flex flex-col items-center text-center">
      <div className="w-full max-w-2xl">
        <div className="flex justify-center">
          <HourLabel index={6} extra="XII" />
        </div>
        <h2 className="reveal font-mono font-light text-white tracking-tight text-[clamp(3rem,9vw,7rem)] leading-none">
          COMMIT<span className="text-celestial-cyan">;</span>
        </h2>
        <p className="reveal mx-auto mt-6 max-w-lg text-base font-light leading-relaxed text-slate-300">{contact.pitch}</p>
        <a href={`mailto:${contact.email}`} className="reveal mt-8 inline-flex items-center gap-2 font-mono text-sm text-white border-b border-celestial-cyan/60 pb-1 hover:text-celestial-cyan transition-colors">
          <Mail size={14} /> {contact.email}
        </a>
        <ul className="reveal mt-10 flex flex-wrap justify-center gap-x-8 gap-y-3 font-mono text-[11px] uppercase tracking-[0.2em]">
          {contact.links.map((l) => (
            <li key={l.name}>
              <a href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors">
                {l.name} <ArrowUpRight size={12} />
              </a>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} className="reveal mt-12 grid gap-4 text-left">
          <div className="grid sm:grid-cols-3 gap-4">
            <input required name="name" placeholder="Your name" className={field} />
            <input required type="email" name="email" placeholder="Your email" className={field} />
            <input required name="subject" placeholder="Subject" className={field} />
          </div>
          <textarea required name="message" rows={2} placeholder="Message" className={`${field} resize-none`} />
          <div className="flex items-center justify-between pt-2">
            <span className="font-mono text-[11px] text-slate-500">
              {status === 'sent' ? 'Committed. Thanks, I will reply soon.' : status === 'error' ? 'Could not send. Please email me instead.' : 'BEGIN; INSERT INTO messages ...'}
            </span>
            <button disabled={status === 'sending'} className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-anime-black font-mono text-[11px] uppercase tracking-[0.2em] hover:bg-celestial-cyan transition-colors disabled:opacity-50">
              {status === 'sending' ? 'Sending' : 'Send'} <Send size={12} />
            </button>
          </div>
        </form>
        <p className="mt-10 font-mono text-[10px] uppercase tracking-[0.25em] text-slate-600">© {new Date().getFullYear()} {hero.name}</p>
      </div>
    </Hour>
  );
}
