import React from 'react';
import { AlertTriangleIcon, RotateCwIcon, SettingsIcon } from '../../shared/icons';

export interface HardwareAccelGuardModalProps {
  reason?: string;
  onRetry: () => void;
}

export const HardwareAccelGuardModal: React.FC<HardwareAccelGuardModalProps> = ({
  reason,
  onRetry,
}) => (
  <div
    data-testid="hardware-acceleration-guard"
    className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0a09]/95 backdrop-blur-md p-[3%] text-stone-100 select-none font-sans overflow-y-auto"
  >
    <div className="w-[min(92%,520px)] max-h-[94dvh] overflow-y-auto rounded-2xl border-2 border-amber-800/80 bg-[#141210]/95 p-[clamp(14px,3.2vh,28px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] flex flex-col items-center text-center relative backdrop-blur-md">
      <span className="inline-flex items-center gap-1.5 px-3 py-1 mb-2.5 rounded bg-[#1c1917] border border-amber-700/60 text-[10px] font-mono font-black tracking-widest text-amber-300 uppercase">
        <AlertTriangleIcon className="w-3.5 h-3.5 text-amber-400" />
        <span>REQUISITO GRÁFICO • ACELERAÇÃO 3D</span>
      </span>

      <h1 className="text-lg sm:text-2xl font-black font-serif tracking-wider text-amber-300 uppercase mb-2">
        Aceleração de Hardware Necessária
      </h1>

      <p className="text-xs sm:text-sm text-stone-300 leading-relaxed mb-3.5">
        O Reino dos Duelistas opera exclusivamente em 3D imersivo e exige que a{' '}
        <strong className="text-amber-400">Aceleração de Hardware (GPU)</strong> esteja ativa no
        seu navegador antes de prosseguir.
      </p>

      {reason && (
        <div className="w-full mb-3.5 px-3.5 py-2 rounded-xl bg-red-950/90 border border-red-700/80 text-red-200 text-xs font-mono flex items-center justify-center gap-1.5">
          <AlertTriangleIcon className="w-3.5 h-3.5 text-red-400 shrink-0" />
          <span>{reason}</span>
        </div>
      )}

      <div className="w-full text-left bg-[#1c1917] border border-amber-900/60 rounded-xl p-3.5 mb-4 space-y-2 text-xs text-stone-300">
        <div className="text-[11px] font-mono font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
          <SettingsIcon className="w-3.5 h-3.5" />
          <span>COMO ATIVAR A GPU NO NAVEGADOR</span>
        </div>
        <div>
          <span className="font-bold text-amber-300">Chrome / Edge / Brave:</span> Acesse{' '}
          <code className="px-1.5 py-0.5 rounded bg-black/80 text-amber-400 font-mono text-[11px] border border-amber-900/40">
            chrome://settings/system
          </code>{' '}
          e ative <em>&ldquo;Usar aceleração gráfica quando disponível&rdquo;</em>, depois reinicie
          o navegador.
        </div>
        <div>
          <span className="font-bold text-amber-300">Firefox:</span> Acesse{' '}
          <code className="px-1.5 py-0.5 rounded bg-black/80 text-amber-400 font-mono text-[11px] border border-amber-900/40">
            about:preferences#general
          </code>{' '}
          em Desempenho e marque <em>&ldquo;Usar aceleração de hardware quando disponível&rdquo;</em>.
        </div>
      </div>

      <button
        type="button"
        onClick={onRetry}
        className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black font-mono text-xs sm:text-sm uppercase tracking-wider border border-amber-300 shadow-lg transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
      >
        <RotateCwIcon className="w-4 h-4" />
        <span>Verificar Aceleração de Hardware Novamente</span>
      </button>
    </div>
  </div>
);
