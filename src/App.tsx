import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import ClassicSite from './ClassicSite';

// The 3D clock world loads on demand so the 2D page stays light.
const ChronoPortfolio = lazy(() => import('./chrono/ChronoPortfolio'));

type ViewMode = '3d' | '2d';
const STORAGE_KEY = 'portfolio-view-mode';

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function initialMode(): ViewMode {
  if (!supportsWebGL()) return '2d';
  const param = new URLSearchParams(window.location.search).get('view');
  if (param === '2d' || param === '3d') return param;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === '2d' || saved === '3d') return saved;
  } catch {
    /* storage unavailable */
  }
  // people who ask for less motion get the 2D page unless they choose 3D
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return '2d';
  return '3d';
}

function Loading() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-anime-black font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">
      <div className="mb-6 h-14 w-14 animate-spin rounded-full border border-white/10 border-t-celestial-cyan" />
      Restoring snapshot
    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState<ViewMode>(initialMode);
  const webgl = supportsWebGL();

  const switchMode = useCallback((next: ViewMode) => {
    setMode(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.view = mode;
  }, [mode]);

  if (mode === '3d') {
    return (
      <Suspense fallback={<Loading />}>
        <ChronoPortfolio onSwitch2D={() => switchMode('2d')} />
      </Suspense>
    );
  }

  return (
    <>
      <ClassicSite />
      {webgl && (
        <button
          onClick={() => switchMode('3d')}
          className="fixed bottom-5 right-5 z-50 border border-white/15 bg-anime-black/80 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-300 backdrop-blur hover:border-white/40 hover:text-white"
        >
          3D view
        </button>
      )}
    </>
  );
}
