import { Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Canvas } from '@react-three/fiber';
import { ArrowDown, Github, LayoutList, Mail } from 'lucide-react';
import Navbar from '../components/Navbar';
import About from '../components/About';
import Skills from '../components/Skills';
import Projects from '../components/Projects';
import Experience from '../components/Experience';
import Education from '../components/Education';
import Contact from '../components/Contact';
import Footer from '../components/Footer';
import Scene from './Scene';
import { startScrollTracking, stopScrollTracking } from './scrollState';

interface Chapter {
  id: string;
  ep: string;
  title: string;
  kana: string;
  line: string;
  sfx: string;
  Component: ComponentType;
}

const CHAPTERS: Chapter[] = [
  { id: 'about', ep: '01', title: 'Origin', kana: 'オリジン', line: 'A student from Davao who fell for databases.', sfx: 'ドン', Component: About },
  { id: 'skills', ep: '02', title: 'Arsenal', kana: 'アーセナル', line: 'Java, C#, .NET MAUI, JavaFX, SQL. Every tool sharpened.', sfx: 'ゴゴゴ', Component: Skills },
  { id: 'projects', ep: '03', title: 'Battles', kana: 'バトル', line: 'Systems built, shipped and defended.', sfx: 'ドドド', Component: Projects },
  { id: 'experience', ep: '04', title: 'Training Arc', kana: 'トレーニング', line: 'Where the real levelling up happened.', sfx: 'バン', Component: Experience },
  { id: 'education', ep: '05', title: 'Academy', kana: 'アカデミー', line: 'Computer Science at Mapúa MMCM.', sfx: 'キラ', Component: Education },
  { id: 'contact', ep: '06', title: 'Next Episode', kana: 'つづく', line: 'To be continued... with you?', sfx: 'ザッ', Component: Contact },
];

/** Adds `is-visible` when the element scrolls into view, to trigger CSS reveals. */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, visible };
}

function ChapterCard({ chapter }: { chapter: Chapter }) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`chapter-card relative h-[120vh] flex items-center justify-center px-6 select-none bg-[radial-gradient(ellipse_70%_45%_at_30%_50%,rgba(5,5,7,0.85),transparent)] ${visible ? 'is-visible' : ''}`}
      aria-hidden="true"
    >
      <div className="relative w-full max-w-6xl">
        <div className="chapter-ep font-mono text-[11px] md:text-xs uppercase tracking-[0.5em] text-celestial-cyan mb-4 flex items-center gap-4">
          <span className="h-px w-10 bg-celestial-cyan" />
          Episode {chapter.ep}
        </div>
        <h2 className="chapter-title glitch font-sans font-black uppercase leading-[0.85] tracking-tighter text-[18vw] md:text-[12vw]" data-text={chapter.title}>
          {chapter.title}
        </h2>
        <div className="chapter-kana font-sans font-black text-2xl md:text-4xl text-white/80 tracking-[0.4em] mt-2">{chapter.kana}</div>
        <p className="chapter-line mt-6 max-w-md text-sm md:text-base text-slate-300 font-light border-l-2 border-celestial-cyan pl-4 bg-anime-black/90 py-2">
          {chapter.line}
        </p>
        <div className="chapter-sfx absolute right-0 md:right-6 -top-10 md:-top-20 font-black text-6xl md:text-[9rem] text-white [writing-mode:vertical-rl]">
          {chapter.sfx}
        </div>
      </div>
    </div>
  );
}

