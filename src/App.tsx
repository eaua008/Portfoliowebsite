import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Box } from 'lucide-react';
import ClassicSite from './ClassicSite';

// The 3D room is loaded on demand so the 2D view stays light.
const ImmersivePortfolio = lazy(() => import('./immersive/ImmersivePortfolio'));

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
  return '3d';
}

function LoadingScreen() {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-anime-black text-slate-400 font-mono text-[10px] uppercase tracking-[0.3em]">
      <div className="w-16 h-16 rounded-full border border-white/10 border-t-celestial-cyan animate-spin mb-6" />
      Initializing chamber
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
      <Suspense fallback={<LoadingScreen />}>
        <ImmersivePortfolio onExit={() => switchMode('2d')} />
      </Suspense>
    );
  }

  return (
    <>
      <ClassicSite />
      {webgl && (
        <button
          onClick={() => switchMode('3d')}
          className="fixed bottom-5 right-5 z-[60] flex items-center gap-2 px-4 py-3 border border-celestial-cyan/40 bg-anime-black/90 backdrop-blur-md text-celestial-cyan font-mono text-[10px] uppercase tracking-widest hover:bg-celestial-cyan hover:text-anime-black transition-colors"
          id="enter-3d-button"
        >
          <Box size={14} />
          Enter 3D room
        </button>
      )}
    </>
  );
}
