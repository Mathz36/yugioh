import React, { useEffect, useState } from 'react';
import {
  applyProportionalRootVars,
  computeViewportProportions,
  ViewportProportionMetrics,
} from '../utils/responsiveLayout';
import {
  MillenniumEyeIcon,
  RotatePhoneIcon,
  ExpandIcon,
} from './icons/HudIcons';

interface OrientationGuardProps {
  languagePt?: boolean;
}

/**
 * Global viewport synchronizer & mobile portrait-to-landscape guard.
 * - Updates root CSS proportional scale variables (`--ui-scale`, `--ui-scale-pct`) on resize/orientation change.
 * - Displays an animated SVG rotate-device prompt when a mobile screen is held vertically.
 */
export const OrientationGuard: React.FC<OrientationGuardProps> = ({ languagePt = true }) => {
  const [metrics, setMetrics] = useState<ViewportProportionMetrics>(() => {
    if (typeof window === 'undefined') {
      return computeViewportProportions(1280, 720);
    }
    return computeViewportProportions(window.innerWidth, window.innerHeight);
  });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const sync = () => {
      const next = applyProportionalRootVars(window.innerWidth, window.innerHeight);
      setMetrics(next);
      if (!next.shouldPromptLandscape) {
        setDismissed(false);
      }
    };

    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', sync);
    }

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      if (vv) {
        vv.removeEventListener('resize', sync);
      }
    };
  }, []);

  const handleRequestLandscapeFullscreen = async () => {
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen();
      } else if (docEl.webkitRequestFullscreen) {
        await docEl.webkitRequestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Some mobile browsers (e.g. iOS Safari) disallow programmatic orientation lock
    }
  };

  if (!metrics.shouldPromptLandscape || dismissed) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={languagePt ? 'Gire o dispositivo para a horizontal' : 'Rotate device to landscape'}
      data-testid="orientation-landscape-guard"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0c0a09]/98 backdrop-blur-md p-[5%] text-stone-100 select-none font-sans"
    >
      <div className="w-[92%] max-w-sm rounded-2xl border-2 border-amber-700/80 bg-[#141210]/95 p-[7%] shadow-[0_12px_45px_rgba(0,0,0,0.95)] flex flex-col items-center text-center gap-4">
        <div className="flex items-center gap-2 text-amber-400">
          <MillenniumEyeIcon className="w-8 h-6 drop-shadow-[0_2px_10px_rgba(245,158,11,0.5)]" />
        </div>

        <div className="w-20 h-20 rounded-2xl bg-[#1c1917] border border-amber-700/60 flex items-center justify-center text-amber-300 shadow-inner anim-rotate-hint">
          <RotatePhoneIcon className="w-12 h-12" />
        </div>

        <div className="space-y-1.5">
          <span className="inline-block px-2.5 py-0.5 rounded bg-amber-950/90 border border-amber-700/60 text-[10px] font-mono font-black tracking-widest text-amber-300 uppercase">
            {languagePt ? 'MODO HORIZONTAL RECOMENDADO' : 'LANDSCAPE MODE REQUIRED'}
          </span>
          <h2 className="text-lg font-black font-serif tracking-wider text-amber-200 uppercase">
            {languagePt ? 'Gire o Celular' : 'Rotate Your Device'}
          </h2>
          <p className="text-xs text-stone-300 leading-relaxed">
            {languagePt
              ? 'A Arena 3D do Reino dos Duelistas foi calibrada em proporção horizontal (paisagem) para melhor visualização das cartas, zonas e efeitos.'
              : 'The Duelist Kingdom 3D Arena is calibrated for horizontal (landscape) proportion for the best view of cards, zones, and effects.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRequestLandscapeFullscreen}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-mono font-black text-xs uppercase tracking-wider border border-amber-300 shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform"
        >
          <ExpandIcon className="w-4 h-4" />
          <span>{languagePt ? 'Tela Cheia Horizontal' : 'Landscape Fullscreen'}</span>
        </button>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-[11px] font-mono text-stone-400 hover:text-amber-300 underline underline-offset-4 cursor-pointer transition-colors"
        >
          {languagePt ? 'Continuar assim mesmo' : 'Continue anyway'}
        </button>
      </div>
    </div>
  );
};