function StoryHero({ onExit }: { onExit: () => void }) {
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  return (
    <section id="hero" className="relative min-h-[100svh] flex items-end md:items-center pt-24 pb-16 md:pb-0 px-6 md:px-12 lg:px-24">
      <div className="hero-intro relative max-w-xl">
        <div className="font-mono text-[10px] md:text-[11px] uppercase tracking-[0.4em] text-celestial-cyan mb-5 flex items-center gap-3">
          <span className="w-1.5 h-1.5 bg-celestial-cyan rounded-full animate-pulse" />
          Season 01 // Pilot
        </div>
        <h1
          className="glitch font-sans font-black uppercase leading-[0.85] tracking-tighter text-white text-6xl sm:text-7xl md:text-8xl lg:text-9xl"
          data-text="Eijkim Maulit"
        >
          Eijkim Maulit
        </h1>
        <div className="font-sans font-black text-xl md:text-3xl tracking-[0.35em] text-white/70 mt-3">エイジキム・マウリット</div>
        <p className="mt-6 text-sm md:text-base text-slate-300 font-light leading-relaxed max-w-md border-l-2 border-white pl-4 bg-anime-black/60 py-2">
          Software developer and CS student building database-driven systems, with a focus on database administration and security.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => go('about')}
            className="manga-btn px-6 py-3.5 bg-white text-anime-black font-sans text-xs font-black uppercase tracking-widest flex items-center gap-2"
          >
            Start episode 01 <ArrowDown size={14} />
          </button>
          <a
            href="https://github.com/eaua008"
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-3.5 border border-white/20 bg-anime-black/60 text-slate-200 hover:border-white text-xs font-semibold uppercase tracking-widest flex items-center gap-2"
          >
            <Github size={14} /> GitHub
          </a>
          <button
            type="button"
            onClick={() => go('contact')}
            className="px-5 py-3.5 border border-dashed border-white/20 bg-anime-black/60 text-slate-300 hover:text-white text-xs font-semibold uppercase tracking-widest flex items-center gap-2"
          >
            <Mail size={14} /> Contact
          </button>
        </div>
      </div>

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 hidden md:flex flex-col items-center gap-2 font-mono text-[9px] uppercase tracking-[0.4em] text-slate-500">
        Scroll
        <span className="w-px h-10 bg-gradient-to-b from-white to-transparent animate-pulse" />
      </div>

      <button
        type="button"
        onClick={onExit}
        className="fixed bottom-5 right-5 z-[60] flex items-center gap-2 p-3 md:px-4 border border-white/15 bg-anime-black/80 backdrop-blur-md font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:text-white hover:border-white/50"
        id="exit-3d-button"
      >
        <LayoutList size={14} /> <span className="hidden md:inline">2D view</span>
      </button>
    </section>
  );
}

export default function StoryPortfolio({ onExit }: { onExit: () => void }) {
  const [active, setActive] = useState('hero');

  useEffect(() => {
    startScrollTracking();
    return () => stopScrollTracking();
  }, []);

  // keep the existing navbar's active state behaviour
  useEffect(() => {
    const ids = ['hero', ...CHAPTERS.map((c) => c.id)];
    const onScroll = () => {
      const y = window.scrollY + 250;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && y >= el.offsetTop && y < el.offsetTop + el.offsetHeight) {
          setActive(id);
          break;
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="story-root relative w-full text-slate-100 selection:bg-white/20">
      <div className="fixed inset-0 z-0">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 8], fov: 55, near: 0.1, far: 60 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <Suspense fallback={null}>
            <Scene />
          </Suspense>
        </Canvas>
        <div className="manga-grain pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(5,5,7,0.8)_100%)]" />
      </div>

      <Navbar activeSection={active} />

      <main className="relative z-10">
        <StoryHero onExit={onExit} />
        {CHAPTERS.map((c) => (
          <div key={c.id}>
            <ChapterCard chapter={c} />
            <div className="story-section relative shadow-[0_-40px_80px_rgba(0,0,0,0.6)]">
              <c.Component />
            </div>
          </div>
        ))}
        <div className="h-[60vh] flex items-center justify-center font-black text-5xl md:text-8xl tracking-tighter uppercase text-white/90 select-none">
          <span className="glitch" data-text="To be continued">
            To be continued
          </span>
        </div>
      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
